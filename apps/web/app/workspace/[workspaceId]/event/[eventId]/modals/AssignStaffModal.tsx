"use client";

import { useEffect, useMemo, useState } from "react";
import { Box, HStack, Text, Textarea, VStack } from "@chakra-ui/react";
import { useParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, RootState } from "@av/store";
import {
  ASSIGN_WORKSPACE_ROLE_OPTIONS,
  BULK_STAFF_EMAIL_CAP,
  buildAssignStaffPayload,
  fetchWorkspaceRolesThunk,
  normalizeStaffEmail,
  parseBulkStaffEmails,
  runBulkAssignStaff,
  summarizeBulkAssignResults,
  useMemberEmailLookup,
  type BulkAssignStaffRowResult,
} from "@av/store";
import {
  assignStaffThunk,
  fetchRosterThunk,
} from "@av/store/src/roster/roster.thunks";
import { roleRank } from "@av/store/src/permissions";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseModal } from "@/components/reusable/BaseModal";

type AssignStaffModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onAssigned?: (message: string) => void;
};

function lookupStatusMessage(
  lookup: ReturnType<typeof useMemberEmailLookup>["lookup"],
): string | null {
  if (lookup.status === "loading") return "Checking workspace…";
  if (lookup.status === "error") return lookup.message;
  if (lookup.status === "found") {
    const role =
      lookup.result.workspaceRoleName ||
      lookup.result.workspaceRole ||
      "member";
    if (lookup.result.kind === "pending_invite") {
      return `Pending invite as ${role}.`;
    }
    if (lookup.result.membershipStatus === "INACTIVE") {
      return `Inactive ${role}. They’ll be reactivated.`;
    }
    return `Already a workspace ${role}.`;
  }
  if (lookup.status === "not_found") {
    return "New to this workspace.";
  }
  return null;
}

function RankChips({
  label,
  hint,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: number;
  options: Array<{ label: string; rank: number }>;
  onChange: (rank: number) => void;
  disabled?: boolean;
}) {
  return (
    <VStack align="stretch" gap={2}>
      <Text fontSize="sm" fontWeight="600" color="text">
        {label}
      </Text>
      {hint ? (
        <Text fontSize="xs" color="gray.500">
          {hint}
        </Text>
      ) : null}
      <HStack gap={2} flexWrap="wrap">
        {options.map((opt) => {
          const selected = value === opt.rank;
          return (
            <Box
              key={opt.rank}
              as="button"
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
              opacity={disabled ? 0.6 : 1}
              cursor={disabled ? "not-allowed" : "pointer"}
              disabled={disabled}
              onClick={() => {
                if (!disabled) onChange(opt.rank);
              }}
            >
              {opt.label}
            </Box>
          );
        })}
      </HStack>
    </VStack>
  );
}

