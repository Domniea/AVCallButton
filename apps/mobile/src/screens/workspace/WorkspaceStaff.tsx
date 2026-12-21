import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
} from "react-native";
import { fetchAuthSession } from "aws-amplify/auth";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

import type {
  AppDispatch,
  RootState,
  WorkspaceInvite,
  WorkspaceMember,
  WorkspacePeopleItem,
  WorkspacePeopleSection,
} from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchWorkspaceInvitesThunk,
  fetchWorkspaceMembers,
  fetchWorkspaceRolesThunk,
  fetchWorkspacesThunk,
  groupWorkspacePeople,
  hasPermissionForRank,
  personLabel,
  resendWorkspaceInviteThunk,
  revokeWorkspaceInviteThunk,
  roleRank,
  ROSTER_SEARCH_THRESHOLD,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BaseInput } from "../../../components/BaseInput";
import { ListRow } from "../../../components/ListRow";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";
import { rankOptionsFromRoles } from "../../lib/workspaceRoleLabels";
import type { MainStackParamList } from "../../navigation/types";
import InviteWorkspaceModal from "./InviteWorkspaceModal";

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
  const { text, muted, border, surface, bg } = useThemeColors();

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
  /** Managers+ (same floor as viewing the list) can open member admin. */
  const canOpenMemberDetail = canViewMembers;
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

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");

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

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadMembers();
      if (canInvite) {
        await dispatch(fetchWorkspaceInvitesThunk(workspaceId));
      }
    } finally {
      setRefreshing(false);
    }
  }, [canInvite, dispatch, loadMembers, workspaceId]);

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

  const openMember = useCallback(
    (m: WorkspaceMember) => {
      if (!canOpenMemberDetail) return;
      navigation.navigate("workspaceMemberDetail", {
        workspaceId,
        userId: m.userId,
        email: m.email,
        displayName: m.displayName ?? null,
        roleName: m.roleName || m.role || `Rank ${m.roleRank}`,
        roleRank: m.roleRank,
        joinedAt: m.joinedAt,
      });
    },
    [canOpenMemberDetail, navigation, workspaceId],
  );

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
      }).map((section) => ({ ...section, data: section.items })),
    [visibleMembers, visibleInvites, query, showSearch],
  );

  const renderItem = useCallback(
    ({ item }: { item: WorkspacePeopleItem }) => {
      if (item.kind === "member") {
        const m = item.row;
        return (
          <ListRow
            title={personLabel({
              displayName: m.displayName,
              email: m.email,
              fallback: m.userId,
            })}
            subtitle={[
              m.roleName || m.role || `Rank ${m.roleRank}`,
              m.email && m.displayName ? m.email : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            compact
            onPress={canOpenMemberDetail ? () => openMember(m) : undefined}
          />
        );
      }
      const row = item.row;
      const busy = inviteBusyId === row.id;
      const kindLabel =
        row.membershipType === "EXTERNAL" ? "Event-queued" : "Org";
      return (
        <View
          style={[
            styles.inviteRow,
            { backgroundColor: surface, borderColor: border },
          ]}
        >
          <Text fontSize="sm" fontWeight="semibold" color={text}>
            {row.email}
          </Text>
          <Text fontSize="xs" color={muted}>
            {row.roleName || RANK_HINT[row.roleRank] || `Rank ${row.roleRank}`}
            {" · "}
            {kindLabel}
            {busy ? " · Working…" : ""}
          </Text>
          <HStack space={2} mt={2}>
            <BaseButton
              title="Resend"
              variety="tertiary"
              size="sm"
              btnWidth="auto"
              isDisabled={inviteBusyId != null}
              onPress={() => onResendInvite(row)}
            />
            <BaseButton
              title="Revoke"
              variety="tertiary"
              size="sm"
              btnWidth="auto"
              isDisabled={inviteBusyId != null}
              onPress={() => onRevokeInvite(row)}
            />
          </HStack>
        </View>
      );
    },
    [
      border,
      canOpenMemberDetail,
      inviteBusyId,
      muted,
      onResendInvite,
      onRevokeInvite,
      openMember,
      surface,
      text,
    ],
  );

  const header = !isOrg ? (
    <BaseCard title="Organization only" titleAlign="start" variant="outline">
      <Text fontSize="sm" color={muted}>
        Internal org invites live on organization workspaces. Open an event
        and use Event team to add people for that event only.
      </Text>
    </BaseCard>
  ) : (
    <VStack space={2} alignItems="stretch" pb={1}>
      <Text fontSize="sm" color={muted}>
        {canViewMembers && !membersLoading
          ? `${members.length} member${members.length === 1 ? "" : "s"}${
              visibleInvites.length > 0
                ? ` · ${visibleInvites.length} pending`
                : ""
            }`
          : "Internal members"}
      </Text>

      {showSearch ? (
        <BaseInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search people"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      ) : null}

      {status ? (
        <Text fontSize="sm" color={text}>
          {status}
        </Text>
      ) : null}

      {canInvite &&
      invitesFetchStatus === "loading" &&
      pendingInvites.length === 0 ? (
        <Text fontSize="sm" color={muted}>
          Loading invites…
        </Text>
      ) : null}
      {canInvite && invitesFetchStatus === "failed" && invitesFetchError ? (
        <VStack space={2} alignItems="flex-start">
          <Text fontSize="sm" color="red.500">
            {invitesFetchError}
          </Text>
          <BaseButton
            title="Retry invites"
            variety="tertiary"
            btnWidth="auto"
            onPress={() =>
              void dispatch(fetchWorkspaceInvitesThunk(workspaceId))
            }
          />
        </VStack>
      ) : null}
    </VStack>
  );

  const listEmpty = useMemo(() => {
    if (!isOrg) return null;
    if (!canViewMembers) {
      return (
        <Text fontSize="sm" color={muted} style={styles.empty}>
          Managers and owners can view the full member list.
        </Text>
      );
    }
    if (membersLoading && members.length === 0) {
      return (
        <Text fontSize="sm" color={muted} style={styles.empty}>
          Loading members…
        </Text>
      );
    }
    if (peopleTotal > 0) {
      return (
        <Text fontSize="sm" color={muted} style={styles.empty}>
          No one matches “{query.trim()}”.
        </Text>
      );
    }
    if (membersError) {
      return (
        <VStack space={3} alignItems="flex-start" style={styles.empty}>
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
      );
    }
    return (
      <VStack space={3} alignItems="stretch" style={styles.empty}>
        <Text fontSize="sm" color={muted}>
          No active members yet.
        </Text>
        {canInvite ? (
          <BaseButton
            title="Invite to workspace"
            variety="secondary"
            btnWidth="100%"
            onPress={() => setInviteOpen(true)}
          />
        ) : null}
      </VStack>
    );
  }, [
    canInvite,
    canViewMembers,
    isOrg,
    loadMembers,
    members.length,
    membersError,
    membersLoading,
    muted,
    peopleTotal,
    query,
  ]);

  if (!showDash) {
    return (
      <ScreenLayout title="People" showBack showMenu={false} maxW="640">
        <Text fontSize="sm" color={muted}>
          Organization People is for internal members.
        </Text>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      title="People"
      subtitle={`${label} · Internal members`}
      showBack
      showMenu={false}
      maxW="640"
      scroll={false}
      listToBottom
      headerRight={
        canInvite ? (
          <BaseButton
            title="Invite"
            variety="primary"
            size="sm"
            btnWidth="auto"
            onPress={() => setInviteOpen(true)}
          />
        ) : undefined
      }
    >
      {header}

      <SectionList<WorkspacePeopleItem, WorkspacePeopleSection & { data: WorkspacePeopleItem[] }>
        sections={sections}
        keyExtractor={(item) => `${item.kind}:${item.row.id}`}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => (
          <View style={[styles.sectionHeader, { backgroundColor: bg }]}>
            <Text
              fontSize="xs"
              fontWeight="bold"
              color={muted}
              style={styles.sectionTitle}
            >
              {section.title.toUpperCase()} · {section.data.length}
            </Text>
          </View>
        )}
        ListEmptyComponent={listEmpty}
        ItemSeparatorComponent={RowSeparator}
        stickySectionHeadersEnabled
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      />

      {canInvite ? (
        <InviteWorkspaceModal
          isOpen={inviteOpen}
          workspaceId={workspaceId}
          rankOptions={inviteRankOptions}
          onClose={() => setInviteOpen(false)}
          onSent={(message) => setStatus(message)}
        />
      ) : null}
    </ScreenLayout>
  );
}

function RowSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  sectionHeader: {
    paddingTop: 12,
    paddingBottom: 6,
  },
  sectionTitle: {
    letterSpacing: 0.6,
  },
  listContent: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  separator: {
    height: 10,
  },
  inviteRow: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
  empty: {
    paddingTop: 4,
  },
});
