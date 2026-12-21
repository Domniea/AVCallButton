import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text, VStack } from "../../components/ui/layout";
import { BaseButton } from "../../components/BaseButton";
import { BaseCard } from "../../components/BaseCard";
import { useThemeColors } from "../../hooks/useThemeColors";
import { severityAccent } from "./alertBoardUi";

export type SetupCheck = {
  id: string;
  title: string;
  subtitle: string;
  done: boolean;
  onPress?: () => void;
};

function ChecklistRow({
  check,
  showDivider,
}: {
  check: SetupCheck;
  showDivider: boolean;
}) {
  const { text, muted, border } = useThemeColors();
  const accent = check.done
    ? severityAccent("clear")
    : severityAccent("pending");

  return (
    <Pressable
      onPress={check.onPress}
      disabled={!check.onPress}
      style={({ pressed }) => [
        styles.row,
        showDivider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border },
        pressed && check.onPress ? { opacity: 0.72 } : null,
      ]}
      accessibilityRole={check.onPress ? "button" : undefined}
    >
      <View style={[styles.accent, { backgroundColor: accent }]} />
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: text }]} numberOfLines={1}>
          {check.title}
        </Text>
        <Text style={[styles.rowSubtitle, { color: muted }]} numberOfLines={2}>
          {check.subtitle}
        </Text>
      </View>
      <Text
        style={[
          styles.status,
          { color: check.done ? accent : muted },
        ]}
      >
        {check.done ? "Done" : "Todo"}
      </Text>
      {check.onPress ? (
        <Ionicons name="chevron-forward" size={16} color={muted} />
      ) : null}
    </Pressable>
  );
}

/** Pre-event checklist for lead Overview — one dense list, not nested cards. */
export function LeadSetupChecklist({
  checks,
  onManageZones,
  onManageStaff,
}: {
  checks: SetupCheck[];
  onManageZones: () => void;
  onManageStaff: () => void;
}) {
  const { muted, border, surface } = useThemeColors();
  const remaining = checks.filter((c) => !c.done).length;

  return (
    <BaseCard title="Setup checklist" titleAlign="start" variant="outline">
      <VStack space={3}>
        <Text fontSize="sm" color={muted}>
          {remaining === 0
            ? "Ready to go. The event will go Live from its schedule (or from Event settings if you need to start early)."
            : `${remaining} item${remaining === 1 ? "" : "s"} left before go-live.`}
        </Text>

        <View
          style={[
            styles.list,
            { borderColor: border, backgroundColor: surface },
          ]}
        >
          {checks.map((check, index) => (
            <ChecklistRow
              key={check.id}
              check={check}
              showDivider={index < checks.length - 1}
            />
          ))}
        </View>

        <VStack space={3}>
          <BaseButton title="Manage zones & rooms" onPress={onManageZones} />
          <BaseButton
            title="Manage Event team"
            variety="secondary"
            onPress={onManageStaff}
          />
        </VStack>
      </VStack>
    </BaseCard>
  );
}

const styles = StyleSheet.create({
  list: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 14,
  },
  accent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  status: {
    fontSize: 12,
    fontWeight: "600",
  },
});
