import React from "react";
import {
  Modal as RNModal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { fetchAuthSession } from "aws-amplify/auth";
import { useDispatch, useSelector } from "react-redux";

import type { AppDispatch, RootState } from "@av/store";
import {
  BULK_STAFF_EMAIL_CAP,
  assignStaffThunk,
  buildAssignStaffPayload,
  fetchRosterThunk,
  fetchWorkspaceRolesThunk,
  normalizeStaffEmail,
  parseBulkStaffEmails,
  runBulkAssignStaff,
  summarizeBulkAssignResults,
  useMemberEmailLookup,
  type BulkAssignStaffRowResult,
} from "@av/store";
import { roleRank } from "@av/store/src/permissions";

import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { RankOptionPicker } from "../../../components/RankOptionPicker";
import {
  Box,
  HStack,
  Text,
  VStack,
  useColorModeValue,
} from "../../../components/ui/layout";
import { rankOptionsFromRoles } from "../../lib/workspaceRoleLabels";

type AssignStaffModalProps = {
  isOpen: boolean;
  workspaceId: string;
  eventId: string;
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
      return `Pending workspace invite as ${role}. Pick their event rank (cannot exceed that workspace role).`;
    }
    if (lookup.result.membershipStatus === "INACTIVE") {
      return `Inactive ${role} in this workspace. They’ll be reactivated — pick event rank only.`;
    }
    return `Already a workspace ${role}. Pick event rank only (cannot exceed workspace role).`;
  }
  if (lookup.status === "not_found") {
    return "New here — external event seat. Level sets workspace role and event rank the same. For internal org access, invite from Organization → People.";
  }
  return null;
}

