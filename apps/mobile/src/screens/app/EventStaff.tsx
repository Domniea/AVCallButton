import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as Clipboard from "expo-clipboard";
import { Alert, SectionList, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text, VStack } from "../../../components/ui/layout";
import { useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { useSelector } from "react-redux";

import type {
  RootState,
  RosterAssignment,
  RosterPendingInvite,
  RosterSection,
  RosterSectionItem,
} from "@av/store";
import {
  deletePendingInviteThunk,
  fetchRosterThunk,
  fetchWorkspaceRolesThunk,
  groupEventRoster,
  personLabel,
  resendPendingInviteThunk,
  ROSTER_SEARCH_THRESHOLD,
  updateRosterAssignmentThunk,
} from "@av/store";
import { roleRank } from "@av/store/src/permissions";
import { hasPermissionForRank } from "@av/store/src/permissions";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { RankOptionPicker } from "../../../components/RankOptionPicker";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import {
  assignmentSubtitle,
  pendingSubtitle,
} from "../../event/eventHelpers";
import { StaffRow } from "../../event/EventUi";
import { useEventScreenData } from "../../event/useEventScreenData";
import { rankOptionsFromRoles } from "../../lib/workspaceRoleLabels";
import type { DashStackParamList } from "../../navigation/types";
import AssignStaffModal from "./AssignStaffModal";

type EventStaffRoute = RouteProp<DashStackParamList, "eventStaff">;

/** Lead setup: roster + assign staff (moved off Overview). */
export default function EventStaffScreen() {
  const route = useRoute<EventStaffRoute>();
  const { workspaceId, eventId } = route.params;
  const { muted, text, bg } = useThemeColors();
  const [isAssignStaffOpen, setIsAssignStaffOpen] = useState(false);
  const [editing, setEditing] = useState<RosterAssignment | null>(null);
  const [draftRank, setDraftRank] = useState(roleRank.crew);
  const [savingRank, setSavingRank] = useState(false);
  const [rankError, setRankError] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [pendingActionError, setPendingActionError] = useState<string | null>(
    null,
  );
  const [assignNotice, setAssignNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const myWorkspaceRank = useSelector((state: RootState) => {
    const ws = state.workspace.workspaces.find(
      (w) => w.workspaceId === workspaceId,
    );
    return ws?.roleRank ?? 0;
  });
  const workspaceRoles = useSelector(
    (state: RootState) => state.workspace.rolesByWorkspaceId[workspaceId],
  );
  const canChangeWorkspaceRole = hasPermissionForRank(
    myWorkspaceRank,
    "workspace:changeRole",
  );

  const {
    authStatus,
    event,
    eventsFetchStatus,
    assignments,
    pendingInvites,
    rosterMatchesEvent,
    rosterFetchStatus,
    rosterFetchError,
    dispatch,
  } = useEventScreenData(workspaceId, eventId);

  useEffect(() => {
    void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
  }, [dispatch, workspaceId]);

  const openChangeRole = useCallback((row: RosterAssignment) => {
    setEditing(row);
    setDraftRank(row.eventRank);
    setRankError(null);
  }, []);

  const onResendInvite = useCallback(
    (row: RosterPendingInvite) => {
      setPendingActionError(null);
      setPendingActionId(row.id);
      void dispatch(
        resendPendingInviteThunk({ eventId, eventInviteId: row.id }),
      )
        .unwrap()
        .then(() => {
          Alert.alert("Invite resent", `Sent again to ${row.email ?? "them"}.`);
        })
        .catch((err: unknown) => {
          setPendingActionError(
            typeof err === "string" ? err : "Could not resend invite.",
          );
        })
        .finally(() => setPendingActionId(null));
    },
    [dispatch, eventId],
  );

  const onRemoveInvite = useCallback(
    (row: RosterPendingInvite) => {
      Alert.alert(
        "Remove invite?",
        `Remove ${row.email ?? "this pending invite"} from the event roster?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => {
              setPendingActionError(null);
              setPendingActionId(row.id);
              void dispatch(
                deletePendingInviteThunk({
                  eventId,
                  eventInviteId: row.id,
                }),
              )
                .unwrap()
                .catch((err: unknown) => {
                  setPendingActionError(
                    typeof err === "string" ? err : "Could not remove invite.",
                  );
                })
                .finally(() => setPendingActionId(null));
            },
          },
        ],
      );
    },
    [dispatch, eventId],
  );

  const rankOptions = useMemo(() => {
    const ceiling = Math.min(myWorkspaceRank, roleRank.manager);
    return rankOptionsFromRoles(
      [roleRank.guest, roleRank.crew, roleRank.lead, roleRank.manager],
      workspaceRoles,
    ).filter((o) => o.rank <= ceiling);
  }, [myWorkspaceRank, workspaceRoles]);

  const rosterTotal = assignments.length + pendingInvites.length;
  const showSearch = rosterMatchesEvent && rosterTotal > ROSTER_SEARCH_THRESHOLD;
  const sections = useMemo(
    () =>
      groupEventRoster({
        assignments: rosterMatchesEvent ? assignments : [],
        pendingInvites: rosterMatchesEvent ? pendingInvites : [],
        query: showSearch ? query : "",
      }).map((section) => ({ ...section, data: section.items })),
    [assignments, pendingInvites, query, rosterMatchesEvent, showSearch],
  );

  const [menuItem, setMenuItem] = useState<RosterSectionItem | null>(null);
  const closeMenu = useCallback(() => setMenuItem(null), []);

  const renderItem = useCallback(
    ({ item }: { item: RosterSectionItem }) => (
      <RosterRow
        item={item}
        busy={item.kind === "pending" && pendingActionId === item.row.id}
        onOpenMenu={setMenuItem}
      />
    ),
    [pendingActionId],
  );

  const menuItems = useMemo(() => {
    if (!menuItem) return [];
    const email = menuItem.row.email;
    const items: { key: string; label: string; onPress: () => void }[] = [];
    if (menuItem.kind === "assignment") {
      const a = menuItem.row;
      if (a.userId) {
        items.push({
          key: "change-role",
          label: "Change role",
          onPress: () => openChangeRole(a),
        });
      }
    } else if (pendingActionId == null) {
      const p = menuItem.row;
      if (p.inviteId) {
        items.push({
          key: "resend",
          label: "Resend invite",
          onPress: () => onResendInvite(p),
        });
      }
      items.push({
        key: "remove",
        label: "Remove invite",
        onPress: () => onRemoveInvite(p),
      });
    }
    if (email) {
      items.push({
        key: "copy",
        label: "Copy email",
        onPress: () => void Clipboard.setStringAsync(email),
      });
    }
    return items;
  }, [menuItem, onRemoveInvite, onResendInvite, openChangeRole, pendingActionId]);

  const onSaveRank = useCallback(() => {
    if (!editing) return;
    setSavingRank(true);
    setRankError(null);
    void dispatch(
      updateRosterAssignmentThunk({
        eventId,
        assignmentId: editing.id,
        data: {
          eventRank: draftRank,
          // Owners can also fix accidental workspace tier (e.g. both set to 10).
          ...(canChangeWorkspaceRole
            ? { workspaceRoleRank: draftRank }
            : {}),
        },
      }),
    )
      .unwrap()
      .then(async () => {
        await dispatch(fetchRosterThunk(eventId)).unwrap();
        setEditing(null);
      })
      .catch((err: unknown) => {
        setRankError(
          typeof err === "string" ? err : "Could not update role.",
        );
      })
      .finally(() => setSavingRank(false));
  }, [
    canChangeWorkspaceRole,
    dispatch,
    draftRank,
    editing,
    eventId,
  ]);

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (!event && eventsFetchStatus === "succeeded") {
    return <LoadingScreen message="Event not found" />;
  }

  if (!event) {
    return <LoadingScreen message="Loading event…" />;
  }

  const rosterCount = rosterMatchesEvent
    ? `${assignments.length} on roster${
        pendingInvites.length > 0 ? ` · ${pendingInvites.length} pending` : ""
      }`
    : null;

  return (
    <>
      <ScreenLayout
        title="Event team"
        subtitle={event.name}
        showBack
        showMenu={false}
        maxW="720"
        scroll={false}
        listToBottom
        headerRight={
          <BaseButton
            title="Add"
            size="sm"
            btnWidth="auto"
            leftIcon={<Ionicons name="person-add-outline" size={16} color="#fff" />}
            onPress={() => setIsAssignStaffOpen(true)}
          />
        }
      >
        <VStack space={2} pb={1}>
          <Text fontSize="sm" color={muted}>
            {rosterCount || "People on this event"}
          </Text>

          {showSearch ? (
            <BaseInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search team"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          ) : null}

          {rosterFetchStatus === "loading" ? (
            <Text fontSize="sm" color={muted}>
              Loading roster…
            </Text>
          ) : null}

          {rosterFetchStatus === "failed" && rosterFetchError ? (
            <VStack space={2} alignItems="flex-start">
              <Text fontSize="sm" color="red.500">
                {rosterFetchError}
              </Text>
              <BaseButton
                title="Retry roster"
                variety="tertiary"
                btnWidth="auto"
                onPress={() => void dispatch(fetchRosterThunk(eventId))}
              />
            </VStack>
          ) : null}

          {pendingActionError ? (
            <Text fontSize="sm" color="red.500">
              {pendingActionError}
            </Text>
          ) : null}

          {assignNotice ? (
            <Text fontSize="sm" color={muted}>
              {assignNotice}
            </Text>
          ) : null}
        </VStack>

        <SectionList<RosterSectionItem, RosterSection & { data: RosterSectionItem[] }>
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
          ItemSeparatorComponent={RowSeparator}
          stickySectionHeadersEnabled
          initialNumToRender={14}
          maxToRenderPerBatch={10}
          windowSize={9}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            rosterMatchesEvent ? (
              <Text fontSize="sm" color={muted}>
                {rosterTotal === 0
                  ? "No staff on this event yet. Tap Add to bring people in."
                  : `No one matches “${query.trim()}”.`}
              </Text>
            ) : null
          }
        />
      </ScreenLayout>

      <BaseBottomSheet
        isOpen={menuItem != null}
        onClose={closeMenu}
        title={menuItem ? rosterItemLabel(menuItem) : undefined}
        subtitle={menuItem ? rosterItemSubtitle(menuItem) : undefined}
        items={menuItems}
      />

      <AssignStaffModal
        isOpen={isAssignStaffOpen}
        workspaceId={workspaceId}
        eventId={eventId}
        onClose={() => setIsAssignStaffOpen(false)}
        onAssigned={(message) => {
          setPendingActionError(null);
          setAssignNotice(message);
        }}
      />

      <BaseBottomSheet
        isOpen={editing != null}
        onClose={() => setEditing(null)}
        title="Change role"
        subtitle={
          editing?.email
            ? canChangeWorkspaceRole
              ? `${editing.email} · updates workspace + event rank`
              : `${editing.email} · event rank only`
            : undefined
        }
        showCancel
      >
        <VStack space={4} px={4} pb={4} alignItems="stretch">
          <RankOptionPicker
            label="Role"
            value={draftRank}
            options={rankOptions}
            hint={
              canChangeWorkspaceRole
                ? "As owner you can demote an accidental Owner/Lead down to Crew."
                : "Sets this person’s event rank. Workspace role is the usual default."
            }
            onChange={setDraftRank}
          />
          {rankError ? (
            <Text fontSize="sm" color="red.500">
              {rankError}
            </Text>
          ) : null}
          <BaseButton
            title={savingRank ? "Saving…" : "Save role"}
            variety="primary"
            btnWidth="100%"
            isDisabled={savingRank}
            onPress={onSaveRank}
          />
          <Text fontSize="xs" color={muted}>
            Current: {editing?.roleName ?? "—"} (event rank{" "}
            {editing?.eventRank ?? "—"})
          </Text>
          <Text fontSize="xs" color={text}>
            You can’t change your own rank here.
          </Text>
        </VStack>
      </BaseBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
  },
  sectionHeader: {
    paddingTop: 12,
    paddingBottom: 6,
  },
  sectionTitle: {
    letterSpacing: 0.6,
  },
  separator: {
    height: 8,
  },
});

function rosterItemLabel(item: RosterSectionItem) {
  return personLabel({
    displayName: item.row.displayName,
    email: item.row.email,
    fallback: item.kind === "pending" ? "Pending invite" : undefined,
  });
}

function rosterItemSubtitle(item: RosterSectionItem) {
  return item.kind === "pending"
    ? pendingSubtitle(item.row)
    : assignmentSubtitle(item.row);
}

const RosterRow = memo(function RosterRow({
  item,
  busy,
  onOpenMenu,
}: {
  item: RosterSectionItem;
  busy: boolean;
  onOpenMenu: (item: RosterSectionItem) => void;
}) {
  const openMenu = useCallback(() => onOpenMenu(item), [item, onOpenMenu]);
  return (
    <StaffRow
      label={rosterItemLabel(item)}
      subtitle={busy ? "Working…" : rosterItemSubtitle(item)}
      badge={
        item.kind === "pending"
          ? "Pending"
          : item.row.roleName || item.row.role || "Assigned"
      }
      onOpenMenu={openMenu}
    />
  );
});

function RowSeparator() {
  return <View style={styles.separator} />;
}
