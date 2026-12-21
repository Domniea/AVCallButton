/**
 * Seed a standalone demo org for UI / lifecycle work.
 *
 * Creates (or resets) "Demo Organization" with:
 *   - Upcoming / Live / History events (named venues, not "Demo · …")
 *   - Owner membership + roster on every demo event
 *   - Fake staff profiles (display-only; they cannot log in)
 *   - Zones / rooms / coverage on Live
 *
 * Does NOT touch personal workspaces or other orgs.
 *
 * Default owner is the shared Cognito seed account (see DEFAULT_SEED_OWNER).
 * Override with --userId / --email when needed.
 *
 *   yarn backend:seed
 *   yarn backend:seed -- --reset
 *   yarn backend:seed -- --email=other@example.com --reset
 *
 * Password is Cognito-only — never store it in this script.
 */
import { addUserToEventGroupThread } from "../src/functions/lib/chat/threads";
import { normalizeEmail } from "../src/functions/lib/email";
import { prisma } from "../src/functions/lib/prisma";
import {
  EventStatus,
  MembershipStatus,
  MembershipType,
} from "../src/functions/lib/prismaClient";
import { roleRank } from "../src/functions/lib/permissions";
import { seedDefaultWorkspaceRoles } from "../src/functions/lib/workspaceRoles";

const DEMO_ORG_NAME = "Demo Organization";

/** Shared Cognito seed login for local/dev UI work (password lives in Cognito, not here). */
const DEFAULT_SEED_OWNER = {
  userId: "e4481498-f011-7091-92ef-ef4933bb9481",
  email: "buttsmcdev@gmail.com",
  displayName: "Butts McDev",
} as const;

const DEMO_EVENTS = [
  {
    key: "upcoming",
    name: "Mountain West Tech Summit",
    status: EventStatus.DRAFT,
    location: "Salt Palace Convention Center",
    venue: "Exhibit Hall A",
    zones: [
      { name: "Exhibit Floor", rooms: ["Hall A-1", "Hall A-2", "Hall A-3"] },
      {
        name: "Breakout Wing",
        rooms: ["Breakout 1", "Breakout 2", "Breakout 3"],
      },
      {
        name: "Registration",
        rooms: ["Reg Desk", "Badge Pickup", "Green Room"],
      },
      {
        name: "Outdoor Plaza",
        rooms: ["Plaza Stage", "Sponsor Tent", "Food Court"],
      },
    ],
  },
  {
    key: "live",
    name: "Intermountain AV Expo",
    status: EventStatus.ACTIVE,
    location: "Marriott Downtown Salt Lake City",
    venue: "Grand Ballroom",
    zones: [
      {
        name: "Ballroom",
        rooms: [
          "Grand Ballroom North",
          "Grand Ballroom South",
          "Grand Ballroom East",
        ],
      },
      { name: "Salon Wing", rooms: ["Salon 1", "Salon 2", "Salon 3"] },
      {
        name: "Lobby Level",
        rooms: ["Pre-function", "Coat Check", "AV Control"],
      },
      { name: "Mezzanine", rooms: ["Mezz A", "Mezz B", "Press Room"] },
    ],
  },
  {
    key: "history",
    name: "Desert Media Conference",
    status: EventStatus.ENDED,
    location: "Utah Valley Convention Center",
    venue: "Hall C",
    zones: [
      {
        name: "Main Hall",
        rooms: ["Hall C-East", "Hall C-West", "Hall C-Center"],
      },
      {
        name: "Meeting Rooms",
        rooms: ["Meeting Room 1", "Meeting Room 2", "Meeting Room 3"],
      },
      { name: "Gallery", rooms: ["Gallery North", "Gallery South", "Atrium"] },
      {
        name: "Back of House",
        rooms: ["Loading Dock", "Green Room", "Tech Closet"],
      },
    ],
  },
] as const;

/** Display-only seed profiles (Dungeon Crawler Carl + Red Rising). */
const FAKE_STAFF = [
  {
    userId: "seed-user-carl",
    displayName: "Carl",
    email: "carl.seed@example.com",
    rank: roleRank.lead,
  },
  {
    userId: "seed-user-darrow",
    displayName: "Darrow Andromedus",
    email: "darrow.seed@example.com",
    rank: roleRank.lead,
  },
  {
    userId: "seed-user-donut",
    displayName: "Donut",
    email: "donut.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-katia",
    displayName: "Katia Grim",
    email: "katia.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-mustang",
    displayName: "Mustang Augustus",
    email: "mustang.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-sevro",
    displayName: "Sevro Barca",
    email: "sevro.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-mordecai",
    displayName: "Mordecai",
    email: "mordecai.seed@example.com",
    rank: roleRank.lead,
  },
  {
    userId: "seed-user-mongo",
    displayName: "Mongo",
    email: "mongo.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-cassius",
    displayName: "Cassius Bellona",
    email: "cassius.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-victra",
    displayName: "Victra Julii",
    email: "victra.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-ragnar",
    displayName: "Ragnar Volarus",
    email: "ragnar.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-odette",
    displayName: "Odette",
    email: "odette.seed@example.com",
    rank: roleRank.crew,
  },
  {
    userId: "seed-user-fitchner",
    displayName: "Fitchner Barca",
    email: "fitchner.seed@example.com",
    rank: roleRank.lead,
  },
] as const;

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