export default function AssignStaffModal({
  isOpen,
  workspaceId,
  eventId,
  onClose,
  onAssigned,
}: AssignStaffModalProps) {
  const dispatch = useDispatch<AppDispatch>();
  const textColor = useColorModeValue("text", "textDark");
  const surface = useColorModeValue("surface", "surfaceDark");
  const muted = useColorModeValue("muted", "mutedDark");

  const [raw, setRaw] = React.useState("");
  const [eventRank, setEventRank] = React.useState(roleRank.crew);
  const [workspaceRoleRank, setWorkspaceRoleRank] = React.useState(
    roleRank.crew,
  );
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);
  const [results, setResults] = React.useState<BulkAssignStaffRowResult[] | null>(
    null,
  );
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const workspaceRoles = useSelector(
    (state: RootState) => state.workspace.rolesByWorkspaceId[workspaceId],
  );
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const pendingInvites = useSelector(
    (state: RootState) => state.roster.pendingInvites,
  );

  const assignableRanks = React.useMemo(
    () =>
      rankOptionsFromRoles(
        [roleRank.guest, roleRank.crew, roleRank.lead, roleRank.manager],
        workspaceRoles,
      ),
    [workspaceRoles],
  );

  const preview = React.useMemo(() => parseBulkStaffEmails(raw), [raw]);
  const isMulti = preview.emails.length > 1;
  const singleEmail = preview.emails.length === 1 ? preview.emails[0]! : "";

  const { lookup, resetLookup } = useMemberEmailLookup(
    workspaceId,
    isMulti ? "" : singleEmail,
    isOpen && !isMulti && Boolean(singleEmail),
  );

  const isExternalInvite = !isMulti && lookup.status === "not_found";
  const isExisting = !isMulti && lookup.status === "found";
  const maxEventRank = isExisting
    ? lookup.result.workspaceRoleRank
    : roleRank.manager;

  const eventRankOptions = React.useMemo(
    () => assignableRanks.filter((o) => o.rank <= maxEventRank),
    [assignableRanks, maxEventRank],
  );

  React.useEffect(() => {
    if (!isOpen) return;
    if (!workspaceRoles?.length) {
      void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
    }
  }, [dispatch, isOpen, workspaceId, workspaceRoles?.length]);

  React.useEffect(() => {
    if (!isExisting) return;
    if (eventRank > maxEventRank) setEventRank(maxEventRank);
  }, [eventRank, isExisting, maxEventRank]);

  React.useEffect(() => {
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
        assignStaffThunk({ eventId, data: payload }),
      ).unwrap();
      await dispatch(fetchRosterThunk(eventId)).unwrap();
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
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) throw new Error("Not signed in");

      const alreadyOnRoster = [
        ...assignments.map((a) => normalizeStaffEmail(a.email ?? "")),
        ...pendingInvites.map((p) => normalizeStaffEmail(p.email ?? "")),
      ].filter(Boolean);

      const rows = await runBulkAssignStaff({
        token,
        workspaceId,
        eventId,
        emails: preview.emails,
        rank: workspaceRoleRank,
        alreadyOnRoster,
        onProgress: (done, total) => setProgress({ done, total }),
      });

      setResults(rows);
      await dispatch(fetchRosterThunk(eventId)).unwrap();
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
    ? "Adding…"
    : isMulti
      ? `Invite ${preview.emails.length}`
      : "Add to event";

  return (
    <RNModal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={handleClose} />
          <Box
            bg={surface}
            borderRadius="xl"
            mx={4}
            p={5}
            maxW="440"
            w="100%"
            alignSelf="center"
            shadow="card"
            maxH="90%"
          >
            <HStack justifyContent="space-between" alignItems="center" mb={4}>
              <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                Add to this event
              </Text>
              <Pressable onPress={handleClose} hitSlop={12} disabled={busy}>
                <Text fontSize="xl" color={muted}>
                  ×
                </Text>
              </Pressable>
            </HStack>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={styles.scroll}
            >
              <VStack space={4}>
                <Text fontSize="sm" color={muted}>
                  One email or paste several (newlines, commas, or CSV). New
                  people get an external seat (not full org access). For
                  internal org access, invite from Organization → People. Up to{" "}
                  {BULK_STAFF_EMAIL_CAP} per batch.
                </Text>

                <BaseInput
                  label={isMulti ? "Emails" : "Email"}
                  value={raw}
                  onChangeText={setRaw}
                  placeholder={"technician@example.com\nor paste a list…"}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  multiline
                  numberOfLines={isMulti ? 6 : 3}
                  editable={!busy && !results}
                  style={styles.textarea}
                />

                {raw.trim() ? (
                  <Text fontSize="sm" color={muted}>
                    {preview.emails.length} ready
                    {preview.duplicatesRemoved
                      ? ` · ${preview.duplicatesRemoved} duplicate${preview.duplicatesRemoved === 1 ? "" : "s"} removed`
                      : ""}
                    {preview.invalid.length
                      ? ` · ${preview.invalid.length} invalid`
                      : ""}
                    {preview.truncated
                      ? ` · capped at ${BULK_STAFF_EMAIL_CAP}`
                      : ""}
                  </Text>
                ) : null}

                {statusMessage ? (
                  <Text
                    fontSize="sm"
                    color={lookup.status === "error" ? "red.500" : muted}
                  >
                    {statusMessage}
                  </Text>
                ) : null}

                {isMulti || isExternalInvite ? (
                  <RankOptionPicker
                    label="Level"
                    value={workspaceRoleRank}
                    hint={
                      isMulti
                        ? "External: workspace role and event rank match. Existing: event rank only (auto-capped)."
                        : "External seat: workspace role and event rank match."
                    }
                    options={assignableRanks}
                    onChange={(rank) => {
                      setWorkspaceRoleRank(rank);
                      setEventRank(rank);
                    }}
                  />
                ) : null}

                {isExisting ? (
                  <RankOptionPicker
                    label="Event rank"
                    value={eventRank}
                    hint="Powers on this event only. Cannot exceed their workspace role."
                    options={eventRankOptions}
                    onChange={setEventRank}
                  />
                ) : null}

                {progress && busy ? (
                  <Text fontSize="sm" color={muted}>
                    Assigning {progress.done} / {progress.total}…
                  </Text>
                ) : null}

                {results ? (
                  <VStack space={1}>
                    <Text fontSize="sm" fontWeight="semibold" color={textColor}>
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
                              ? muted
                              : textColor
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
            </ScrollView>

            <HStack space={3} mt={6} justifyContent="flex-end">
              <BaseButton
                title={results ? "Close" : "Cancel"}
                variety="tertiary"
                btnWidth="auto"
                isDisabled={busy}
                onPress={handleClose}
              />
              {!results ? (
                <BaseButton
                  title={submitLabel}
                  variety="primary"
                  btnWidth="auto"
                  isDisabled={submitDisabled}
                  onPress={() => void onSubmit()}
                />
              ) : null}
            </HStack>
          </Box>
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  scroll: {
    maxHeight: 420,
  },
  textarea: {
    minHeight: 88,
    textAlignVertical: "top",
  },
});
