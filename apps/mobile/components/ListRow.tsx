import React, { type ReactNode } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "../hooks/useThemeColors";
import { useTokenColor } from "./ui/gluestack";
import { nativeTheme } from "@av/ui";

interface ListRowProps {
  title: string;
  subtitle?: string;
  meta?: string;
  accentColor?: string;
  /** Denser padding/type for board-style lists. */
  compact?: boolean;
  /**
   * `solid` = filled control (stands off sheet/surface backgrounds).
   * `outline` = default bordered card row.
   */
  variant?: "outline" | "solid";
  /** Soften the row while an action is in flight (share/delete/etc.). */
  dimmed?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  leftElement?: ReactNode;
  rightElement?: ReactNode;
  children?: ReactNode;
}

export function ListRow({
  title,
  subtitle,
  meta,
  accentColor,
  compact = false,
  variant = "outline",
  dimmed = false,
  onPress,
  onLongPress,
  leftElement,
  rightElement,
  children,
}: ListRowProps) {
  const { surface, text, muted, border, primary } = useThemeColors();
  const elevated = useTokenColor("surfaceElevated", "surfaceElevatedDark");
  const isSolid = variant === "solid";
  const lift = isSolid ? nativeTheme.shadows.card : nativeTheme.shadows.subtle;
  const showChevron = Boolean(onPress || onLongPress || isSolid);

  const content = (
    <View
      style={[
        styles.row,
        isSolid ? styles.rowSolid : null,
        lift,
        {
          backgroundColor: isSolid ? elevated : surface,
          borderColor: isSolid ? primary : border,
          borderWidth: isSolid ? 1.5 : 1,
          opacity: dimmed ? 0.45 : 1,
        },
      ]}
    >
      {accentColor ? (
        <View style={[styles.accent, { backgroundColor: accentColor }]} />
      ) : null}

      <View
        style={[
          compact ? styles.innerCompact : styles.inner,
          { paddingLeft: accentColor ? (compact ? 14 : 20) : compact ? 12 : 16 },
        ]}
      >
        {leftElement ? <View style={styles.left}>{leftElement}</View> : null}
        <View style={styles.body}>
          <Text
            style={[compact ? styles.titleCompact : styles.title, { color: text }]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[
                compact ? styles.subtitleCompact : styles.subtitle,
                { color: muted },
              ]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
          {meta ? (
            <Text
              style={[compact ? styles.metaCompact : styles.meta, { color: muted }]}
            >
              {meta}
            </Text>
          ) : null}
          {children}
        </View>

        {rightElement ??
          (showChevron ? (
            <Ionicons
              name="chevron-forward"
              size={16}
              color={isSolid ? primary : muted}
            />
          ) : null)}
      </View>
    </View>
  );

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={350}
        style={({ pressed }) => [
          { opacity: pressed ? (dimmed ? 0.35 : 0.72) : 1 },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  row: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  rowSolid: {
    borderRadius: 14,
  },
  accent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  inner: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingRight: 16,
    gap: 12,
  },
  innerCompact: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingRight: 12,
    gap: 8,
  },
  left: {
    justifyContent: "center",
    alignItems: "center",
  },
  body: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  titleCompact: {
    fontSize: 15,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  subtitleCompact: {
    fontSize: 12,
    marginTop: 1,
    lineHeight: 16,
  },
  meta: {
    fontSize: 12,
    marginTop: 4,
  },
  metaCompact: {
    fontSize: 11,
    marginTop: 1,
    lineHeight: 14,
  },
});
