import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useThemeColors } from "../hooks/useThemeColors";

type IconMoreButtonProps = {
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/** Compact ⋯ control for opening a bottom-sheet action menu. */
export function IconMoreButton({
  onPress,
  disabled,
  accessibilityLabel = "More actions",
}: IconMoreButtonProps) {
  const { text, muted } = useThemeColors();

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.hit,
        {
          opacity: disabled ? 0.4 : pressed ? 0.55 : 1,
        },
      ]}
    >
      <Ionicons
        name="ellipsis-horizontal"
        size={20}
        color={disabled ? muted : text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
});
