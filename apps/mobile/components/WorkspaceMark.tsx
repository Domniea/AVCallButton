import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type WorkspaceMarkProps = {
  name: string;
  type?: string;
  size?: number;
};

/** Slack-style workspace tile — initials for orgs, home glyph for personal. */
export function WorkspaceMark({
  name,
  type,
  size = 28,
}: WorkspaceMarkProps) {
  const isPersonal = type === "personal";
  const initials = useMemo(() => {
    const cleaned = name.trim();
    if (!cleaned) return "?";
    const parts = cleaned.split(/[\s–—_-]+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return (parts[0]![0] ?? "?").toUpperCase();
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }, [name]);

  const radius = Math.max(6, Math.round(size * 0.22));
  const fontSize = Math.max(10, Math.round(size * 0.38));

  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: isPersonal ? "#475569" : "#2563EB",
        },
      ]}
    >
      {isPersonal ? (
        <Ionicons
          name="home"
          size={Math.round(size * 0.5)}
          color="#E2E8F0"
        />
      ) : (
        <Text style={[styles.initials, { fontSize }]}>{initials}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  initials: {
    color: "#F8FAFC",
    fontWeight: "700",
  },
});
