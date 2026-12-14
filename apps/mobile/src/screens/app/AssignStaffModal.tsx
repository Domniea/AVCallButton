import React from "react";
import {
  Modal as RNModal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { Box, VStack, Text, HStack, useColorModeValue } from "../../../components/ui/layout";
import { useDispatch, useSelector } from "react-redux";
import type { z } from "zod";

import { useAppForm } from "@av/forms/src/useAppForm";
import { RHFInput } from "@av/forms/src/controllers/RHFInput";
import { assignStaffSchema } from "@av/forms/src/schemas/roster/assignStaffSchema";
import type { AppDispatch, RootState } from "@av/store";
import {
  assignStaffThunk,
  buildAssignStaffPayload,
  fetchRosterThunk,
  fetchWorkspaceRolesThunk,
  useMemberEmailLookup,
} from "@av/store";
import { roleRank } from "@av/store/src/permissions";

import { BaseInput } from "../../../components/BaseInput";
import { BaseButton } from "../../../components/BaseButton";
import { RankOptionPicker } from "../../../components/RankOptionPicker";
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
    return "New to this workspace — pick an invite level. That sets both workspace role and event rank.";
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
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const workspaceRoles = useSelector(
    (state: RootState) => state.workspace.rolesByWorkspaceId[workspaceId],
  );
  const assignableRanks = React.useMemo(
    () =>
      rankOptionsFromRoles(
        [roleRank.guest, roleRank.crew, roleRank.lead, roleRank.manager],
        workspaceRoles,
      ),
    [workspaceRoles],
  );

  const form = useAppForm(assignStaffSchema, {
    email: "",
    eventRank: roleRank.crew,
    workspaceRoleRank: roleRank.crew,
  });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isSubmitting },
  } = form;

  const email = watch("email");
  const eventRank = watch("eventRank");
  const workspaceRoleRank = watch("workspaceRoleRank") ?? roleRank.crew;
  const { lookup, resetLookup } = useMemberEmailLookup(
    workspaceId,
    email ?? "",
    isOpen,
  );

  const isExternalInvite = lookup.status === "not_found";
  const isExisting = lookup.status === "found";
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

  // Existing member: keep event rank under their workspace ceiling.
  React.useEffect(() => {
    if (!isExisting) return;
    const current = Number(eventRank) || roleRank.crew;
    if (current > maxEventRank) {
      setValue("eventRank", maxEventRank, { shouldValidate: true });
    }
  }, [eventRank, isExisting, maxEventRank, setValue]);

  // External: event rank always matches workspace invite level.
  React.useEffect(() => {
    if (!isExternalInvite) return;
    const rank = Number(workspaceRoleRank) || roleRank.crew;
    setValue("eventRank", rank, { shouldValidate: true });
  }, [isExternalInvite, setValue, workspaceRoleRank]);

  const handleClose = () => {
    setSubmitError(null);
    resetLookup();
    reset({
      email: "",
      eventRank: roleRank.crew,
      workspaceRoleRank: roleRank.crew,
    });
    onClose();
  };

  const onSubmit = async (data: z.infer<typeof assignStaffSchema>) => {
    setSubmitError(null);
    const { payload, error } = buildAssignStaffPayload(
      {
        email: data.email,
        eventRank: data.eventRank,
        workspaceRoleRank: data.workspaceRoleRank,
      },
      lookup,
    );
    if (!payload) {
      setSubmitError(error);
      return;
    }

    try {
      const result = await dispatch(
        assignStaffThunk({ eventId, data: payload }),
      ).unwrap();
      await dispatch(fetchRosterThunk(eventId)).unwrap();
      onAssigned?.(result.message);
      handleClose();
    } catch (err) {
      setSubmitError(
        typeof err === "string" ? err : "Could not assign staff. Try again.",
      );
    }
  };

  const statusMessage = lookupStatusMessage(lookup);
  const lookupBlocking =
    lookup.status === "idle" ||
    lookup.status === "loading" ||
    lookup.status === "error";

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
            maxW="400"
            w="100%"
            alignSelf="center"
            shadow="card"
          >
            <HStack justifyContent="space-between" alignItems="center" mb={4}>
              <Text fontSize="lg" fontWeight="semibold" color={textColor}>
                Assign staff
              </Text>
              <Pressable onPress={handleClose} hitSlop={12}>
                <Text fontSize="xl" color={muted}>
                  ×
                </Text>
              </Pressable>
            </HStack>

            <VStack space={4}>
              <RHFInput
                control={control}
                name="email"
                label="Email"
                Component={BaseInput}
                componentProps={{
                  placeholder: "technician@example.com",
                  autoCapitalize: "none",
                  keyboardType: "email-address",
                }}
              />

              {statusMessage ? (
                <Text
                  fontSize="sm"
                  color={lookup.status === "error" ? "red.500" : muted}
                >
                  {statusMessage}
                </Text>
              ) : null}

              {isExternalInvite ? (
                <RankOptionPicker
                  label="Invite level"
                  value={Number(workspaceRoleRank) || roleRank.crew}
                  hint="Sets workspace role and event rank to the same level."
                  options={assignableRanks}
                  onChange={(rank) => {
                    setValue("workspaceRoleRank", rank, { shouldValidate: true });
                    setValue("eventRank", rank, { shouldValidate: true });
                  }}
                />
              ) : null}

              {isExisting ? (
                <RankOptionPicker
                  label="Event rank"
                  value={Number(eventRank) || roleRank.crew}
                  hint="Powers on this event only. Cannot exceed their workspace role."
                  options={eventRankOptions}
                  onChange={(rank) =>
                    setValue("eventRank", rank, { shouldValidate: true })
                  }
                />
              ) : null}

              {submitError ? (
                <Text fontSize="sm" color="red.500">
                  {submitError}
                </Text>
              ) : null}
            </VStack>

            <HStack space={3} mt={6} justifyContent="flex-end">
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
                isDisabled={isSubmitting || lookupBlocking}
                onPress={handleSubmit(onSubmit)}
              />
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
});
