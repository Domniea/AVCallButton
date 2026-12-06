"use client";

import React, { type ReactNode } from "react";
import { Box, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import { useRouter } from "next/navigation";

import { BaseButton } from "@/components/reusable/BaseButton";

type PageShellProps = {
  title: string;
  subtitle?: ReactNode;
  /** Compact breadcrumb / context line under the title. */
  eyebrow?: ReactNode;
  maxW?: string | number;
  headerRight?: ReactNode;
  /** When set, shows a tertiary back control in the header. */
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
};

/**
 * Shared admin page chrome — title row, optional back, consistent width/spacing.
 * Keeps content-height panels (no forced equal-height columns).
 */
export function PageShell({
  title,
  subtitle,
  eyebrow,
  maxW = "1120px",
  headerRight,
  backHref,
  backLabel = "Back",
  children,
}: PageShellProps) {
  const router = useRouter();

  return (
    <Box minHeight="100vh" bg="bg" px={{ base: 4, md: 6 }} py={{ base: 6, md: 8 }}>
      <VStack align="stretch" maxW={maxW} mx="auto" gap={5}>
        <Flex
          direction={{ base: "column", sm: "row" }}
          align={{ base: "stretch", sm: "flex-start" }}
          justify="space-between"
          gap={3}
        >
          <HStack align="flex-start" gap={2} minW={0} flex={1}>
            {backHref ? (
              <Box pt={0.5} flexShrink={0}>
                <BaseButton
                  variety="tertiary"
                  btnWidth="auto"
                  title={backLabel}
                  onClick={() => router.push(backHref)}
                />
              </Box>
            ) : null}
            <VStack align="start" gap={1} minW={0} flex={1}>
              {eyebrow ? (
                <Text fontSize="xs" color="gray.500" lineHeight="short">
                  {eyebrow}
                </Text>
              ) : null}
              <Text
                fontSize={{ base: "xl", md: "2xl" }}
                fontWeight="700"
                letterSpacing="-0.02em"
                color="text"
                lineHeight="short"
              >
                {title}
              </Text>
              {subtitle ? (
                typeof subtitle === "string" ? (
                  <Text fontSize="sm" color="gray.500">
                    {subtitle}
                  </Text>
                ) : (
                  subtitle
                )
              ) : null}
            </VStack>
          </HStack>
          {headerRight ? (
            <HStack flexShrink={0} flexWrap="wrap" gap={2} justify="flex-end">
              {headerRight}
            </HStack>
          ) : null}
        </Flex>

        {children}
      </VStack>
    </Box>
  );
}

/** Compact muted section label above a list or panel body. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Text
      fontSize="xs"
      fontWeight="700"
      color="gray.500"
      textTransform="uppercase"
      letterSpacing="0.06em"
      mb={1}
    >
      {children}
    </Text>
  );
}
