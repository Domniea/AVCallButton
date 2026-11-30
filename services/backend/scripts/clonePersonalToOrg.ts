/**
 * Clone a user's home personal workspace into a new org workspace.
 *
 * Copies: roles (re-seeded), memberships, pending invites, events, zones,
 * rooms (new callTokens), coverage, assignments, event invites, alerts,
 * logs, chat threads/members/messages. Skips File rows (unique S3 key).
 *
 *   yarn workspace @av/backend tsx --env-file=.env scripts/clonePersonalToOrg.ts \
 *     --email=domniea@gmail.com --orgName="AV Leads" --yes
 */
import { normalizeEmail } from "../src/functions/lib/email";
import { prisma } from "../src/functions/lib/prisma";
import { seedDefaultWorkspaceRoles } from "../src/functions/lib/workspaceRoles";

function argValue(argv: string[], key: string): string | undefined {
  const prefix = `--${key}=`;
  for (const arg of argv) {
    if (arg.startsWith(prefix)) return arg.slice(prefix.length);
  }
  return undefined;
}

function hasFlag(argv: string[], flag: string): boolean {
  return argv.includes(`--${flag}`);
}

async function main() {
  const argv = process.argv.slice(2);
  const emailRaw = argValue(argv, "email") ?? "domniea@gmail.com";
  const orgName = (argValue(argv, "orgName") ?? "AV Leads").trim();
  const yes = hasFlag(argv, "yes");
  const email = normalizeEmail(emailRaw);

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  if (orgName.length < 2 || orgName.length > 100) {
    throw new Error("orgName must be 2–100 characters");
  }
  if (!email) {
    throw new Error("email is required");
  }

  const ownerMembership = await prisma.membership.findFirst({
    where: {
      email,
      workspace: { type: "personal" },
    },
    include: {
      workspace: true,
      workspaceRole: true,
    },
    orderBy: { joinedAt: "asc" },
  });

  if (!ownerMembership) {
    throw new Error(`No personal workspace membership for ${email}`);
  }

  const source = ownerMembership.workspace;
  const ownerUserId = ownerMembership.userId;

  if (source.name !== `Personal – ${ownerUserId}`) {
    console.warn(
      `Warning: personal workspace name is "${source.name}" (expected Personal – ${ownerUserId})`,
    );
  }

  const existingOrg = await prisma.workspace.findFirst({
    where: { type: "org", name: orgName },
  });
  if (existingOrg) {
    throw new Error(
      `Org workspace named "${orgName}" already exists (${existingOrg.id}). Pick another --orgName or delete it first.`,
    );
  }

  const [
    memberCount,
    eventCount,
    inviteCount,
    threadCount,
  ] = await Promise.all([
    prisma.membership.count({ where: { workspaceId: source.id } }),
    prisma.event.count({ where: { workspaceId: source.id } }),
    prisma.invite.count({ where: { workspaceId: source.id } }),
    prisma.chatThread.count({ where: { workspaceId: source.id } }),
  ]);

  console.log(
    JSON.stringify(
      {
        source: { id: source.id, name: source.name, type: source.type },
        owner: { email, userId: ownerUserId },
        target: { name: orgName, type: "org" },
        counts: {
          members: memberCount,
          events: eventCount,
          invites: inviteCount,
          chatThreads: threadCount,
        },
      },
      null,
      2,
    ),
  );

  if (!yes) {
    console.log("Dry run only. Re-run with --yes to create the org clone.");
    return;
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const org = await tx.workspace.create({
        data: { name: orgName, type: "org" },
      });
      await seedDefaultWorkspaceRoles(tx, org.id);

      const sourceRoles = await tx.workspaceRole.findMany({
        where: { workspaceId: source.id },
      });
      const destRoles = await tx.workspaceRole.findMany({
        where: { workspaceId: org.id },
      });
      const roleByRank = new Map(destRoles.map((r) => [r.rank, r.uuid]));
      const roleMap = new Map<string, string>();
      for (const role of sourceRoles) {
        const next = roleByRank.get(role.rank);
        if (!next) {
          throw new Error(`Missing dest role for rank ${role.rank}`);
        }
        roleMap.set(role.uuid, next);
      }

      const sourceMembers = await tx.membership.findMany({
        where: { workspaceId: source.id },
      });
      const membershipMap = new Map<string, string>();
      for (const m of sourceMembers) {
        const workspaceRoleId = roleMap.get(m.workspaceRoleId);
        if (!workspaceRoleId) {
          throw new Error(`No role map for membership ${m.id}`);
        }
        const created = await tx.membership.create({
          data: {
            userId: m.userId,
            email: m.email,
            workspaceId: org.id,
            workspaceRoleId,
            type: m.type,
            status: m.status,
            joinedAt: m.joinedAt,
          },
        });
        membershipMap.set(m.id, created.id);
      }

      const sourceInvites = await tx.invite.findMany({
        where: { workspaceId: source.id },
      });
      const inviteMap = new Map<string, string>();
      for (const inv of sourceInvites) {
        const workspaceRoleId = roleMap.get(inv.workspaceRoleId);
        if (!workspaceRoleId) {
          throw new Error(`No role map for invite ${inv.id}`);
        }
        // New token so personal invite links stay scoped to personal.
        const created = await tx.invite.create({
          data: {
            email: inv.email,
            workspaceRoleId,
            status: inv.status,
            expiresAt: inv.expiresAt,
            workspaceId: org.id,
            invitedBy: inv.invitedBy,
            membershipType: inv.membershipType,
            createdAt: inv.createdAt,
          },
        });
        inviteMap.set(inv.id, created.id);
      }

      const events = await tx.event.findMany({
        where: { workspaceId: source.id },
        orderBy: { createdAt: "asc" },
      });
      const eventMap = new Map<string, string>();
      const zoneMap = new Map<string, string>();
      const roomMap = new Map<string, string>();
      const alertMap = new Map<string, string>();
      const threadMap = new Map<string, string>();
      const messageMap = new Map<string, string>();

      for (const event of events) {
        const createdEvent = await tx.event.create({
          data: {
            name: event.name,
            status: event.status,
            location: event.location,
            venue: event.venue,
            startTime: event.startTime,
            endTime: event.endTime,
            createdAt: event.createdAt,
            workspaceId: org.id,
          },
        });
        eventMap.set(event.id, createdEvent.id);

        const zones = await tx.eventZone.findMany({
          where: { eventId: event.id },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        });
        for (const zone of zones) {
          const createdZone = await tx.eventZone.create({
            data: {
              eventId: createdEvent.id,
              name: zone.name,
              sortOrder: zone.sortOrder,
              createdAt: zone.createdAt,
              updatedAt: zone.updatedAt,
            },
          });
          zoneMap.set(zone.id, createdZone.id);
        }

        const rooms = await tx.eventRoom.findMany({
          where: { eventId: event.id },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        });
        for (const room of rooms) {
          const createdRoom = await tx.eventRoom.create({
            data: {
              eventId: createdEvent.id,
              zoneId: room.zoneId ? zoneMap.get(room.zoneId) ?? null : null,
              // Fresh callToken — personal QR codes stay on personal.
              name: room.name,
              sortOrder: room.sortOrder,
              createdAt: room.createdAt,
              updatedAt: room.updatedAt,
              currentPriority: room.currentPriority,
              statusUpdatedAt: room.statusUpdatedAt,
              activeAlertCount: room.activeAlertCount,
            },
          });
          roomMap.set(room.id, createdRoom.id);
        }

        const assignments = await tx.eventAssignment.findMany({
          where: { eventId: event.id },
        });
        for (const a of assignments) {
          const membershipId = membershipMap.get(a.membershipId);
          const workspaceRoleId = roleMap.get(a.workspaceRoleId);
          if (!membershipId || !workspaceRoleId) {
            throw new Error(`Missing map for assignment ${a.id}`);
          }
          await tx.eventAssignment.create({
            data: {
              eventId: createdEvent.id,
              membershipId,
              workspaceRoleId,
              eventRank: a.eventRank,
              assignedBy: a.assignedBy,
              createdAt: a.createdAt,
              leadAlertMuteUntil: a.leadAlertMuteUntil,
            },
          });
        }

        const eventInvites = await tx.eventInvite.findMany({
          where: { eventId: event.id },
        });
        for (const ei of eventInvites) {
          const workspaceRoleId = roleMap.get(ei.workspaceRoleId);
          if (!workspaceRoleId) {
            throw new Error(`Missing role for event invite ${ei.id}`);
          }
          await tx.eventInvite.create({
            data: {
              eventId: createdEvent.id,
              membershipId: ei.membershipId
                ? membershipMap.get(ei.membershipId) ?? null
                : null,
              inviteId: ei.inviteId
                ? inviteMap.get(ei.inviteId) ?? null
                : null,
              workspaceRoleId,
              eventRank: ei.eventRank,
              assignedBy: ei.assignedBy,
              status: ei.status,
              createdAt: ei.createdAt,
            },
          });
        }

        const zoneCoverage = await tx.eventZoneCoverage.findMany({
          where: { zone: { eventId: event.id } },
        });
        for (const row of zoneCoverage) {
          const zoneId = zoneMap.get(row.zoneId);
          const membershipId = membershipMap.get(row.membershipId);
          if (!zoneId || !membershipId) {
            throw new Error(`Missing map for zone coverage ${row.id}`);
          }
          await tx.eventZoneCoverage.create({
            data: {
              zoneId,
              membershipId,
              eventRank: row.eventRank,
              assignedBy: row.assignedBy,
              createdAt: row.createdAt,
            },
          });
        }

        const roomCoverage = await tx.eventRoomCoverage.findMany({
          where: { room: { eventId: event.id } },
        });
        for (const row of roomCoverage) {
          const roomId = roomMap.get(row.roomId);
          const membershipId = membershipMap.get(row.membershipId);
          if (!roomId || !membershipId) {
            throw new Error(`Missing map for room coverage ${row.id}`);
          }
          await tx.eventRoomCoverage.create({
            data: {
              roomId,
              membershipId,
              eventRank: row.eventRank,
              assignedBy: row.assignedBy,
              createdAt: row.createdAt,
            },
          });
        }

        const alerts = await tx.alert.findMany({
          where: { eventId: event.id },
          orderBy: { createdAt: "asc" },
        });
        for (const alert of alerts) {
          const roomId = roomMap.get(alert.roomId);
          if (!roomId) {
            throw new Error(`Missing room for alert ${alert.id}`);
          }
          const createdAlert = await tx.alert.create({
            data: {
              eventId: createdEvent.id,
              roomId,
              kind: alert.kind,
              message: alert.message,
              priority: alert.priority,
              status: alert.status,
              createdAt: alert.createdAt,
              updatedAt: alert.updatedAt,
              acknowledgedAt: alert.acknowledgedAt,
              acknowledgedBy: alert.acknowledgedBy,
              resolvedAt: alert.resolvedAt,
              resolvedBy: alert.resolvedBy,
              backupRequestedAt: alert.backupRequestedAt,
              backupRequestedBy: alert.backupRequestedBy,
              requestTypeId: alert.requestTypeId,
              requesterType: alert.requesterType,
              responsibleGroupId: alert.responsibleGroupId,
            },
          });
          alertMap.set(alert.id, createdAlert.id);
        }

        // Restore room driving-alert pointers after alerts exist.
        for (const room of rooms) {
          if (!room.currentAlertId) continue;
          const newRoomId = roomMap.get(room.id);
          const newAlertId = alertMap.get(room.currentAlertId);
          if (!newRoomId || !newAlertId) continue;
          await tx.eventRoom.update({
            where: { id: newRoomId },
            data: { currentAlertId: newAlertId },
          });
        }

        const logs = await tx.log.findMany({
          where: { eventId: event.id },
          orderBy: { createdAt: "asc" },
        });
        for (const log of logs) {
          await tx.log.create({
            data: {
              message: log.message,
              createdAt: log.createdAt,
              eventId: createdEvent.id,
            },
          });
        }
      }

      const threads = await tx.chatThread.findMany({
        where: { workspaceId: source.id },
        orderBy: { createdAt: "asc" },
      });
      for (const thread of threads) {
        const createdThread = await tx.chatThread.create({
          data: {
            type: thread.type,
            workspaceId: org.id,
            eventId: thread.eventId
              ? eventMap.get(thread.eventId) ?? null
              : null,
            zoneId: thread.zoneId ? zoneMap.get(thread.zoneId) ?? null : null,
            dmKey: thread.dmKey,
            createdAt: thread.createdAt,
            updatedAt: thread.updatedAt,
          },
        });
        threadMap.set(thread.id, createdThread.id);

        const messages = await tx.chatMessage.findMany({
          where: { threadId: thread.id },
          orderBy: { createdAt: "asc" },
        });
        for (const msg of messages) {
          const createdMsg = await tx.chatMessage.create({
            data: {
              threadId: createdThread.id,
              senderId: msg.senderId,
              senderDisplayName: msg.senderDisplayName,
              body: msg.body,
              createdAt: msg.createdAt,
              editedAt: msg.editedAt,
              deletedAt: msg.deletedAt,
            },
          });
          messageMap.set(msg.id, createdMsg.id);
        }

        const members = await tx.chatThreadMember.findMany({
          where: { threadId: thread.id },
        });
        for (const member of members) {
          await tx.chatThreadMember.create({
            data: {
              threadId: createdThread.id,
              userId: member.userId,
              status: member.status,
              lastReadMessageId: member.lastReadMessageId
                ? messageMap.get(member.lastReadMessageId) ?? null
                : null,
              mutedUntil: member.mutedUntil,
              joinedAt: member.joinedAt,
            },
          });
        }
      }

      return {
        orgId: org.id,
        orgName: org.name,
        members: membershipMap.size,
        events: eventMap.size,
        zones: zoneMap.size,
        rooms: roomMap.size,
        alerts: alertMap.size,
        threads: threadMap.size,
        messages: messageMap.size,
        invites: inviteMap.size,
      };
    },
    { timeout: 120_000 },
  );

  console.log("Cloned OK:", JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
