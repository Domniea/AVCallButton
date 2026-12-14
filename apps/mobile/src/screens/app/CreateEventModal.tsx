import React, { useEffect, useState } from "react";
import {
  Modal as RNModal,
  Pressable as RNPressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, VStack } from "../../../components/ui/layout";
import { useDispatch } from "react-redux";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import type { AppDispatch } from "@av/store";
import { createEventThunk, fetchWorkspacesThunk } from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseInput } from "../../../components/BaseInput";
import { DateTimeField } from "../../../components/DateTimeField";
import { useThemeColors } from "../../../hooks/useThemeColors";
import type { MainStackParamList } from "../../navigation/types";
import { navigateToEventHome } from "../../navigation/navigateToWorkspaceSelector";

type CreateEventModalProps = {
  isOpen: boolean;
  workspaceId: string;
  onClose: () => void;
};

type EventSelectorNav = NativeStackNavigationProp<
  MainStackParamList,
  "eventSelector"
>;

export default function CreateEventModal({
  isOpen,
  workspaceId,
  onClose,
}: CreateEventModalProps) {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<EventSelectorNav>();

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [venue, setVenue] = useState("");
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { surface, text: textColor } = useThemeColors();

  useEffect(() => {
    if (!isOpen) {
      setName("");
      setLocation("");
      setVenue("");
      setStartTime(null);
      setEndTime(null);
      setSubmitError(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const onSubmit = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setSubmitError("Event name must be at least 2 characters.");
      return;
    }
    if (startTime && endTime && endTime.getTime() < startTime.getTime()) {
      setSubmitError("End must be after start.");
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const result = await dispatch(
        createEventThunk({
          workspaceId,
          data: {
            name: trimmedName,
            location: location.trim() || undefined,
            venue: venue.trim() || undefined,
            startTime: startTime ? startTime.toISOString() : null,
            endTime: endTime ? endTime.toISOString() : null,
          },
        }),
      ).unwrap();

      void dispatch(fetchWorkspacesThunk());
      onClose();
      navigateToEventHome(navigation, workspaceId, result.event.id);
    } catch (err) {
      setSubmitError(
        typeof err === "string" ? err : "Could not create event. Try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RNModal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <RNPressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.centered}
          pointerEvents="box-none"
        >
          <View style={[styles.card, { backgroundColor: surface }]}>
            <Text fontSize="xl" fontWeight="bold" color={textColor} mb={3}>
              Create event
            </Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              nestedScrollEnabled
            >
              <VStack space={4}>
                <BaseInput
                  label="Event name"
                  placeholder="TechCon 2025"
                  value={name}
                  onChangeText={setName}
                />
                <DateTimeField
                  label="Starts"
                  value={startTime}
                  onChange={setStartTime}
                  helperText="Optional — used for Setup vs Live"
                />
                <DateTimeField
                  label="Ends"
                  value={endTime}
                  onChange={setEndTime}
                  minimumDate={startTime ?? undefined}
                  helperText="Optional — event ends after this time"
                />
                <BaseInput
                  label="Location"
                  placeholder="Optional"
                  value={location}
                  onChangeText={setLocation}
                />
                <BaseInput
                  label="Venue"
                  placeholder="Optional"
                  value={venue}
                  onChangeText={setVenue}
                />
                {submitError ? (
                  <Text color="error.500" fontSize="sm">
                    {submitError}
                  </Text>
                ) : null}
              </VStack>
            </ScrollView>
            <VStack space={2} mt={3}>
              <BaseButton
                title={isSubmitting ? "Creating…" : "Create event"}
                variety="primary"
                onPress={() => void onSubmit()}
                isDisabled={isSubmitting}
              />
              <BaseButton
                title="Cancel"
                variety="secondary"
                onPress={onClose}
              />
            </VStack>
          </View>
        </KeyboardAvoidingView>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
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
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 8,
  },
});
