"use client";

import { Box, Text, VStack } from "@chakra-ui/react";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";

export type SetupCheck = {
  id: string;
  title: string;
  subtitle: string;
  done: boolean;
  onClick?: () => void;
};

function ChecklistRow({
  check,
  showDivider,
}: {
  check: SetupCheck;
  showDivider: boolean;
}) {
  return (
    <Box
      as="button"
      w="100%"
      display="flex"
      alignItems="center"
      gap={3}
      py={3}
      pl={4}
      pr={3}
      textAlign="left"
      cursor={check.onClick ? "pointer" : "default"}
      borderBottomWidth={showDivider ? "1px" : 0}
      borderColor="cardBorder"
      bg="transparent"
      position="relative"
      onClick={check.onClick}
      _hover={
        check.onClick
          ? {
              bg: "color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 6%, transparent)",
            }
          : undefined
      }
    >
      <Box
        position="absolute"
        left={0}
        top={0}
        bottom={0}
        w="3px"
        bg={check.done ? "green.500" : "orange.400"}
      />
      <VStack align="start" gap={0.5} flex={1} minW={0}>
        <Text fontSize="sm" fontWeight="600" color="text" truncate w="100%">
          {check.title}
        </Text>
        <Text fontSize="xs" color="gray.500" lineClamp={2} w="100%">
          {check.subtitle}
        </Text>
      </VStack>
      <Text
        fontSize="xs"
        fontWeight="600"
        color={check.done ? "green.600" : "gray.500"}
        flexShrink={0}
      >
        {check.done ? "Done" : "Todo"}
      </Text>
    </Box>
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
  const remaining = checks.filter((c) => !c.done).length;

  return (
    <BaseCard title="Setup checklist" titleAlign="start" variant="outline">
      <VStack align="stretch" gap={3}>
        <Text fontSize="sm" color="gray.500">
          {remaining === 0
            ? "Ready to go. The event will go Live from its schedule (or from Event settings if you need to start early)."
            : `${remaining} item${remaining === 1 ? "" : "s"} left before go-live.`}
        </Text>

        <Box
          borderWidth="1px"
          borderColor="cardBorder"
          borderRadius="md"
          overflow="hidden"
        >
          {checks.map((check, index) => (
            <ChecklistRow
              key={check.id}
              check={check}
              showDivider={index < checks.length - 1}
            />
          ))}
        </Box>

        <VStack align="stretch" gap={3}>
          <BaseButton
            title="Manage zones & rooms"
            variety="primary"
            onClick={onManageZones}
          />
          <BaseButton
            title="Manage Event team"
            variety="secondary"
            onClick={onManageStaff}
          />
        </VStack>
      </VStack>
    </BaseCard>
  );
}
