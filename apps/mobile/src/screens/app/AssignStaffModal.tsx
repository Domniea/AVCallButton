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
import type { AppDispatch, AssignStaffData, RootState } from "@av/store";
import { assignStaffThunk, fetchRosterThunk } from "@av/store";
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
};

export default function AssignStaffModal({
  isOpen,
  workspaceId,
  eventId,
  onClose,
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

  const eventRank = watch("eventRank");
  const workspaceRoleRank = watch("workspaceRoleRank") ?? roleRank.crew;

  const handleClose = () => {
    setSubmitError(null);
    reset({
      email: "",
      eventRank: roleRank.crew,
      workspaceRoleRank: roleRank.crew,
    });
    onClose();
  };

  const onSubmit = async (data: z.infer<typeof assignStaffSchema>) => {
    setSubmitError(null);
    const payload: AssignStaffData = {
      email: data.email,
      eventRank: data.eventRank,
      workspaceRoleRank: data.workspaceRoleRank ?? data.eventRank,
    };

    try {
      await dispatch(assignStaffThunk({ eventId, data: payload })).unwrap();
      await dispatch(fetchRosterThunk(eventId)).unwrap();
      handleClose();
    } catch (err) {
      setSubmitError(
        typeof err === "string" ? err : "Could not assign staff. Try again.",
      );
    }
  };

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
              <RankOptionPicker
                label="Workspace role"
                value={Number(workspaceRoleRank) || roleRank.crew}
                hint="Org membership for this person (not Owner — only you keep that)."
                options={assignableRanks}
                onChange={(rank) => {
                  setValue("workspaceRoleRank", rank, { shouldValidate: true });
                  // Keep event rank from exceeding workspace tier.
                  const currentEvent = Number(eventRank) || roleRank.crew;
                  if (currentEvent > rank) {
                    setValue("eventRank", rank, { shouldValidate: true });
                  }
                }}
              />
              <RankOptionPicker
                label="Event rank"
                value={Number(eventRank) || roleRank.crew}
                hint="Powers on this event only. Cannot exceed workspace role."
                options={assignableRanks.filter(
                  (o) => o.rank <= (Number(workspaceRoleRank) || roleRank.crew),
                )}
                onChange={(rank) =>
                  setValue("eventRank", rank, { shouldValidate: true })
                }
              />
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
