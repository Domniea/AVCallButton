import React, { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useThemeColors } from "../hooks/useThemeColors";
import { BaseButton } from "./BaseButton";

type DateTimeFieldProps = {
  label: string;
  value: Date | null;
  onChange: (next: Date | null) => void;
  /** Lower bound for the picker when set. */
  minimumDate?: Date;
  helperText?: string;
};

type PickerComponent = React.ComponentType<{
  value: Date;
  mode?: "date" | "time" | "datetime" | "countdown";
  display?: "default" | "spinner" | "calendar" | "clock" | "compact" | "inline";
  minimumDate?: Date;
  onChange?: (event: { type: string }, date?: Date) => void;
  style?: object;
}>;

function loadPicker(): PickerComponent | null {
  try {
    // Native module — requires a rebuild after first install.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-community/datetimepicker");
    return (mod.default ?? mod) as PickerComponent;
  } catch {
    return null;
  }
}

const DateTimePicker = loadPicker();

function formatDateTime(value: Date): string {
  return value.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Optional date+time field using the system picker (iOS sheet / Android dialog). */
export function DateTimeField({
  label,
  value,
  onChange,
  minimumDate,
  helperText,
}: DateTimeFieldProps) {
  const { text, muted, border, surface } = useThemeColors();
  const [open, setOpen] = useState(false);
  const draft = useMemo(() => value ?? new Date(), [value]);

  const close = () => setOpen(false);

  const openPicker = () => {
    if (!DateTimePicker) {
      Alert.alert(
        "Date picker unavailable",
        "Rebuild the app once to enable start/end pickers (native module).",
      );
      return;
    }
    setOpen(true);
  };

  const onPickerChange = (event: { type: string }, selected?: Date) => {
    if (Platform.OS === "android") {
      setOpen(false);
      if (event.type === "dismissed") return;
    }
    if (selected) onChange(selected);
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: text }]}>{label}</Text>
      {helperText ? (
        <Text style={[styles.helper, { color: muted }]}>{helperText}</Text>
      ) : null}
      <Pressable
        onPress={openPicker}
        style={({ pressed }) => [
          styles.field,
          {
            borderColor: border,
            backgroundColor: surface,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text style={{ color: value ? text : muted, fontSize: 15 }}>
          {value ? formatDateTime(value) : "Tap to set"}
        </Text>
      </Pressable>
      {value ? (
        <Pressable onPress={() => onChange(null)} hitSlop={8}>
          <Text style={[styles.clear, { color: muted }]}>Clear</Text>
        </Pressable>
      ) : null}

      {DateTimePicker && Platform.OS === "android" && open ? (
        <DateTimePicker
          value={draft}
          mode="datetime"
          display="default"
          minimumDate={minimumDate}
          onChange={onPickerChange}
        />
      ) : null}

      {DateTimePicker && Platform.OS === "ios" ? (
        <Modal
          visible={open}
          transparent
          animationType="slide"
          onRequestClose={close}
        >
          <Pressable style={styles.iosScrim} onPress={close} />
          <View style={[styles.iosSheet, { backgroundColor: surface }]}>
            <View style={styles.iosHeader}>
              <Text style={[styles.iosTitle, { color: text }]}>{label}</Text>
              <BaseButton
                title="Done"
                variety="primary"
                size="sm"
                btnWidth="auto"
                onPress={close}
              />
            </View>
            <DateTimePicker
              value={draft}
              mode="datetime"
              display="spinner"
              minimumDate={minimumDate}
              onChange={onPickerChange}
              style={styles.iosPicker}
            />
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  helper: {
    fontSize: 12,
  },
  field: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  clear: {
    fontSize: 13,
    fontWeight: "500",
    alignSelf: "flex-start",
  },
  iosScrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  iosSheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
    paddingTop: 12,
  },
  iosHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 4,
  },
  iosTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  iosPicker: {
    alignSelf: "stretch",
  },
});
