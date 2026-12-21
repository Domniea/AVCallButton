"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, HStack, Text, Textarea, VStack, chakra } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, Role, RootState, WorkspaceInvite } from "@av/store";
import {
  ASSIGN_WORKSPACE_ROLE_OPTIONS,
  BULK_STAFF_EMAIL_CAP,
  canAccessWorkspaceDash,
  createWorkspaceInviteThunk,
  fetchWorkspaceInvitesThunk,
  fetchWorkspaceMembers,
  fetchWorkspacesThunk,
  groupWorkspacePeople,
  hasPermissionForRank,
  parseBulkStaffEmails,
  resendWorkspaceInviteThunk,
  revokeWorkspaceInviteThunk,
  roleRank,
  ROSTER_SEARCH_THRESHOLD,
  type WorkspaceMember,
} from "@av/store";

import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { BaseInput } from "@/components/reusable/BaseInput";
import { BaseModal } from "@/components/reusable/BaseModal";
import { SectionLabel } from "@/components/reusable/PageShell";
import { MemberCardGrid } from "@/components/workspace/MemberCardGrid";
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
      {options.map((opt) => {
        const selected = value === opt.rank;
        return (
          <chakra.button
            key={opt.rank}
            type="button"
            px={3.5}
            py={1.5}
            borderRadius="full"
            borderWidth="1px"
            borderColor={selected ? "buttonPrimaryBg" : "cardBorder"}
            bg={selected ? "buttonPrimaryBg" : "surface"}
            color={selected ? "buttonPrimaryFg" : "text"}
            fontSize="sm"
            fontWeight="600"
            cursor="pointer"
            onClick={() => onChange(opt.rank)}
          >
            {opt.label}
          </chakra.button>
        );
      })}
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
  const [inviteRaw, setInviteRaw] = useState("");
  const [inviteRank, setInviteRank] = useState(roleRank.crew);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteProgress, setInviteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const pendingInvites =
    invitesWorkspaceId === workspaceId ? invites : [];
  const visibleMembers = isOrg && canViewMembers ? members : [];
  const visibleInvites = isOrg && canInvite ? pendingInvites : [];
  const peopleTotal = visibleMembers.length + visibleInvites.length;
  const showSearch = peopleTotal > ROSTER_SEARCH_THRESHOLD;
  const sections = useMemo(
    () =>
      groupWorkspacePeople({
        members: visibleMembers,
        invites: visibleInvites,
        query: showSearch ? query : "",
      }),
    [visibleMembers, visibleInvites, query, showSearch],
  );
  const invitePreview = useMemo(
    () => parseBulkStaffEmails(inviteRaw),
    [inviteRaw],
  );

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
    const role = roleFromRank(inviteRank);
    if (!role) {
      setError("Pick a workspace role.");
      return;
    }
    if (invitePreview.emails.length === 0) {
      setError("Enter at least one valid email.");
      return;
    }
    setSendingInvite(true);
    setError(null);
    setStatus(null);
    setInviteProgress({ done: 0, total: invitePreview.emails.length });
    let sent = 0;
    let failed = 0;
    const failures: string[] = [];
    try {
      for (let i = 0; i < invitePreview.emails.length; i++) {
        const email = invitePreview.emails[i]!;
        try {
          await dispatch(
            createWorkspaceInviteThunk({ workspaceId, email, role }),
          ).unwrap();
          sent += 1;
        } catch (err) {
          failed += 1;
          failures.push(
            `${email}: ${typeof err === "string" ? err : "failed"}`,
          );
        }
        setInviteProgress({
          done: i + 1,
          total: invitePreview.emails.length,
        });
      }
      setInviteRaw("");
      if (failed === 0) {
        setInviteOpen(false);
        setStatus(
          sent === 1
            ? `Invite sent to ${invitePreview.emails[0]}.`
            : `Invites sent to ${sent} people.`,
        );
      } else if (sent === 0) {
        setError(failures.slice(0, 3).join(" · ") || "Could not send invites.");
      } else {
        setStatus(`Sent ${sent}, failed ${failed}.`);
        setError(failures.slice(0, 3).join(" · "));
      }
    } finally {
      setInviteProgress(null);
      setSendingInvite(false);
    }
  }, [dispatch, invitePreview.emails, inviteRank, workspaceId]);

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
        onClose={() => {
          if (sendingInvite) return;
          setInviteOpen(false);
        }}
        title="Invite to organization"
        size="lg"
      >
        <BaseModal.Body>
          <VStack align="stretch" gap={4}>
            <VStack align="stretch" gap={1}>
              <Text fontSize="sm" fontWeight="600" color="text">
                Email{invitePreview.emails.length > 1 ? "s" : ""}
              </Text>
              <Textarea
                value={inviteRaw}
                onChange={(e) => setInviteRaw(e.target.value)}
                placeholder="Email or paste a list"
                minH="100px"
                disabled={sendingInvite}
                bg="surface"
                color="inputFg"
                borderColor="cardBorder"
                borderWidth="1px"
                borderRadius="lg"
                px={4}
                py={3}
                _placeholder={{ color: "inputPlaceholder" }}
                _focus={{
                  borderColor: "inputFocusBorder",
                  boxShadow: "inputShadow",
                }}
              />
            </VStack>
            {inviteRaw.trim() ? (
              <Text fontSize="sm" color="gray.500">
                {invitePreview.emails.length} ready
                {invitePreview.duplicatesRemoved
                  ? ` · ${invitePreview.duplicatesRemoved} duplicate${invitePreview.duplicatesRemoved === 1 ? "" : "s"} removed`
                  : ""}
                {invitePreview.invalid.length
                  ? ` · ${invitePreview.invalid.length} invalid`
                  : ""}
                {invitePreview.truncated
                  ? ` · capped at ${BULK_STAFF_EMAIL_CAP}`
                  : ""}
              </Text>
            ) : null}
            <VStack align="stretch" gap={2}>
              <Text fontSize="sm" fontWeight="600" color="text">
                Workspace role
              </Text>
              <RankChips
                value={inviteRank}
                options={inviteOptions}
                onChange={setInviteRank}
              />
            </VStack>
            {inviteProgress ? (
              <Text fontSize="sm" color="gray.500">
                Inviting {inviteProgress.done} / {inviteProgress.total}…
              </Text>
            ) : null}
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
            disabled={sendingInvite}
            onClick={() => setInviteOpen(false)}
          />
          <BaseButton
            variety="primary"
            type="button"
            title={
              sendingInvite
                ? "Sending…"
                : invitePreview.emails.length > 1
                  ? `Invite ${invitePreview.emails.length}`
                  : "Send invite"
            }
            btnWidth="auto"
            disabled={sendingInvite || invitePreview.emails.length === 0}
            onClick={() => void onSendInvite()}
          />
        </BaseModal.Footer>
      </BaseModal>

      <WorkspaceContent
        title="People"
        maxW="1120px"
        subtitle={
          isOrg
            ? "Internal members of this organization. Externals are added per event."
            : "Personal workspaces don’t have org people — add event team from an event."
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
              Internal org invites live on organization workspaces. Open an
              event and use Event team to add people for that event only.
            </Text>
          </BaseCard>
        ) : null}

        {isOrg ? (
          <VStack align="stretch" gap={6}>
            {showSearch ? (
              <BaseInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search people by name, email, or role"
                aria-label="Search people"
                h="44px"
                maxW="420px"
              />
            ) : null}

            {!canViewMembers ? (
              <Text fontSize="sm" color="gray.500">
                Managers and owners can view the full member list.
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
            {canInvite &&
            invitesFetchStatus === "loading" &&
            pendingInvites.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                Loading invites…
              </Text>
            ) : null}
            {canInvite && invitesFetchStatus === "failed" && invitesFetchError ? (
              <VStack align="start" gap={2}>
                <Text fontSize="sm" color="red.500">
                  {invitesFetchError}
                </Text>
                <BaseButton
                  variety="tertiary"
                  title="Retry invites"
                  btnWidth="auto"
                  onClick={() =>
                    void dispatch(fetchWorkspaceInvitesThunk(workspaceId))
                  }
                />
              </VStack>
            ) : null}
            {canViewMembers &&
            !membersLoading &&
            !membersError &&
            peopleTotal === 0 ? (
              <Text fontSize="sm" color="gray.500">
                No active members yet.
              </Text>
            ) : null}
            {peopleTotal > 0 && sections.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                No one matches “{query.trim()}”.
              </Text>
            ) : null}

            {sections.map((section) => (
              <VStack key={section.key} align="stretch" gap={3}>
                <SectionLabel>
                  {section.title} · {section.items.length}
                </SectionLabel>
                {section.key === "pending" ? (
                  section.items.map((item) => {
                    if (item.kind !== "invite") return null;
                    const row = item.row;
                    const busy = busyId === row.id;
                    const kind =
                      row.membershipType === "EXTERNAL"
                        ? "Event-queued"
                        : "Org";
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
                  })
                ) : (
                  <MemberCardGrid
                    members={section.items.flatMap((item) =>
                      item.kind === "member" ? [item.row] : [],
                    )}
                    hrefForMember={(m) =>
                      `/workspace/${workspaceId}/staff/${encodeURIComponent(m.userId)}`
                    }
                  />
                )}
              </VStack>
            ))}
          </VStack>
        ) : null}
      </WorkspaceContent>
    </>
  );
}
