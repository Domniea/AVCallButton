"use client";

import type { ReactNode } from "react";
import { Box, SimpleGrid, Text, VStack } from "@chakra-ui/react";

import type { WorkspaceSummary } from "@av/store";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";

type WorkspaceTileGridProps = {
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  onOpen: (ws: WorkspaceSummary) => void;
};

export function WorkspaceTileGrid({
  workspaces,
  activeWorkspaceId,
  onOpen,
}: WorkspaceTileGridProps) {
  return (
    // Extra vertical room so hover shadow isn’t clipped by the page scrollport.
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={5} py={1}>
      {workspaces.map((ws) => {
        const isActive = ws.workspaceId === activeWorkspaceId;
        const isOrg = ws.type === "org";
        const isExternal = ws.membershipType === "EXTERNAL";
        const eventLabel =
          ws.eventCount === 0
            ? "No events yet"
            : `${ws.eventCount} event${ws.eventCount === 1 ? "" : "s"}`;

        // One continuous background — no nested header box (avoids top seam).
        const face = isOrg
          ? "linear-gradient(180deg, #1E3A5F 0%, #152238 64px, var(--chakra-colors-surface) 64px, var(--chakra-colors-surface) 100%)"
          : "linear-gradient(180deg, #475569 0%, #334155 64px, var(--chakra-colors-surface) 64px, var(--chakra-colors-surface) 100%)";

        return (
          <Box
            key={ws.workspaceId}
            as="button"
            w="100%"
            textAlign="left"
            cursor="pointer"
            borderRadius="2xl"
            background={face}
            // Prefer ring via outline — doesn’t fight overflow/background.
            outline={
              isActive
                ? "1.5px solid var(--chakra-colors-blue-400)"
                : "1px solid var(--chakra-colors-cardBorder)"
            }
            outlineOffset={0}
            boxShadow="none"
            p={0}
            m={0}
            appearance="none"
            WebkitAppearance="none"
            border="none"
            transition="outline-color 0.15s ease, box-shadow 0.15s ease"
            _hover={{
              outlineColor: isActive
                ? "var(--chakra-colors-blue-400)"
                : "var(--chakra-colors-blue-300)",
              boxShadow: "0 10px 28px rgba(0,0,0,0.35)",
            }}
            _focusVisible={{
              outline: "2px solid var(--chakra-colors-blue-400)",
              outlineOffset: "2px",
            }}
            onClick={() => onOpen(ws)}
          >
            <Box
              h="64px"
              px={5}
              pb={4}
              display="flex"
              alignItems="flex-end"
              gap={2}
              flexWrap="wrap"
            >
              <Chip>{ws.type}</Chip>
              {isExternal ? <Chip>Event seat</Chip> : null}
              {isActive ? <Chip accent>Active</Chip> : null}
            </Box>

            <VStack align="stretch" gap={2} px={5} py={4}>
              <Text
                fontSize="xl"
                fontWeight="700"
                color="text"
                letterSpacing="-0.03em"
                lineHeight="1.2"
                lineClamp={2}
              >
                {workspaceDisplayName(ws)}
              </Text>
              <Text fontSize="sm" color="gray.500">
                {ws.role != null ? `${ws.role} · ` : ""}
                {eventLabel}
              </Text>
            </VStack>
          </Box>
        );
      })}
    </SimpleGrid>
  );
}

function Chip({
  children,
  accent,
}: {
  children: ReactNode;
  accent?: boolean;
}) {
  return (
    <Box
      as="span"
      fontSize="10px"
      fontWeight="700"
      letterSpacing="0.08em"
      textTransform="uppercase"
      color={accent ? "#BFDBFE" : "white"}
      bg={accent ? "blue.600" : "blackAlpha.400"}
      px={2}
      py={0.5}
      borderRadius="md"
      ml={accent ? "auto" : undefined}
    >
      {children}
    </Box>
  );
}
