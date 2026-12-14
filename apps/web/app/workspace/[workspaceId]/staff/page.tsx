"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, HStack, Text, VStack } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, Role, RootState, WorkspaceInvite } from "@av/store";
import {
  ASSIGN_WORKSPACE_ROLE_OPTIONS,
  canAccessWorkspaceDash,
  createWorkspaceInviteThunk,
  fetchWorkspaceInvitesThunk,
  fetchWorkspaceMembers,
  fetchWorkspacesThunk,
  hasPermissionForRank,
  personLabel,
  resendWorkspaceInviteThunk,
  revokeWorkspaceInviteThunk,
  roleRank,
  type WorkspaceMember,
} from "@av/store";

import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { BaseInput } from "@/components/reusable/BaseInput";
import { BaseModal } from "@/components/reusable/BaseModal";
import { SectionLabel } from "@/components/reusable/PageShell";
import { WorkspaceContent } from "@/components/workspace/WorkspaceContent";

function roleFromRank(rank: number): Role | null {
  const entry = (Object.entries(roleRank) as Array<[Role, number]>).find(
    ([, value]) => value === rank,
  );
  return entry?.[0] ?? null;
}

function RankChips({
  value,
  options,
  onChange,
}: {
  value: number;
  options: Array<{ label: string; rank: number }>;
  onChange: (rank: number) => void;
}) {
  return (
    <HStack gap={2} flexWrap="wrap">
      {options.map((opt) => (
        <BaseButton
          key={opt.rank}
          title={opt.label}
          variety={value === opt.rank ? "primary" : "secondary"}
          btnWidth="auto"
          type="button"
          onClick={() => onChange(opt.rank)}
        />
      ))}
    </HStack>
  );
}

