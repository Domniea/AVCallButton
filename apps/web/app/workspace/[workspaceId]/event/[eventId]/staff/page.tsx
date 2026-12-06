"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Badge, Text, VStack } from "@chakra-ui/react";

import type { AppDispatch, RootState } from "@av/store";
import type { RosterAssignment, RosterPendingInvite } from "@av/store";
import { fetchRosterThunk, personLabel } from "@av/store";

import AssignStaffModal from "../modals/AssignStaffModal";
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
  const autoRetriedRef = useRef(false);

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
      />

      <EventContent
        title="Staff"
        subtitle={event?.name}
        headerRight={
          <BaseButton
            title="Assign staff"
            btnWidth="auto"
            onClick={() => setAssignOpen(true)}
          />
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
            {pendingInvites.map((p) => (
              <AdminListRow
                key={p.id}
                title={personLabel({
                  displayName: p.displayName,
                  email: p.email,
                  fallback: "Pending invite",
                })}
                subtitle={pendingSubtitle(p)}
                compact
                rightElement={
                  <Badge size="sm" variant="outline">
                    Pending
                  </Badge>
                }
              />
            ))}
          </VStack>
        ) : null}
      </EventContent>
    </>
  );
}
