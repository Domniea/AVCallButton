"use client";

import type { ReactNode } from "react";
import { Box, Flex, Text, VStack } from "@chakra-ui/react";

type WorkspaceContentProps = {
  title?: string;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  maxW?: string | number;
  children: ReactNode;
};

/** Scrollable content pane inside WorkspaceAppShell. */
export function WorkspaceContent({
  title,
  subtitle,
  headerRight,
  maxW = "720px",
  children,
}: WorkspaceContentProps) {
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
            {headerRight ? <Box flexShrink={0}>{headerRight}</Box> : null}
          </Flex>
        ) : null}
        {children}
      </VStack>
    </Box>
  );
}
