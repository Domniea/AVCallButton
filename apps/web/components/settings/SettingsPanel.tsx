"use client";

import type { ReactNode } from "react";
import { Box, SimpleGrid, Text, VStack } from "@chakra-ui/react";

type SettingsPanelProps = {
  title: string;
  description?: string;
  children: ReactNode;
  /** Stretch across both columns in a 2-col grid. */
  wide?: boolean;
};

/** Modern settings block — fits a 2-column desktop grid. */
export function SettingsPanel({
  title,
  description,
  children,
  wide,
}: SettingsPanelProps) {
  return (
    <Box
      borderRadius="2xl"
      bg="surface"
      outline="1px solid var(--chakra-colors-cardBorder)"
      p={{ base: 4, md: 5 }}
      h="100%"
      gridColumn={wide ? { base: "auto", md: "1 / -1" } : undefined}
    >
      <VStack align="stretch" gap={4} h="100%">
        <VStack align="stretch" gap={1}>
          <Text
            fontSize="sm"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="gray.400"
          >
            {title}
          </Text>
          {description ? (
            <Text fontSize="sm" color="gray.500" lineHeight="short">
              {description}
            </Text>
          ) : null}
        </VStack>
        <Box flex={1}>{children}</Box>
      </VStack>
    </Box>
  );
}

export function SettingsGrid({ children }: { children: ReactNode }) {
  return (
    <SimpleGrid columns={{ base: 1, md: 2 }} gap={5} alignItems="stretch">
      {children}
    </SimpleGrid>
  );
}
