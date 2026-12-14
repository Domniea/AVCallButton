import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { fetchAuthSession } from "aws-amplify/auth";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

import type {
  AppDispatch,
  RootState,
  Role,
  WorkspaceInvite,
  WorkspaceMember,
} from "@av/store";
import {
  BULK_STAFF_EMAIL_CAP,
  canAccessWorkspaceDash,
  createWorkspaceInviteThunk,
  fetchWorkspaceInvitesThunk,
  fetchWorkspaceMembers,
  fetchWorkspaceRolesThunk,
  fetchWorkspacesThunk,
  hasPermissionForRank,
  parseBulkStaffEmails,
  personLabel,
  resendWorkspaceInviteThunk,
  revokeWorkspaceInviteThunk,
  roleRank,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BaseInput } from "../../../components/BaseInput";
import { RankOptionPicker } from "../../../components/RankOptionPicker";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";
import { rankOptionsFromRoles } from "../../lib/workspaceRoleLabels";
import type { MainStackParamList } from "../../navigation/types";

function roleFromRank(rank: number): Role | null {
  const entry = (Object.entries(roleRank) as Array<[Role, number]>).find(
    ([, value]) => value === rank,
  );
  return entry?.[0] ?? null;
}

const RANK_HINT: Record<number, string> = {
  2: "Guest",
  4: "Crew",
  6: "Lead",
  8: "Manager",
  10: "Owner",
};

type Nav = NativeStackNavigationProp<MainStackParamList, "workspaceStaff">;
type R = RouteProp<MainStackParamList, "workspaceStaff">;

