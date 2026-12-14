import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

import type { AppDispatch, RootState, Role, WorkspaceInvite } from "@av/store";
import {
  canAccessWorkspaceDash,
  createWorkspaceInviteThunk,
  fetchWorkspaceInvitesThunk,
  fetchWorkspaceRolesThunk,
  fetchWorkspacesThunk,
  hasPermissionForRank,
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
  const showDash = canAccessWorkspaceDash(workspace);
  const canInvite = Boolean(
    workspace &&
      workspace.type === "org" &&
      showDash &&
      hasPermissionForRank(workspace.roleRank, "workspace:invite"),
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

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRank, setInviteRank] = useState(roleRank.crew);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void dispatch(fetchWorkspacesThunk());
    void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
    void dispatch(fetchWorkspaceInvitesThunk(workspaceId));
  }, [dispatch, workspaceId]);

  useEffect(() => {
    if (workspaces.length === 0) return;
    if (!showDash) {
      navigation.replace("eventSelector", { workspaceId });
    }
  }, [navigation, showDash, workspaceId, workspaces.length]);

  const onSendInvite = useCallback(() => {
    if (!workspace || !canInvite) return;
    const email = inviteEmail.trim();
    const role = roleFromRank(inviteRank);
    if (!email.includes("@")) {
      setStatus("Enter a valid email.");
      return;
    }
    if (!role) {
      setStatus("Pick a workspace role.");
      return;
    }
    setSendingInvite(true);
    setStatus(null);
    void dispatch(
      createWorkspaceInviteThunk({
        workspaceId: workspace.workspaceId,
        email,
        role,
      }),
    )
      .unwrap()
      .then(() => {
        setInviteEmail("");
        setStatus(`Invite sent to ${email}.`);
      })
      .catch((err) => {
        Alert.alert(
          "Could not invite",
          typeof err === "string" ? err : "Try again.",
        );
      })
      .finally(() => setSendingInvite(false));
  }, [canInvite, dispatch, inviteEmail, inviteRank, workspace]);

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

  if (!showDash) {
    return (
      <ScreenLayout title="Staff" showBack showMenu={false} maxW="640">
        <Text fontSize="sm" color={muted}>
          Workspace Staff is for internal members.
        </Text>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      title="Staff"
      subtitle={label}
      showBack
      showMenu={false}
      maxW="640"
    >
      {workspace?.type !== "org" ? (
        <BaseCard title="Organization only" titleAlign="start" variant="outline">
          <Text fontSize="sm" color={muted}>
            Org invites live on organization workspaces. Use an event’s Staff
            screen for show crew.
          </Text>
        </BaseCard>
      ) : null}

      {workspace?.type === "org" && !canInvite ? (
        <BaseCard title="Members" titleAlign="start" variant="outline">
          <Text fontSize="sm" color={muted}>
            Managers and owners can invite org members. You still have this
            Staff tool as more workspace features ship.
          </Text>
        </BaseCard>
      ) : null}

      {canInvite ? (
        <BaseCard title="Invite" titleAlign="start" variant="outline">
          <VStack space={3} alignItems="stretch">
            <Text fontSize="sm" color={muted}>
              Invite someone into this organization. Event staffing still
              happens from an event’s Staff screen.
            </Text>
            <BaseInput
              label="Email"
              value={inviteEmail}
              onChangeText={setInviteEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="teammate@example.com"
            />
            <RankOptionPicker
              label="Workspace role"
              value={inviteRank}
              options={inviteRankOptions}
              hint="Org membership when they accept."
              onChange={setInviteRank}
            />
            <BaseButton
              title={sendingInvite ? "Sending…" : "Send invite"}
              variety="primary"
              btnWidth="100%"
              isDisabled={sendingInvite || inviteBusyId != null}
              onPress={onSendInvite}
            />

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
