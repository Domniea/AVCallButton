import React, { useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { useThemeColors } from "../hooks/useThemeColors";

type UserAvatarProps = {
  /** Full display name, short label, or email — used for initials. */
  name?: string | null;
  /** When set, shown instead of initials (local preview or remote URL). */
  imageUri?: string | null;
  size?: number;
};

function initialsFromName(name: string | null | undefined): string {
  if (!name?.trim()) return "?";
  const cleaned = name.trim().replace(/\./g, " ");
  const parts = cleaned.split(/[@\s._-]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return (parts[0]![0] ?? "?").toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

/** Initials bubble avatar; swaps to a photo when `imageUri` is available. */
export function UserAvatar({
  name,
  imageUri,
  size = 40,
}: UserAvatarProps) {
  const { primary } = useThemeColors();
  const initials = useMemo(() => initialsFromName(name), [name]);
  const fontSize = Math.max(11, Math.round(size * 0.36));

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: "rgba(37, 99, 235, 0.12)",
        },
      ]}
    >
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <Text style={[styles.initials, { fontSize, color: primary }]}>
          {initials}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  initials: {
    fontWeight: "700",
  },
});