export default function WorkspaceStaff() {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const { workspaceId } = route.params;
  const { text, muted } = useThemeColors();

  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const rolesByWorkspaceId = useSelector(
    (state: RootState) => state.workspace.rolesByWorkspaceId,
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
  const showDash = canAccessWorkspaceDash(workspace);
  const canInvite = Boolean(
    workspace &&
      isOrg &&
      showDash &&
      hasPermissionForRank(workspace.roleRank, "workspace:invite"),
  );
  const canViewMembers = Boolean(
    workspace &&
      hasPermissionForRank(workspace.roleRank, "workspace:viewMembers"),
  );
  const label = workspace ? workspaceDisplayName(workspace) : "Workspace";
  const roles = rolesByWorkspaceId[workspaceId] ?? [];
  const inviteRankOptions = useMemo(
    () =>
      rankOptionsFromRoles(
        [roleRank.guest, roleRank.crew, roleRank.lead, roleRank.manager],
        roles,
      ),
    [roles],
  );
  const pendingInvites =
    invitesWorkspaceId === workspaceId ? invites : [];

  const [inviteRaw, setInviteRaw] = useState("");
  const [inviteRank, setInviteRank] = useState(roleRank.crew);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteProgress, setInviteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);

  const invitePreview = useMemo(
    () => parseBulkStaffEmails(inviteRaw),
    [inviteRaw],
  );

  useEffect(() => {
    void dispatch(fetchWorkspacesThunk());
    void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
  }, [dispatch, workspaceId]);

  useEffect(() => {
    if (!canInvite) return;
    void dispatch(fetchWorkspaceInvitesThunk(workspaceId));
  }, [canInvite, dispatch, workspaceId]);

  useEffect(() => {
    if (workspaces.length === 0) return;
    if (!showDash) {
      navigation.replace("eventSelector", { workspaceId });
    }
  }, [navigation, showDash, workspaceId, workspaces.length]);

  const loadMembers = useCallback(async () => {
    if (!canViewMembers) {
      setMembers([]);
      setMembersError(null);
      return;
    }
    setMembersLoading(true);
    setMembersError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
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
    void loadMembers();
  }, [loadMembers]);

  const onSendInvite = useCallback(async () => {
    if (!workspace || !canInvite) return;
    const role = roleFromRank(inviteRank);
    if (!role) {
      setStatus("Pick a workspace role.");
      return;
    }
    if (invitePreview.emails.length === 0) {
      setStatus("Enter at least one valid email.");
      return;
    }

    setSendingInvite(true);
    setStatus(null);
    setInviteProgress({ done: 0, total: invitePreview.emails.length });
    let sent = 0;
    let failed = 0;
    const failures: string[] = [];

    for (let i = 0; i < invitePreview.emails.length; i++) {
      const email = invitePreview.emails[i]!;
      try {
        await dispatch(
          createWorkspaceInviteThunk({
            workspaceId: workspace.workspaceId,
            email,
            role,
          }),
        ).unwrap();
        sent += 1;
      } catch (err) {
        failed += 1;
        failures.push(
          `${email}: ${typeof err === "string" ? err : "failed"}`,
        );
      }
      setInviteProgress({ done: i + 1, total: invitePreview.emails.length });
    }

    setInviteRaw("");
    setInviteProgress(null);
    setSendingInvite(false);
    void dispatch(fetchWorkspaceInvitesThunk(workspaceId));

    if (failed === 0) {
      setStatus(
        sent === 1
          ? `Invite sent to ${invitePreview.emails[0]}.`
          : `Invites sent to ${sent} people.`,
      );
      return;
    }
    if (sent === 0) {
      Alert.alert(
        "Could not invite",
        failures.slice(0, 3).join("\n") || "Try again.",
      );
      return;
    }
    setStatus(`Sent ${sent}, failed ${failed}.`);
    Alert.alert("Some invites failed", failures.slice(0, 5).join("\n"));
  }, [
    canInvite,
    dispatch,
    invitePreview.emails,
    inviteRank,
    workspace,
    workspaceId,
  ]);

  const onResendInvite = useCallback(
    (row: WorkspaceInvite) => {
      setInviteBusyId(row.id);
      setStatus(null);
      void dispatch(
        resendWorkspaceInviteThunk({
          workspaceId,
          inviteId: row.id,
        }),
      )
        .unwrap()
        .then(() => setStatus(`Invite resent to ${row.email}.`))
        .catch((err) => {
          Alert.alert(
            "Could not resend",
            typeof err === "string" ? err : "Try again.",
          );
        })
        .finally(() => setInviteBusyId(null));
    },
    [dispatch, workspaceId],
  );

  const onRevokeInvite = useCallback(
    (row: WorkspaceInvite) => {
      Alert.alert(
        "Revoke invite?",
        `Cancel the pending invite for ${row.email}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Revoke",
            style: "destructive",
            onPress: () => {
              setInviteBusyId(row.id);
              setStatus(null);
              void dispatch(
                revokeWorkspaceInviteThunk({
                  workspaceId,
                  inviteId: row.id,
                }),
              )
                .unwrap()
                .then(() => setStatus(`Invite revoked for ${row.email}.`))
                .catch((err) => {
                  Alert.alert(
                    "Could not revoke",
                    typeof err === "string" ? err : "Try again.",
                  );
                })
                .finally(() => setInviteBusyId(null));
            },
          },
        ],
      );
    },
    [dispatch, workspaceId],
  );

  const peopleSubtitle = isOrg
    ? "Internal members of this organization. Externals are added per event."
    : "Personal workspaces don’t have org people — add event team from an event.";

  if (!showDash) {
    return (
      <ScreenLayout title="People" showBack showMenu={false} maxW="640">
        <Text fontSize="sm" color={muted}>
          Organization People is for internal members.
        </Text>
      </ScreenLayout>
    );
  }

  const inviteButtonLabel = sendingInvite
    ? "Sending…"
    : invitePreview.emails.length > 1
      ? `Invite ${invitePreview.emails.length}`
      : "Invite to organization";

  return (
    <ScreenLayout
      title="People"
      subtitle={`${label} · ${peopleSubtitle}`}
      showBack
      showMenu={false}
      maxW="640"
    >
      {!isOrg ? (
        <BaseCard title="Organization only" titleAlign="start" variant="outline">
          <Text fontSize="sm" color={muted}>
            Internal org invites live on organization workspaces. Open an event
            and use Event team to add people for that event only.
          </Text>
        </BaseCard>
      ) : null}

      {isOrg ? (
        <BaseCard title="Members" titleAlign="start" variant="outline">
          <VStack space={2} alignItems="stretch">
            {!canViewMembers ? (
              <Text fontSize="sm" color={muted}>
                Managers and owners can view the full member list. You still
                have access to People and other organization tools as they ship.
              </Text>
            ) : null}
            {canViewMembers && membersLoading ? (
              <Text fontSize="sm" color={muted}>
                Loading members…
              </Text>
            ) : null}
            {canViewMembers && membersError ? (
              <VStack space={2} alignItems="flex-start">
                <Text fontSize="sm" color="red.500">
                  {membersError}
                </Text>
                <BaseButton
                  title="Retry"
                  variety="tertiary"
                  btnWidth="auto"
                  onPress={() => void loadMembers()}
                />
              </VStack>
            ) : null}
            {canViewMembers &&
            !membersLoading &&
            !membersError &&
            members.length === 0 ? (
              <Text fontSize="sm" color={muted}>
                No active members yet.
              </Text>
            ) : null}
            {members.map((m) => (
              <VStack
                key={m.id}
                space={1}
                alignItems="stretch"
                borderWidth={1}
                borderColor="cardBorder"
                borderRadius="md"
                p={3}
              >
                <Text fontSize="sm" fontWeight="semibold" color={text}>
                  {personLabel({
                    email: m.email,
                    fallback: m.userId,
                  })}
                </Text>
                <Text fontSize="xs" color={muted}>
                  {m.roleName || m.role || `Rank ${m.roleRank}`}
                </Text>
              </VStack>
            ))}
          </VStack>
        </BaseCard>
      ) : null}

      {canInvite ? (
        <BaseCard title="Invite to organization" titleAlign="start" variant="outline">
          <VStack space={3} alignItems="stretch">
            <Text fontSize="sm" color={muted}>
              Invites them as internal organization members — ongoing org
              access. One email or paste several (newlines, commas, or CSV). Up
              to {BULK_STAFF_EMAIL_CAP}. To add someone only for one event, use
              that event’s team instead.
            </Text>
            <BaseInput
              label={invitePreview.emails.length > 1 ? "Emails" : "Email"}
              value={inviteRaw}
              onChangeText={setInviteRaw}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder={"teammate@example.com\nor paste a list…"}
              multiline
              numberOfLines={4}
              editable={!sendingInvite}
              style={{ minHeight: 88, textAlignVertical: "top" }}
            />
            {inviteRaw.trim() ? (
              <Text fontSize="sm" color={muted}>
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
            <RankOptionPicker
              label="Workspace role"
              value={inviteRank}
              options={inviteRankOptions}
              hint="Org membership when they accept."
              onChange={setInviteRank}
            />
            {inviteProgress ? (
              <Text fontSize="sm" color={muted}>
                Inviting {inviteProgress.done} / {inviteProgress.total}…
              </Text>
            ) : null}
            <BaseButton
              title={inviteButtonLabel}
              variety="primary"
              btnWidth="100%"
              isDisabled={
                sendingInvite ||
                inviteBusyId != null ||
                invitePreview.emails.length === 0
              }
              onPress={() => void onSendInvite()}
            />
          </VStack>
        </BaseCard>
      ) : null}

      {canInvite ? (
        <BaseCard title="Pending invites" titleAlign="start" variant="outline">
          <VStack space={3} alignItems="stretch">
            {invitesFetchStatus === "loading" && pendingInvites.length === 0 ? (
              <Text fontSize="sm" color={muted}>
                Loading invites…
              </Text>
            ) : null}
            {invitesFetchStatus === "failed" && invitesFetchError ? (
              <VStack space={2} alignItems="flex-start">
                <Text fontSize="sm" color="red.500">
                  {invitesFetchError}
                </Text>
                <BaseButton
                  title="Retry"
                  variety="tertiary"
                  btnWidth="auto"
                  onPress={() =>
                    void dispatch(fetchWorkspaceInvitesThunk(workspaceId))
                  }
                />
              </VStack>
            ) : null}
            {pendingInvites.length === 0 &&
            invitesFetchStatus === "succeeded" ? (
              <Text fontSize="sm" color={muted}>
                No pending workspace invites.
              </Text>
            ) : null}
            {pendingInvites.map((row) => {
              const busy = inviteBusyId === row.id;
              const kindLabel =
                row.membershipType === "EXTERNAL" ? "Event-queued" : "Org";
              return (
                <VStack
                  key={row.id}
                  space={2}
                  alignItems="stretch"
                  borderWidth={1}
                  borderColor="cardBorder"
                  borderRadius="md"
                  p={3}
                >
                  <Text fontSize="sm" fontWeight="semibold" color={text}>
                    {row.email}
                  </Text>
                  <Text fontSize="xs" color={muted}>
                    {row.roleName ||
                      RANK_HINT[row.roleRank] ||
                      `Rank ${row.roleRank}`}
                    {" · "}
                    {kindLabel}
                    {busy ? " · Working…" : ""}
                  </Text>
                  <HStack space={2}>
                    <BaseButton
                      title="Resend"
                      variety="tertiary"
                      btnWidth="auto"
                      isDisabled={inviteBusyId != null || sendingInvite}
                      onPress={() => onResendInvite(row)}
                    />
                    <BaseButton
                      title="Revoke"
                      variety="tertiary"
                      btnWidth="auto"
                      isDisabled={inviteBusyId != null || sendingInvite}
                      onPress={() => onRevokeInvite(row)}
                    />
                  </HStack>
                </VStack>
              );
            })}
          </VStack>
        </BaseCard>
      ) : null}

      {status ? (
        <Text fontSize="sm" color={text}>
          {status}
        </Text>
      ) : null}
    </ScreenLayout>
  );
}
