import React, { useState } from "react";
import * as Clipboard from "expo-clipboard";
import { Box, VStack, Text, HStack, useColorModeValue } from "../../components/ui/layout";

import type { RosterAssignment } from "@av/store";
import { BaseBottomSheet } from "../../components/BaseBottomSheet";
import { BasePill } from "../../components/BasePill";
import { IconMoreButton } from "../../components/IconMoreButton";
import { InlineAction } from "../../components/InlineAction";
import { coverageLabel, type CoverageEntry } from "./eventHelpers";

export function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  const muted = useColorModeValue("muted", "mutedDark");
  const textColor = useColorModeValue("text", "textDark");

  return (
    <Box>
      <Text fontSize="xs" color={muted} mb={0.5}>
        {label}
      </Text>
      <Text fontSize="sm" color={textColor}>
        {value?.trim() ? value : "—"}
      </Text>
    </Box>
  );
}

export function StaffRow({
  label,
  email,
  subtitle,
  badge,
  onChangeRole,
  onResendInvite,
  onRemoveInvite,
}: {
  label: string;
  email?: string | null;
  subtitle?: string;
  badge: string;
  onChangeRole?: () => void;
  onResendInvite?: () => void;
  onRemoveInvite?: () => void;
}) {
  const rowBorder = useColorModeValue("cardBorder", "cardBorderDark");
  const surface = useColorModeValue("surface", "surfaceDark");
  const textColor = useColorModeValue("text", "textDark");
  const muted = useColorModeValue("muted", "mutedDark");
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = label
    .split(/[@\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <>
      <HStack
        justifyContent="space-between"
        alignItems="center"
        space={3}
        py={2.5}
        px={3}
        borderWidth={1}
        borderColor={rowBorder}
        borderRadius="lg"
        bg={surface}
        shadow="subtle"
      >
        <HStack flex={1} space={3} alignItems="center">
          <Box
            w={9}
            h={9}
            borderRadius="full"
            bg="primary.100"
            alignItems="center"
            justifyContent="center"
          >
            <Text fontSize="xs" fontWeight="bold" color="primary.700">
              {initials || "?"}
            </Text>
          </Box>
          <Box flex={1}>
            <Text
              fontSize="sm"
              fontWeight="semibold"
              color={textColor}
              numberOfLines={1}
            >
              {label}
            </Text>
            {subtitle ? (
              <Text fontSize="xs" color={muted}>
                {subtitle}
              </Text>
            ) : null}
          </Box>
        </HStack>
        <HStack space={1} alignItems="center">
          <BasePill label={badge} variant="outline" />
          {onChangeRole || onResendInvite || onRemoveInvite || email ? (
            <IconMoreButton
              accessibilityLabel={`Actions for ${label}`}
              onPress={() => setMenuOpen(true)}
            />
          ) : null}
        </HStack>
      </HStack>

      <BaseBottomSheet
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={label}
        subtitle={subtitle}
        items={[
          ...(onChangeRole
            ? [
                {
                  key: "change-role",
                  label: "Change role",
                  onPress: onChangeRole,
                },
              ]
            : []),
          ...(onResendInvite
            ? [
                {
                  key: "resend",
                  label: "Resend invite",
                  onPress: onResendInvite,
                },
              ]
            : []),
          ...(onRemoveInvite
            ? [
                {
                  key: "remove",
                  label: "Remove invite",
                  onPress: onRemoveInvite,
                },
              ]
            : []),
          ...(email
            ? [
                {
                  key: "copy",
                  label: "Copy email",
                  onPress: () => {
                    void Clipboard.setStringAsync(email);
                  },
                },
              ]
            : []),
        ]}
      />
    </>
  );
}

export function CoverageList({
  rows,
  roster,
  onRemove,
  removingMembershipId,
  label,
  onAdd,
  addLabel = "Add staff",
}: {
  rows: CoverageEntry[];
  roster: RosterAssignment[];
  onRemove?: (membershipId: string) => void;
  removingMembershipId?: string | null;
  label?: string;
  onAdd?: () => void;
  addLabel?: string;
}) {
  const muted = useColorModeValue("muted", "mutedDark");
  const textColor = useColorModeValue("text", "textDark");
  const rowBorder = useColorModeValue("cardBorder", "cardBorderDark");
  const surface = useColorModeValue("surface", "surfaceDark");
  const [menuRow, setMenuRow] = useState<CoverageEntry | null>(null);

  const menuLabel = menuRow ? coverageLabel(menuRow, roster) : "Coverage";
  const isRemoving =
    menuRow != null && removingMembershipId === menuRow.membershipId;

  return (
    <Box>
      {label || onAdd ? (
        <HStack
          justifyContent="space-between"
          alignItems="center"
          mb={2}
          minH={6}
        >
          {label ? (
            <Text fontSize="sm" fontWeight="semibold" color={textColor}>
              {label}
            </Text>
          ) : (
            <Box flex={1} />
          )}
          {onAdd ? <InlineAction title={addLabel} onPress={onAdd} /> : null}
        </HStack>
      ) : null}
      {rows.length === 0 ? (
        <Text fontSize="sm" color={muted}>
          No coverage assigned yet.
        </Text>
      ) : (
        <VStack space={2}>
          {rows.map((row) => {
            const removing = removingMembershipId === row.membershipId;
            return (
              <HStack
                key={row.id}
                justifyContent="space-between"
                alignItems="center"
                space={2}
                py={2}
                px={3}
                borderWidth={1}
                borderColor={rowBorder}
                borderRadius="lg"
                bg={surface}
              >
                <Text
                  fontSize="sm"
                  color={textColor}
                  flex={1}
                  numberOfLines={2}
                >
                  {coverageLabel(row, roster)}
                </Text>
                {onRemove ? (
                  <IconMoreButton
                    disabled={removing}
                    accessibilityLabel="Coverage actions"
                    onPress={() => setMenuRow(row)}
                  />
                ) : null}
              </HStack>
            );
          })}
        </VStack>
      )}

      <BaseBottomSheet
        isOpen={menuRow != null}
        onClose={() => setMenuRow(null)}
        title={menuLabel}
        items={
          onRemove && menuRow
            ? [
                {
                  key: "remove",
                  label: isRemoving ? "Removing…" : "Remove from coverage",
                  destructive: true,
                  isDisabled: isRemoving,
                  onPress: () => onRemove(menuRow.membershipId),
                },
              ]
            : []
        }
      />
    </Box>
  );
}
