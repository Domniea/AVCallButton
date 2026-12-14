"use client";

import { useEffect, useMemo, useState } from "react";
import { HStack, Text, Textarea, VStack } from "@chakra-ui/react";
import { useParams } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { AppDispatch, RootState } from "@av/store";
import {
  ASSIGN_WORKSPACE_ROLE_OPTIONS,
  BULK_STAFF_EMAIL_CAP,
  fetchWorkspaceRolesThunk,
  normalizeStaffEmail,
  parseBulkStaffEmails,
  runBulkAssignStaff,
  summarizeBulkAssignResults,
  type BulkAssignStaffRowResult,
} from "@av/store";
import { fetchRosterThunk } from "@av/store/src/roster/roster.thunks";
import { roleRank } from "@av/store/src/permissions";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseModal } from "@/components/reusable/BaseModal";

type BulkAssignStaffModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onDone?: (summary: string) => void;
};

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
        {options.map((opt) => (
          <BaseButton
            key={opt.rank}
            title={opt.label}
            variety={value === opt.rank ? "primary" : "secondary"}
            btnWidth="auto"
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.rank)}
          />
        ))}
      </HStack>
    </VStack>
  );
}

export default function BulkAssignStaffModal({
  isOpen,
  onClose,
  onDone,
}: BulkAssignStaffModalProps) {
  const { eventId, workspaceId } = useParams<{
    eventId: string;
    workspaceId: string;
  }>();
  const dispatch = useDispatch<AppDispatch>();
  const [raw, setRaw] = useState("");
  const [inviteRank, setInviteRank] = useState(roleRank.crew);
  const [eventRank, setEventRank] = useState(roleRank.crew);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [results, setResults] = useState<BulkAssignStaffRowResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!isOpen || !workspaceId) return;
    if (!workspaceRoles?.length) {
      void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
    }
  }, [dispatch, isOpen, workspaceId, workspaceRoles?.length]);

  const handleClose = () => {
    if (busy) return;
    setRaw("");
    setInviteRank(roleRank.crew);
    setEventRank(roleRank.crew);
    setProgress(null);
    setResults(null);
    setError(null);
    onClose();
  };

  const onSubmit = async () => {
    setError(null);
    setResults(null);
    if (preview.emails.length === 0) {
      setError("Paste at least one valid email.");
      return;
    }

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
        inviteRank,
        eventRank,
        alreadyOnRoster,
        onProgress: (done, total) => setProgress({ done, total }),
      });

      setResults(rows);
      await dispatch(fetchRosterThunk(eventId as string)).unwrap();
      onDone?.(summarizeBulkAssignResults(rows));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bulk assign failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      title="Bulk invite"
      size="lg"
      scrollBehavior="inside"
    >
      <BaseModal.Body>
        <VStack align="stretch" gap={4}>
          <Text fontSize="sm" color="gray.500">
            Paste emails (one per line, or comma/CSV). Up to{" "}
            {BULK_STAFF_EMAIL_CAP} per batch. New people get the invite level;
            existing workspace members get the event rank (capped by their
            workspace role).
          </Text>

          <VStack align="stretch" gap={1}>
            <Text fontSize="sm" fontWeight="600" color="text">
              Emails
            </Text>
            <Textarea
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={"tech1@example.com\ntech2@example.com"}
              minH="140px"
              disabled={busy}
              bg="surface"
              borderColor="cardBorder"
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

          <RankChips
            label="Invite level (new to workspace)"
            hint="Sets workspace role and event rank to the same level."
            value={inviteRank}
            options={assignableRanks}
            disabled={busy}
            onChange={setInviteRank}
          />

          <RankChips
            label="Event rank (already in workspace)"
            hint="Powers on this event only. Auto-capped per person."
            value={eventRank}
            options={assignableRanks}
            disabled={busy}
            onChange={setEventRank}
          />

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

          {error ? (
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
          title={results ? "Close" : "Cancel"}
          btnWidth="auto"
          disabled={busy}
          onClick={handleClose}
        />
        {!results ? (
          <BaseButton
            variety="primary"
            type="button"
            title={busy ? "Assigning…" : "Assign all"}
            btnWidth="auto"
            disabled={busy || preview.emails.length === 0}
            onClick={() => void onSubmit()}
          />
        ) : null}
      </BaseModal.Footer>
    </BaseModal>
  );
}
