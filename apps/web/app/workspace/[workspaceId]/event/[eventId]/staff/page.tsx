"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Badge, HStack, Text, VStack } from "@chakra-ui/react";

import type { AppDispatch, RootState } from "@av/store";
import type { RosterAssignment, RosterPendingInvite } from "@av/store";
import {
  deletePendingInviteThunk,
  fetchRosterThunk,
  personLabel,
  resendPendingInviteThunk,
} from "@av/store";

import AssignStaffModal from "../modals/AssignStaffModal";
import BulkAssignStaffModal from "../modals/BulkAssignStaffModal";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseButton } from "@/components/reusable/BaseButton";
import { EventContent } from "@/components/event/EventContent";
import { SectionLabel } from "@/components/reusable/PageShell";

function assignmentSubtitle(a: RosterAssignment) {
  const parts = [a.roleName, `Event rank ${a.eventRank}`].filter(Boolean);
  return parts.join(" · ");
}

function pendingSubtitle(p: RosterPendingInvite) {
  const parts = [p.roleName, `Event rank ${p.eventRank}`].filter(Boolean);
  return parts.join(" · ");
}

export default function StaffPage() {
  const params = useParams();
  const eventId = params.eventId as string;
  const dispatch = useDispatch<AppDispatch>();
  const [assignOpen, setAssignOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [pendingActionError, setPendingActionError] = useState<string | null>(
    null,
  );
  const [pendingActionNotice, setPendingActionNotice] = useState<string | null>(
    null,
  );
  const autoRetriedRef = useRef(false);

  const runPendingAction = async (
    row: RosterPendingInvite,
    action: "resend" | "remove",
  ) => {
    setPendingActionError(null);
    setPendingActionNotice(null);
    setPendingActionId(row.id);
    try {
      if (action === "resend") {
        await dispatch(
          resendPendingInviteThunk({
            eventId,
            eventInviteId: row.id,
          }),
        ).unwrap();
        setPendingActionNotice(`Invite resent to ${row.email ?? "them"}.`);
      } else {
        await dispatch(
          deletePendingInviteThunk({
            eventId,
            eventInviteId: row.id,
          }),
        ).unwrap();
        setPendingActionNotice("Pending invite removed.");
      }
    } catch (err) {
      setPendingActionError(
        typeof err === "string"
          ? err
          : action === "resend"
            ? "Could not resend invite."
            : "Could not remove invite.",
      );
    } finally {
      setPendingActionId(null);
    }
  };

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const authUser = useSelector((state: RootState) => state.auth.user);
  const event = useSelector((state: RootState) =>
    state.events.events.find((e) => e.id === eventId),
  );
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const pendingInvites = useSelector(
    (state: RootState) => state.roster.pendingInvites,
  );
  const rosterEventId = useSelector((state: RootState) => state.roster.eventId);
  const rosterFetchStatus = useSelector(
    (state: RootState) => state.roster.fetchStatus,
  );
  const rosterFetchError = useSelector(
    (state: RootState) => state.roster.fetchError,
  );
  const rosterMatchesEvent =
    rosterEventId === eventId && rosterFetchStatus === "succeeded";

  useEffect(() => {
    if (authStatus !== "authenticated" || !authUser || !eventId) return;
    void dispatch(fetchRosterThunk(eventId));
  }, [authStatus, authUser, eventId, dispatch]);

  useEffect(() => {
    autoRetriedRef.current = false;
  }, [eventId]);

  useEffect(() => {
    if (
      rosterFetchStatus !== "failed" ||
      rosterEventId !== eventId ||
      autoRetriedRef.current
    ) {
      return;
    }
    autoRetriedRef.current = true;
    const timer = setTimeout(() => {
      void dispatch(fetchRosterThunk(eventId));
    }, 1500);
    return () => clearTimeout(timer);
  }, [rosterFetchStatus, rosterEventId, eventId, dispatch]);

  return (
    <>
      <AssignStaffModal
        isOpen={assignOpen}
        onClose={() => setAssignOpen(false)}
        onAssigned={(message) => {
          setPendingActionError(null);
          setPendingActionNotice(message);
        }}
      />
      <BulkAssignStaffModal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onDone={(summary) => {
          setPendingActionError(null);
          setPendingActionNotice(summary);
        }}
      />

      <EventContent
        title="Staff"
        subtitle={event?.name}
        headerRight={
          <HStack gap={2}>
            <BaseButton
              title="Bulk invite"
              variety="secondary"
              btnWidth="auto"
              onClick={() => setBulkOpen(true)}
            />
            <BaseButton
              title="Assign staff"
              btnWidth="auto"
              onClick={() => setAssignOpen(true)}
            />
          </HStack>
        }
      >
        {rosterFetchStatus === "loading" ? (
          <Text fontSize="sm" color="gray.500">
            Loading roster…
          </Text>
        ) : null}

        {rosterFetchStatus === "failed" && rosterFetchError ? (
          <VStack align="start" gap={2}>
            <Text fontSize="sm" color="red.500">
              {rosterFetchError}
            </Text>
            <BaseButton
              variety="tertiary"
              btnWidth="auto"
              title="Retry"
              onClick={() => void dispatch(fetchRosterThunk(eventId))}
            />
          </VStack>
        ) : null}

        {pendingActionError ? (
          <Text fontSize="sm" color="red.500">
            {pendingActionError}
          </Text>
        ) : null}
        {pendingActionNotice ? (
          <Text fontSize="sm" color="gray.500">
            {pendingActionNotice}
          </Text>
        ) : null}

        {rosterMatchesEvent &&
        assignments.length === 0 &&
        pendingInvites.length === 0 ? (
          <Text fontSize="sm" color="gray.500">
            No staff on this event yet.
          </Text>
        ) : null}

        {rosterMatchesEvent && assignments.length > 0 ? (
          <VStack align="stretch" gap={2}>
            <SectionLabel>Assigned</SectionLabel>
            {assignments.map((a) => (
              <AdminListRow
                key={a.id}
                title={personLabel({
                  displayName: a.displayName,
                  email: a.email,
                })}
                subtitle={assignmentSubtitle(a)}
                compact
                rightElement={
                  <Badge size="sm" variant="subtle">
                    {a.role ?? "Assigned"}
                  </Badge>
                }
              />
            ))}
          </VStack>
        ) : null}

        {rosterMatchesEvent && pendingInvites.length > 0 ? (
          <VStack align="stretch" gap={2}>
            <SectionLabel>Pending invites</SectionLabel>
            {pendingInvites.map((p) => {
              const busy = pendingActionId === p.id;
              return (
                <AdminListRow
                  key={p.id}
                  title={personLabel({
                    displayName: p.displayName,
                    email: p.email,
                    fallback: "Pending invite",
                  })}
                  subtitle={busy ? "Working…" : pendingSubtitle(p)}
                  compact
                  rightElement={
                    <HStack gap={2} align="center">
                      <Badge size="sm" variant="outline">
                        Pending
                      </Badge>
                      {p.inviteId ? (
                        <BaseButton
                          variety="tertiary"
                          title="Resend"
                          btnWidth="auto"
                          disabled={pendingActionId != null}
                          onClick={() => void runPendingAction(p, "resend")}
                        />
                      ) : null}
                      <BaseButton
                        variety="tertiary"
                        title="Remove"
                        btnWidth="auto"
                        disabled={pendingActionId != null}
                        onClick={() => void runPendingAction(p, "remove")}
                      />
                    </HStack>
                  }
                />
              );
            })}
          </VStack>
        ) : null}
      </EventContent>
    </>
  );
}