export default function AssignStaffModal({
  isOpen,
  onClose,
  onAssigned,
}: AssignStaffModalProps) {
  const { eventId, workspaceId } = useParams<{
    eventId: string;
    workspaceId: string;
  }>();
  const dispatch = useDispatch<AppDispatch>();
  const [raw, setRaw] = useState("");
  const [eventRank, setEventRank] = useState(roleRank.crew);
  const [workspaceRoleRank, setWorkspaceRoleRank] = useState(roleRank.crew);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [results, setResults] = useState<BulkAssignStaffRowResult[] | null>(
    null,
  );
  const [submitError, setSubmitError] = useState<string | null>(null);

  const workspaceRoles = useSelector(
    (state: RootState) =>
      state.workspace.rolesByWorkspaceId[workspaceId as string],
  );
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const pendingInvites = useSelector(
    (state: RootState) => state.roster.pendingInvites,
  );

  const assignableRanks = useMemo(() => {
    const ranks = [
      roleRank.guest,
      roleRank.crew,
      roleRank.lead,
      roleRank.manager,
    ];
    return ranks.map((rank) => {
      const custom = workspaceRoles?.find((r) => r.rank === rank)?.name?.trim();
      const fallback =
        ASSIGN_WORKSPACE_ROLE_OPTIONS.find((o) => o.rank === rank)?.label ??
        `Rank ${rank}`;
      return { rank, label: custom || fallback };
    });
  }, [workspaceRoles]);

  const preview = useMemo(() => parseBulkStaffEmails(raw), [raw]);
  const isMulti = preview.emails.length > 1;
  const singleEmail = preview.emails.length === 1 ? preview.emails[0]! : "";

  const { lookup, resetLookup } = useMemberEmailLookup(
    workspaceId,
    isMulti ? "" : singleEmail,
    isOpen && !isMulti && Boolean(singleEmail),
  );

  const isExternalInvite = !isMulti && lookup.status === "not_found";
  const isExisting = !isMulti && lookup.status === "found";
  const [confirmOpen, setConfirmOpen] = useState(false);

  const eventRankOptions = assignableRanks;
  const existingWorkspaceRank = isExisting
    ? lookup.result.workspaceRoleRank
    : null;
  const existingWorkspaceRole =
    isExisting
      ? lookup.result.workspaceRoleName ||
        lookup.result.workspaceRole ||
        "member"
      : null;
  const selectedEventRole =
    eventRankOptions.find((o) => o.rank === eventRank)?.label ?? "this role";
  const needsRoleConfirm =
    isExisting &&
    existingWorkspaceRank != null &&
    eventRank > existingWorkspaceRank;

  useEffect(() => {
    if (!isOpen || !workspaceId) return;
    if (!workspaceRoles?.length) {
      void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
    }
  }, [dispatch, isOpen, workspaceId, workspaceRoles?.length]);

  useEffect(() => {
    if (lookup.status !== "found") return;
    setEventRank(lookup.result.workspaceRoleRank);
  }, [lookup]);

  useEffect(() => {
    if (!isExternalInvite) return;
    setEventRank(workspaceRoleRank);
  }, [isExternalInvite, workspaceRoleRank]);

  const resetAndClose = () => {
    setRaw("");
    setEventRank(roleRank.crew);
    setWorkspaceRoleRank(roleRank.crew);
    setProgress(null);
    setResults(null);
    setSubmitError(null);
    setBusy(false);
    setConfirmOpen(false);
    resetLookup();
    onClose();
  };

  const handleClose = () => {
    if (busy) return;
    resetAndClose();
  };

  const onSubmitSingle = async () => {
    const { payload, error } = buildAssignStaffPayload(
      {
        email: singleEmail,
        eventRank,
        workspaceRoleRank,
      },
      lookup,
    );
    if (!payload) {
      setSubmitError(error);
      return;
    }

    setBusy(true);
    try {
      const result = await dispatch(
        assignStaffThunk({ eventId: eventId as string, data: payload }),
      ).unwrap();
      await dispatch(fetchRosterThunk(eventId as string)).unwrap();
      onAssigned?.(result.message);
      resetAndClose();
    } catch (err) {
      setSubmitError(
        typeof err === "string" ? err : "Could not assign staff. Try again.",
      );
      setBusy(false);
    }
  };

  const onSubmitMulti = async () => {
    setBusy(true);
    setProgress({ done: 0, total: preview.emails.length });
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");

      const alreadyOnRoster = [
        ...assignments.map((a) => normalizeStaffEmail(a.email ?? "")),
        ...pendingInvites.map((p) => normalizeStaffEmail(p.email ?? "")),
      ].filter(Boolean);

      const rows = await runBulkAssignStaff({
        token,
        workspaceId: workspaceId as string,
        eventId: eventId as string,
        emails: preview.emails,
        rank: workspaceRoleRank,
        alreadyOnRoster,
        onProgress: (done, total) => setProgress({ done, total }),
      });

      setResults(rows);
      await dispatch(fetchRosterThunk(eventId as string)).unwrap();
      onAssigned?.(summarizeBulkAssignResults(rows));
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not add people. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = async () => {
    setSubmitError(null);
    setResults(null);
    if (preview.emails.length === 0) {
      setSubmitError("Enter at least one valid email.");
      return;
    }
    if (isMulti) {
      await onSubmitMulti();
      return;
    }
    if (needsRoleConfirm && !confirmOpen) {
      setConfirmOpen(true);
      return;
    }
    setConfirmOpen(false);
    await onSubmitSingle();
  };

  const statusMessage = isMulti ? null : lookupStatusMessage(lookup);
  const lookupBlocking =
    !isMulti &&
    (lookup.status === "idle" ||
      lookup.status === "loading" ||
      lookup.status === "error");
  const submitDisabled =
    busy ||
    preview.emails.length === 0 ||
    (!isMulti && lookupBlocking) ||
    Boolean(results);

  const submitLabel = busy
    ? isMulti
      ? "Adding…"
      : "Adding…"
    : isMulti
      ? `Invite ${preview.emails.length}`
      : "Add to event";

  return (
    <>
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      title="Add to this event"
      size={isMulti || results ? "lg" : "md"}
      scrollBehavior="inside"
    >
      <BaseModal.Body>
        <VStack align="stretch" gap={4}>
          <VStack align="stretch" gap={1}>
            <Text fontSize="sm" fontWeight="600" color="text">
              Email{isMulti ? "s" : ""}
            </Text>
            <Textarea
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder="Email or paste a list"
              minH={isMulti ? "140px" : "88px"}
              disabled={busy || Boolean(results)}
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

          {raw.trim() ? (
            <Text fontSize="sm" color="gray.500">
              {preview.emails.length} ready
              {preview.duplicatesRemoved
                ? ` · ${preview.duplicatesRemoved} duplicate${preview.duplicatesRemoved === 1 ? "" : "s"} removed`
                : ""}
              {preview.invalid.length
                ? ` · ${preview.invalid.length} invalid`
                : ""}
              {preview.truncated ? ` · capped at ${BULK_STAFF_EMAIL_CAP}` : ""}
            </Text>
          ) : null}

          {statusMessage ? (
            <Text
              fontSize="sm"
              color={lookup.status === "error" ? "red.500" : "gray.500"}
            >
              {statusMessage}
            </Text>
          ) : null}

          {isMulti || isExternalInvite ? (
            <RankChips
              label={isMulti ? "Role" : "Workspace role"}
              value={workspaceRoleRank}
              options={assignableRanks}
              disabled={busy || Boolean(results)}
              onChange={(rank) => {
                setWorkspaceRoleRank(rank);
                setEventRank(rank);
              }}
            />
          ) : null}

          {isExisting ? (
            <RankChips
              label="Event role"
              value={eventRank}
              options={eventRankOptions}
              disabled={busy || Boolean(results)}
              onChange={setEventRank}
            />
          ) : null}

          {progress && busy ? (
            <Text fontSize="sm" color="gray.500">
              Assigning {progress.done} / {progress.total}…
            </Text>
          ) : null}

          {results ? (
            <VStack align="stretch" gap={1} maxH="200px" overflowY="auto">
              <Text fontSize="sm" fontWeight="600" color="text">
                Results — {summarizeBulkAssignResults(results)}
              </Text>
              {results.map((row) => (
                <Text
                  key={row.email}
                  fontSize="xs"
                  color={
                    row.outcome === "failed"
                      ? "red.500"
                      : row.outcome === "skipped"
                        ? "gray.500"
                        : "text"
                  }
                >
                  {row.email}: {row.message}
                </Text>
              ))}
            </VStack>
          ) : null}

          {submitError ? (
            <Text fontSize="sm" color="red.500">
              {submitError}
            </Text>
          ) : null}
        </VStack>
      </BaseModal.Body>
      <BaseModal.Footer>
        <BaseButton
          variety="tertiary"
          type="button"
          title={results ? "Close" : "Cancel"}
          btnWidth="auto"
          disabled={busy}
          onClick={handleClose}
        />
        {!results ? (
          <BaseButton
            variety="primary"
            type="button"
            title={submitLabel}
            btnWidth="auto"
            disabled={submitDisabled}
            onClick={() => void onSubmit()}
          />
        ) : null}
      </BaseModal.Footer>
    </BaseModal>
    <BaseModal
      isOpen={confirmOpen}
      onClose={() => {
        if (busy) return;
        setConfirmOpen(false);
      }}
      title="Higher event role?"
      size="sm"
    >
      <BaseModal.Body>
        <VStack align="stretch" gap={3}>
          <Text fontSize="sm" color="text">
            {singleEmail} is {existingWorkspaceRole} in this workspace. Assign
            them as {selectedEventRole} on this event?
          </Text>
          <Text fontSize="sm" color="gray.500">
            Are you sure?
          </Text>
        </VStack>
      </BaseModal.Body>
      <BaseModal.Footer>
        <BaseButton
          variety="tertiary"
          type="button"
          title="Cancel"
          btnWidth="auto"
          disabled={busy}
          onClick={() => setConfirmOpen(false)}
        />
        <BaseButton
          variety="primary"
          type="button"
          title={busy ? "Adding…" : "Assign anyway"}
          btnWidth="auto"
          disabled={busy}
          onClick={() => void onSubmit()}
        />
      </BaseModal.Footer>
    </BaseModal>
    </>
  );
}
