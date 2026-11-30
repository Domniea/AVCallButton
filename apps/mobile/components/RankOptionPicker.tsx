import React from "react";

import { ASSIGN_WORKSPACE_ROLE_OPTIONS } from "@av/store/src/members/assignStaffRoles";

import { BaseButton } from "./BaseButton";
import { HStack, Text, VStack } from "./ui/layout";
import { useThemeColors } from "../hooks/useThemeColors";

export type RankOption = {
  label: string;
  rank: number;
};

const DEFAULT_OPTIONS: RankOption[] = ASSIGN_WORKSPACE_ROLE_OPTIONS.map(
  (o) => ({ label: o.label, rank: o.rank }),
);

type RankOptionPickerProps = {
  label: string;
  value: number;
  onChange: (rank: number) => void;
  /** Defaults to Guest / Crew / Lead / Manager (no Owner). */
  options?: RankOption[];
  hint?: string;
};

/** Compact role chips — replaces free-text rank inputs. */
export function RankOptionPicker({
  label,
  value,
  onChange,
  options = DEFAULT_OPTIONS,
  hint,
}: RankOptionPickerProps) {
  const { text, muted } = useThemeColors();

  return (
    <VStack space={2} alignItems="stretch">
      <Text fontSize="sm" fontWeight="semibold" color={text}>
        {label}
      </Text>
      {hint ? (
        <Text fontSize="xs" color={muted}>
          {hint}
        </Text>
      ) : null}
      <HStack space={2} flexWrap="wrap">
        {options.map((opt) => (
          <BaseButton
            key={opt.rank}
            title={opt.label}
            variety={value === opt.rank ? "primary" : "secondary"}
            btnWidth="auto"
            size="sm"
            onPress={() => onChange(opt.rank)}
          />
        ))}
      </HStack>
    </VStack>
  );
}
