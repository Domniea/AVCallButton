import React, { useEffect, useMemo, useState } from "react";
import {
  Modal as RNModal,
  Pressable as RNPressable,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Text, VStack, useColorModeValue } from "../../../components/ui/layout";
import { useSelector } from "react-redux";
import { fetchAuthSession } from "aws-amplify/auth";

import type {
  RootState,
  RosterAssignment,
  RoomCoverage,
  ZoneCoverage,
} from "@av/store";
import {
  assignRoomCoverage,
  assignZoneCoverage,
  personLabel,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";

export type CoverageTarget = {
  kind: "room" | "zone";
  id: string;
  name: string;
};

type AssignCoverageModalProps = {
  isOpen: boolean;
  eventId: string;
  target: CoverageTarget | null;
  onClose: () => void;
  onAssigned?: (
    target: CoverageTarget,
    coverage: RoomCoverage | ZoneCoverage,
  ) => void;
};

const SEARCH_THRESHOLD = 8;

function rosterSearchBlob(assignment: RosterAssignment): string {
  return [
    assignment.displayName,
    assignment.email,
    assignment.roleName,
    String(assignment.eventRank),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function apiErrorMessage(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "response" in err &&
    err.response &&
    typeof err.response === "object" &&
    "data" in err.response &&
    err.response.data &&
    typeof err.response.data === "object" &&
    "error" in err.response.data &&
    typeof err.response.data.error === "string"
  ) {
    return err.response.data.error;
  }
  return "Could not assign coverage. Try again.";
}

export default function AssignCoverageModal({
  isOpen,
  eventId,
  target,
  onClose,
  onAssigned,
}: AssignCoverageModalProps) {
  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const rosterReady = useSelector(
    (state: RootState) =>
      state.roster.eventId === eventId &&
      state.roster.fetchStatus === "succeeded",
  );

  const textColor = useColorModeValue("#101828", "#F8F9FB");
  const muted = useColorModeValue("#667085", "#98A2B3");
  const surface = useColorModeValue("#FFFFFF", "#1D2939");
  const listBorder = useColorModeValue("#E4E7EC", "#344054");
  const selectedBg = useColorModeValue("#EFF6FF", "rgba(255,255,255,0.08)");
  const errorColor = "#F04438";

  const [membershipId, setMembershipId] = useState("");
  const [query, setQuery] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showSearch = assignments.length >= SEARCH_THRESHOLD;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return assignments;
    return assignments.filter((a) => rosterSearchBlob(a).includes(q));
  }, [assignments, query]);

  const resetForm = () => {
    setMembershipId("");
    setQuery("");
    setSubmitError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) resetForm();
  }, [isOpen]);

  const handleSubmit = async () => {
    if (!target) return;
    setSubmitError(null);

    if (!membershipId) {
      setSubmitError("Select someone from the event roster.");
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) {
        setSubmitError("Not signed in.");
        return;
      }

      const payload = { membershipId };
      if (target.kind === "room") {
        const { coverage } = await assignRoomCoverage(
          token,
          eventId,
          target.id,
          payload,
        );
        onAssigned?.(target, coverage);
      } else {
        const { coverage } = await assignZoneCoverage(
          token,
          eventId,
          target.id,
          payload,
        );
        onAssigned?.(target, coverage);
      }

      handleClose();
    } catch (err: unknown) {
      setSubmitError(apiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const targetLabel =
    target?.kind === "room"
      ? `room “${target.name}”`
      : target?.kind === "zone"
        ? `zone “${target.name}”`
        : "";

  return (
    <RNModal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      {/* Match CreateEventModal: backdrop sibling + KAV box-none + plain View card */}
      <View style={styles.overlay}>
        <RNPressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.centered}
          pointerEvents="box-none"
        >
          <View style={[styles.card, { backgroundColor: surface }]}>
            <View style={styles.header}>
              <Text style={[styles.title, { color: textColor }]}>
                Assign to coverage
              </Text>
              <TouchableOpacity
                onPress={handleClose}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Text style={[styles.close, { color: muted }]}>×</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              nestedScrollEnabled
            >
              <VStack space={3}>
                <Text style={[styles.hint, { color: muted }]}>
                  {target
                    ? `Add rostered staff to ${targetLabel}.`
                    : "Select a room or zone first."}
                </Text>

                {!rosterReady ? (
                  <Text style={[styles.hint, { color: muted }]}>
                    Loading event roster…
                  </Text>
                ) : assignments.length === 0 ? (
                  <Text style={[styles.hint, { color: muted }]}>
                    No one on the event roster yet. Assign staff to the event
                    first.
                  </Text>
                ) : (
                  <VStack space={2}>
                    {showSearch ? (
                      <BaseInput
                        label="Search"
                        value={query}
                        onChangeText={setQuery}
                        placeholder="Name or email"
                        autoCapitalize="none"
                        autoCorrect={false}
                        clearButtonMode="while-editing"
                      />
                    ) : null}

                    <View
                      style={[styles.list, { borderColor: listBorder }]}
                    >
                      {filtered.length === 0 ? (
                        <Text
                          style={[
                            styles.hint,
                            { color: muted, padding: 12 },
                          ]}
                        >
                          No matches.
                        </Text>
                      ) : (
                        filtered.map((assignment, index) => {
                          const selected =
                            membershipId === assignment.membershipId;
                          const subtitle = [
                            assignment.roleName,
                            `Rank ${assignment.eventRank}`,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <TouchableOpacity
                              key={assignment.membershipId || assignment.id}
                              activeOpacity={0.7}
                              onPress={() => {
                                if (!assignment.membershipId) {
                                  setSubmitError(
                                    "This roster row is missing a membership id.",
                                  );
                                  return;
                                }
                                setSubmitError(null);
                                setMembershipId(assignment.membershipId);
                              }}
                              style={[
                                styles.row,
                                selected && { backgroundColor: selectedBg },
                                index < filtered.length - 1 && {
                                  borderBottomWidth: StyleSheet.hairlineWidth,
                                  borderBottomColor: listBorder,
                                },
                              ]}
                            >
                              <View style={styles.rowText}>
                                <Text
                                  style={[styles.name, { color: textColor }]}
                                  numberOfLines={1}
                                >
                                  {personLabel({
                                    displayName: assignment.displayName,
                                    email: assignment.email,
                                    fallback: "No email",
                                  })}
                                </Text>
                                <Text
                                  style={[styles.meta, { color: muted }]}
                                  numberOfLines={1}
                                >
                                  {subtitle}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.radio,
                                  {
                                    borderColor: selected
                                      ? "#3B82F6"
                                      : "#98A2B3",
                                    backgroundColor: selected
                                      ? "#3B82F6"
                                      : "transparent",
                                  },
                                ]}
                              />
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>

                    {showSearch ? (
                      <Text style={[styles.meta, { color: muted }]}>
                        Showing {filtered.length} of {assignments.length}
                      </Text>
                    ) : null}
                  </VStack>
                )}

                {submitError ? (
                  <Text style={[styles.hint, { color: errorColor }]}>
                    {submitError}
                  </Text>
                ) : null}
              </VStack>
            </ScrollView>

            <View style={styles.footer}>
              <BaseButton
                title="Cancel"
                variety="tertiary"
                btnWidth="auto"
                onPress={handleClose}
              />
              <BaseButton
                title={isSubmitting ? "Assigning…" : "Assign"}
                variety="primary"
                btnWidth="auto"
                isDisabled={isSubmitting}
                onPress={() => void handleSubmit()}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 24,
  },
  centered: {
    width: "100%",
    maxHeight: "88%",
  },
  card: {
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    maxHeight: "100%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  close: {
    fontSize: 22,
    lineHeight: 24,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 8,
  },
  hint: {
    fontSize: 14,
  },
  list: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 14,
    fontWeight: "600",
  },
  meta: {
    fontSize: 12,
    marginTop: 2,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 12,
    marginTop: 16,
  },
});