function printHelp(): void {
  console.log(`
Seed a standalone "${DEMO_ORG_NAME}" (not tied to your personal workspace).

Default owner (no flags needed):
  ${DEFAULT_SEED_OWNER.email}
  sub ${DEFAULT_SEED_OWNER.userId}
  Log in with that Cognito account after seeding.

Optional:
  --reset                  Delete existing Demo Organization and recreate
  --userId=<cognito-sub>   Override owner
  --email=<email>          Override owner (resolves userId from memberships if needed)

Examples:
  yarn backend:seed
  yarn backend:seed -- --reset
  yarn backend:seed -- --email=other@example.com --reset
`);
}

async function resolveOwner(argv: string[]): Promise<{
  userId: string;
  email: string | null;
  displayName: string;
}> {
  const userIdArg = argValue(argv, "userId")?.trim();
  const emailArg = normalizeEmail(argValue(argv, "email") ?? "");

  if (!userIdArg && !emailArg) {
    return {
      userId: DEFAULT_SEED_OWNER.userId,
      email: DEFAULT_SEED_OWNER.email,
      displayName: DEFAULT_SEED_OWNER.displayName,
    };
  }

  if (userIdArg) {
    const membership = await prisma.membership.findFirst({
      where: { userId: userIdArg },
      select: { email: true },
      orderBy: { joinedAt: "asc" },
    });
    const email = membership?.email ?? (emailArg || null);
    return {
      userId: userIdArg,
      email,
      displayName: email?.split("@")[0] || "Demo Owner",
    };
  }

  // email override
  if (emailArg === DEFAULT_SEED_OWNER.email) {
    return {
      userId: DEFAULT_SEED_OWNER.userId,
      email: DEFAULT_SEED_OWNER.email,
      displayName: DEFAULT_SEED_OWNER.displayName,
    };
  }

  const membership = await prisma.membership.findFirst({
    where: { email: emailArg },
    select: { userId: true, email: true },
    orderBy: { joinedAt: "asc" },
  });
  if (!membership) {
    throw new Error(
      `No membership found for ${emailArg}. Pass --userId=<cognito-sub> instead.`,
    );
  }
  return {
    userId: membership.userId,
    email: membership.email,
    displayName: emailArg.split("@")[0] || "Demo Owner",
  };
}

