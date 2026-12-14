import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { Text, VStack } from "../../../components/ui/layout";
import { useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { useSelector } from "react-redux";

import type { RootState, RosterAssignment, RosterPendingInvite } from "@av/store";
import {
  deletePendingInviteThunk,
  fetchRosterThunk,
  fetchWorkspaceRolesThunk,
  personLabel,
  resendPendingInviteThunk,
  updateRosterAssignmentThunk,
} from "@av/store";
import { roleRank } from "@av/store/src/permissions";
import { hasPermissionForRank } from "@av/store/src/permissions";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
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
import BulkAssignStaffModal from "./BulkAssignStaffModal";

type EventStaffRoute = RouteProp<DashStackParamList, "eventStaff">;

/** Lead setup: roster + assign staff (moved off Overview). */
export default function EventStaffScreen() {
  const route = useRoute<EventStaffRoute>();
  const { workspaceId, eventId } = route.params;
  const { muted, text } = useThemeColors();
  const [isAssignStaffOpen, setIsAssignStaffOpen] = useState(false);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [editing, setEditing] = useState<RosterAssignment | null>(null);
  const [draftRank, setDraftRank] = useState(roleRank.crew);
  const [savingRank, setSavingRank] = useState(false);
  const [rankError, setRankError] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [pendingActionError, setPendingActionError] = useState<string | null>(
    null,
  );
  const [assignNotice, setAssignNotice] = useState<string | null>(null);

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

  const staffSubtitle = rosterMatchesEvent
    ? `${assignments.length} on roster${
        pendingInvites.length > 0 ? ` · ${pendingInvites.length} pending` : ""
      }`
    : "View and assign event staff";

  return (
    <>
      <ScreenLayout
        title="Staff"
        subtitle={event.name}
        showBack
        showMenu={false}
        maxW="720"
      >
        <BaseCard variant="outline">
          <Text fontSize="sm" color={muted} mb={3}>
            {staffSubtitle}
          </Text>

          {rosterFetchStatus === "loading" && (
            <Text fontSize="sm" color={muted} mb={3}>
              Loading roster…
            </Text>
          )}

          {rosterFetchStatus === "failed" && rosterFetchError && (
            <VStack space={2} alignItems="flex-start" mb={3}>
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
          )}

          {pendingActionError ? (
            <Text fontSize="sm" color="red.500" mb={3}>
              {pendingActionError}
            </Text>
          ) : null}

          {assignNotice ? (
            <Text fontSize="sm" color={muted} mb={3}>
              {assignNotice}
            </Text>
          ) : null}

          {rosterMatchesEvent &&
            assignments.length === 0 &&
            pendingInvites.length === 0 && (
              <Text fontSize="sm" color={muted} mb={3}>
                No staff on this event yet.
              </Text>
            )}

          {rosterMatchesEvent &&
            (assignments.length > 0 || pendingInvites.length > 0) && (
              <VStack space={2} mb={3}>
                {assignments.map((a) => (
                  <StaffRow
                    key={a.id}
                    label={personLabel({
                      displayName: a.displayName,
                      email: a.email,
                    })}
                    email={a.email}
                    subtitle={assignmentSubtitle(a)}
                    badge={a.roleName || a.role || "Assigned"}
                    onChangeRole={
                      a.userId
                        ? () => openChangeRole(a)
                        : undefined
                    }
                  />
                ))}
                {pendingInvites.map((p) => (
                  <StaffRow
                    key={p.id}
                    label={personLabel({
                      displayName: p.displayName,
                      email: p.email,
                      fallback: "Pending invite",
                    })}
                    email={p.email}
                    subtitle={
                      pendingActionId === p.id
                        ? "Working…"
                        : pendingSubtitle(p)
                    }
                    badge="Pending"
                    onResendInvite={
                      p.inviteId && pendingActionId == null
                        ? () => onResendInvite(p)
                        : undefined
                    }
                    onRemoveInvite={
                      pendingActionId == null
                        ? () => onRemoveInvite(p)
                        : undefined
                    }
                  />
                ))}
              </VStack>
            )}

          <VStack space={2}>
            <BaseButton
              title="Assign staff"
              onPress={() => setIsAssignStaffOpen(true)}
            />
            <BaseButton
              title="Bulk invite"
              variety="secondary"
              onPress={() => setIsBulkAssignOpen(true)}
            />
          </VStack>
        </BaseCard>
      </ScreenLayout>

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
      <BulkAssignStaffModal
        isOpen={isBulkAssignOpen}
        workspaceId={workspaceId}
        eventId={eventId}
        onClose={() => setIsBulkAssignOpen(false)}
        onDone={(summary) => {
          setPendingActionError(null);
          setAssignNotice(summary);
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
                : "Sets this person’s event rank (must stay at or below their workspace tier)."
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