export default function WorkspaceStaffPage() {
  const params = useParams();
  const workspaceId = params.workspaceId as string;
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const invites = useSelector((state: RootState) => state.invites.invites);
  const invitesWorkspaceId = useSelector(
    (state: RootState) => state.invites.workspaceId,
  );
  const invitesFetchStatus = useSelector(
    (state: RootState) => state.invites.fetchStatus,
  );
  const invitesFetchError = useSelector(
    (state: RootState) => state.invites.fetchError,
  );

  const workspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const isOrg = workspace?.type === "org";
  const showWorkspaceDash = canAccessWorkspaceDash(workspace);

  useEffect(() => {
    if (workspaces.length === 0) return;
    if (!showWorkspaceDash) {
      router.replace(`/workspace/${workspaceId}`);
    }
  }, [router, showWorkspaceDash, workspaceId, workspaces.length]);

  const canInvite = Boolean(
    workspace &&
      isOrg &&
      showWorkspaceDash &&
      hasPermissionForRank(workspace.roleRank, "workspace:invite"),
  );
  const canViewMembers = Boolean(
    workspace &&
      hasPermissionForRank(workspace.roleRank, "workspace:viewMembers"),
  );

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRank, setInviteRank] = useState(roleRank.crew);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);

  const pendingInvites =
    invitesWorkspaceId === workspaceId ? invites : [];

  const inviteOptions = useMemo(
    () =>
      ASSIGN_WORKSPACE_ROLE_OPTIONS.map((o) => ({
        label: o.label,
        rank: o.rank,
      })),
    [],
  );

  useEffect(() => {
    if (authStatus === "authenticated" && workspaces.length === 0) {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, dispatch, workspaces.length]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !workspaceId || !canInvite) return;
    void dispatch(fetchWorkspaceInvitesThunk(workspaceId));
  }, [authStatus, canInvite, dispatch, workspaceId]);

  const loadMembers = useCallback(async () => {
    if (!canViewMembers) {
      setMembers([]);
      setMembersError(null);
      return;
    }
    setMembersLoading(true);
    setMembersError(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      setMembers(await fetchWorkspaceMembers(token, workspaceId));
    } catch (err) {
      setMembersError(
        err instanceof Error ? err.message : "Could not load members.",
      );
    } finally {
      setMembersLoading(false);
    }
  }, [canViewMembers, workspaceId]);

  useEffect(() => {
    if (authStatus === "authenticated") void loadMembers();
  }, [authStatus, loadMembers]);

  const onSendInvite = useCallback(async () => {
    const email = inviteEmail.trim();
    const role = roleFromRank(inviteRank);
    if (!email.includes("@")) {
      setError("Enter a valid email.");
      return;
    }
    if (!role) {
      setError("Pick a workspace role.");
      return;
    }
    setSendingInvite(true);
    setError(null);
    setStatus(null);
    try {
      await dispatch(
        createWorkspaceInviteThunk({ workspaceId, email, role }),
      ).unwrap();
      setInviteEmail("");
      setInviteOpen(false);
      setStatus(`Invite sent to ${email}.`);
    } catch (err) {
      setError(typeof err === "string" ? err : "Could not send invite.");
    } finally {
      setSendingInvite(false);
    }
  }, [dispatch, inviteEmail, inviteRank, workspaceId]);

  const runInviteAction = useCallback(
    async (row: WorkspaceInvite, action: "resend" | "revoke") => {
      setBusyId(row.id);
      setError(null);
      setStatus(null);
      try {
        if (action === "resend") {
          await dispatch(
            resendWorkspaceInviteThunk({
              workspaceId,
              inviteId: row.id,
            }),
          ).unwrap();
          setStatus(`Invite resent to ${row.email}.`);
        } else {
          await dispatch(
            revokeWorkspaceInviteThunk({
              workspaceId,
              inviteId: row.id,
            }),
          ).unwrap();
          setStatus(`Invite revoked for ${row.email}.`);
        }
      } catch (err) {
        setError(
          typeof err === "string"
            ? err
            : action === "resend"
              ? "Could not resend invite."
              : "Could not revoke invite.",
        );
      } finally {
        setBusyId(null);
      }
    },
    [dispatch, workspaceId],
  );

  return (
    <>
      <BaseModal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite to organization"
      >
        <BaseModal.Body>
          <VStack align="stretch" gap={3}>
            <Text fontSize="sm" color="gray.500">
              Org membership invite. Event staffing still happens from an
              event’s Staff screen.
            </Text>
            <BaseInput
              label="Email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@example.com"
              type="email"
              autoComplete="email"
            />
            <VStack align="stretch" gap={1.5}>
              <Text fontSize="sm" fontWeight="600" color="text">
                Workspace role
              </Text>
              <RankChips
                value={inviteRank}
                options={inviteOptions}
                onChange={setInviteRank}
              />
            </VStack>
            {error && inviteOpen ? (
              <Text fontSize="sm" color="red.500">
                {error}
              </Text>
            ) : null}
          </VStack>
        </BaseModal.Body>
        <BaseModal.Footer>
          <BaseButton
            variety="tertiary"
            type="button"
            title="Cancel"
            btnWidth="auto"
            onClick={() => setInviteOpen(false)}
          />
          <BaseButton
            variety="primary"
            type="button"
            title={sendingInvite ? "Sending…" : "Send invite"}
            btnWidth="auto"
            disabled={sendingInvite}
            onClick={() => void onSendInvite()}
          />
        </BaseModal.Footer>
      </BaseModal>

      <WorkspaceContent
        title="Staff"
        subtitle={
          isOrg
            ? "Organization members and pending invites"
            : "Personal workspaces don’t have org staff — use event Staff for show crew"
        }
        headerRight={
          canInvite ? (
            <BaseButton
              title="Invite"
              btnWidth="auto"
              onClick={() => {
                setError(null);
                setInviteOpen(true);
              }}
            />
          ) : undefined
        }
      >
        {status ? (
          <Text fontSize="sm" color="gray.500">
            {status}
          </Text>
        ) : null}
        {error && !inviteOpen ? (
          <Text fontSize="sm" color="red.500">
            {error}
          </Text>
        ) : null}

        {!isOrg ? (
          <BaseCard title="Organization only" titleAlign="start" variant="outline">
            <Text fontSize="sm" color="gray.500">
              Invite teammates from an organization workspace. Here, open an
              event and use Staff to assign show crew.
            </Text>
          </BaseCard>
        ) : null}

        {isOrg ? (
          <VStack align="stretch" gap={2}>
            <SectionLabel>Members</SectionLabel>
            {!canViewMembers ? (
              <Text fontSize="sm" color="gray.500">
                Managers and owners can view the full member list. You still
                have access to this Staff tool and other workspace features as
                they ship.
              </Text>
            ) : null}
            {canViewMembers && membersLoading ? (
              <Text fontSize="sm" color="gray.500">
                Loading members…
              </Text>
            ) : null}
            {canViewMembers && membersError ? (
              <VStack align="start" gap={2}>
                <Text fontSize="sm" color="red.500">
                  {membersError}
                </Text>
                <BaseButton
                  variety="tertiary"
                  title="Retry"
                  btnWidth="auto"
                  onClick={() => void loadMembers()}
                />
              </VStack>
            ) : null}
            {canViewMembers &&
            !membersLoading &&
            !membersError &&
            members.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                No active members yet.
              </Text>
            ) : null}
            {members.map((m) => (
              <AdminListRow
                key={m.id}
                title={personLabel({
                  email: m.email,
                  fallback: m.userId,
                })}
                subtitle={m.roleName || m.role || `Rank ${m.roleRank}`}
                compact
              />
            ))}
          </VStack>
        ) : null}

        {isOrg && canInvite ? (
          <VStack align="stretch" gap={2}>
            <SectionLabel>Pending invites</SectionLabel>
            {invitesFetchStatus === "loading" && pendingInvites.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                Loading invites…
              </Text>
            ) : null}
            {invitesFetchStatus === "failed" && invitesFetchError ? (
              <VStack align="start" gap={2}>
                <Text fontSize="sm" color="red.500">
                  {invitesFetchError}
                </Text>
                <BaseButton
                  variety="tertiary"
                  title="Retry"
                  btnWidth="auto"
                  onClick={() =>
                    void dispatch(fetchWorkspaceInvitesThunk(workspaceId))
                  }
                />
              </VStack>
            ) : null}
            {invitesFetchStatus === "succeeded" &&
            pendingInvites.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                No pending workspace invites.
              </Text>
            ) : null}
            {pendingInvites.map((row) => {
              const busy = busyId === row.id;
              const kind =
                row.membershipType === "EXTERNAL" ? "Event-queued" : "Org";
              return (
                <AdminListRow
                  key={row.id}
                  title={row.email}
                  subtitle={
                    busy
                      ? "Working…"
                      : `${row.roleName || `Rank ${row.roleRank}`} · ${kind}`
                  }
                  compact
                  rightElement={
                    <HStack gap={2} align="center">
                      <Badge size="sm" variant="outline">
                        Pending
                      </Badge>
                      <BaseButton
                        variety="tertiary"
                        title="Resend"
                        btnWidth="auto"
                        disabled={busyId != null || sendingInvite}
                        onClick={() => void runInviteAction(row, "resend")}
                      />
                      <BaseButton
                        variety="tertiary"
                        title="Revoke"
                        btnWidth="auto"
                        disabled={busyId != null || sendingInvite}
                        onClick={() => void runInviteAction(row, "revoke")}
                      />
                    </HStack>
                  }
                />
              );
            })}
          </VStack>
        ) : null}
      </WorkspaceContent>
    </>
  );
}
