"use client";

import type { ReactNode } from "react";
import { Box, Flex, HStack, Text, VStack } from "@chakra-ui/react";

type EventContentProps = {
  title?: string;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  maxW?: string | number;
  children: ReactNode;
};

/** Scrollable content pane inside EventAppShell (not a full-page shell). */
export function EventContent({
  title,
  subtitle,
  headerRight,
  maxW = "1120px",
  children,
}: EventContentProps) {
  return (
    <Box px={{ base: 4, md: 6 }} py={{ base: 5, md: 6 }} w="100%">
      <VStack align="stretch" maxW={maxW} mx="auto" gap={5}>
        {title || headerRight ? (
          <Flex
            direction={{ base: "column", sm: "row" }}
            align={{ base: "stretch", sm: "flex-start" }}
            justify="space-between"
            gap={3}
          >
            <VStack align="start" gap={1} minW={0} flex={1}>
              {title ? (
                <Text
                  fontSize={{ base: "xl", md: "2xl" }}
                  fontWeight="700"
                  letterSpacing="-0.02em"
                  color="text"
                  lineHeight="short"
                >
                  {title}
                </Text>
              ) : null}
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
            {headerRight ? (
              <HStack flexShrink={0} flexWrap="wrap" gap={2} justify="flex-end">
                {headerRight}
              </HStack>
            ) : null}
          </Flex>
        ) : null}
        {children}
      </VStack>
    </Box>
  );
}