async function main() {
  const argv = process.argv.slice(2);
  if (hasFlag(argv, "help") || hasFlag(argv, "h")) {
    printHelp();
    return;
  }

  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is not set");
  }

  const reset = hasFlag(argv, "reset");
  const owner = await resolveOwner(argv);

  console.log(`Owner userId: ${owner.userId}`);
  if (owner.email) console.log(`Owner email:  ${owner.email}`);

  const existing = await prisma.workspace.findFirst({
    where: { type: "org", name: DEMO_ORG_NAME },
    select: { id: true },
  });

  if (existing && reset) {
    console.log(`Deleting existing ${DEMO_ORG_NAME} (${existing.id})…`);
    await prisma.workspace.delete({ where: { id: existing.id } });
  } else if (existing && !reset) {
    throw new Error(
      `${DEMO_ORG_NAME} already exists (${existing.id}). Re-run with --reset to recreate, or delete it first.`,
    );
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const workspace = await tx.workspace.create({
        data: { name: DEMO_ORG_NAME, type: "org" },
      });
      const ownerRole = await seedDefaultWorkspaceRoles(tx, workspace.id);
      const roles = await tx.workspaceRole.findMany({
        where: { workspaceId: workspace.id },
        select: { uuid: true, rank: true },
      });
      const roleByRank = Object.fromEntries(
        roles.map((r) => [r.rank, r.uuid] as const),
      ) as Record<number, string>;

      const ownerMembership = await tx.membership.create({
        data: {
          userId: owner.userId,
          email: owner.email,
          workspaceId: workspace.id,
          workspaceRoleId: ownerRole.uuid,
          type: MembershipType.INTERNAL,
          status: MembershipStatus.ACTIVE,
        },
      });

      await tx.userProfile.upsert({
        where: { userId: owner.userId },
        create: {
          userId: owner.userId,
          displayName: owner.displayName,
        },
        update: { displayName: owner.displayName },
      });

      const staffMemberships: {
        userId: string;
        membershipId: string;
        rank: number;
        roleId: string;
      }[] = [];

      for (const staff of FAKE_STAFF) {
        const roleId = roleByRank[staff.rank];
        if (!roleId) throw new Error(`Missing role for rank ${staff.rank}`);

        await tx.userProfile.upsert({
          where: { userId: staff.userId },
          create: {
            userId: staff.userId,
            displayName: staff.displayName,
          },
          update: { displayName: staff.displayName },
        });

        const membership = await tx.membership.create({
          data: {
            userId: staff.userId,
            email: staff.email,
            workspaceId: workspace.id,
            workspaceRoleId: roleId,
            type: MembershipType.INTERNAL,
            status: MembershipStatus.ACTIVE,
          },
        });
        staffMemberships.push({
          userId: staff.userId,
          membershipId: membership.id,
          rank: staff.rank,
          roleId,
        });
      }

      const createdEvents: { name: string; id: string; status: string }[] = [];

      for (const spec of DEMO_EVENTS) {
        const event = await tx.event.create({
          data: {
            name: spec.name,
            status: spec.status,
            workspaceId: workspace.id,
            location: spec.location,
            venue: spec.venue,
            // Status drives phase; keep times null so seed is not clock-dependent.
            startTime: null,
            endTime: null,
          },
        });

        await tx.eventAssignment.create({
          data: {
            eventId: event.id,
            membershipId: ownerMembership.id,
            workspaceRoleId: ownerRole.uuid,
            eventRank: roleRank.owner,
            assignedBy: owner.userId,
          },
        });

        for (const staff of staffMemberships) {
          await tx.eventAssignment.create({
            data: {
              eventId: event.id,
              membershipId: staff.membershipId,
              workspaceRoleId: staff.roleId,
              eventRank: staff.rank,
              assignedBy: owner.userId,
            },
          });
        }

        await addUserToEventGroupThread(tx, {
          workspaceId: workspace.id,
          eventId: event.id,
          userId: owner.userId,
        });

        const createdZones: { id: string }[] = [];
        const createdRooms: { id: string; zoneId: string }[] = [];

        for (let z = 0; z < spec.zones.length; z++) {
          const zoneSpec = spec.zones[z]!;
          const zone = await tx.eventZone.create({
            data: {
              eventId: event.id,
              name: zoneSpec.name,
              sortOrder: z,
            },
          });
          createdZones.push({ id: zone.id });

          for (let r = 0; r < zoneSpec.rooms.length; r++) {
            const room = await tx.eventRoom.create({
              data: {
                eventId: event.id,
                zoneId: zone.id,
                name: zoneSpec.rooms[r]!,
                sortOrder: r,
              },
            });
            createdRooms.push({ id: room.id, zoneId: zone.id });
          }
        }

        // Live event: every fake staffer on a room; rotate zone coverage too.
        if (spec.key === "live") {
          for (let i = 0; i < staffMemberships.length; i++) {
            const staff = staffMemberships[i]!;
            const room = createdRooms[i % createdRooms.length]!;
            const zone = createdZones[i % createdZones.length]!;

            await tx.eventRoomCoverage.create({
              data: {
                roomId: room.id,
                membershipId: staff.membershipId,
                eventRank: staff.rank,
                assignedBy: owner.userId,
              },
            });

            await tx.eventZoneCoverage.create({
              data: {
                zoneId: zone.id,
                membershipId: staff.membershipId,
                eventRank: staff.rank,
                assignedBy: owner.userId,
              },
            });
          }
        }

        createdEvents.push({
          name: event.name,
          id: event.id,
          status: event.status,
        });
      }

      return { workspaceId: workspace.id, events: createdEvents };
    },
    { maxWait: 20_000, timeout: 120_000 },
  );

  console.log("");
  console.log(`Seeded ${DEMO_ORG_NAME}`);
  console.log(`  workspaceId: ${result.workspaceId}`);
  for (const ev of result.events) {
    console.log(`  ${ev.status.padEnd(9)} ${ev.name} (${ev.id})`);
  }
  console.log("");
  console.log(
    `Sign in as ${owner.email ?? owner.userId}, open Demo Organization — Live / Upcoming / History should all appear.`,
  );
  console.log(
    "(Cognito password is not stored in this script — use the password set on that account.)",
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => undefined);
  });
