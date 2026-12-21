"use client";

import { useState } from "react";
import { Box, HStack, Text, VStack } from "@chakra-ui/react";
import Link from "next/link";

import {
  phaseLabel,
  resolveEventPhase,
  type EventSummary,
} from "@av/store";

type PhaseTab = "setup" | "live" | "history";

function placeLine(ev: EventSummary): string | null {
  const parts = [ev.location?.trim(), ev.venue?.trim()].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function phaseAccent(phase: ReturnType<typeof resolveEventPhase>): string {
  if (phase === "live") return "#16A34A";
  if (phase === "pre") return "#EA580C";
  return "#64748B";
}

function EventPosterCard({
  event,
  href,
}: {
  event: EventSummary;
  href: string;
}) {
  const phase = resolveEventPhase(event);
  const accent = phaseAccent(phase);
  const place = placeLine(event);
  const label =
    event.status === "CANCELLED" ? "Cancelled" : phaseLabel(phase);

  // Placeholder band — later: Places photo URL when location is linked.
  const face = `linear-gradient(180deg, #1E3A5F 0%, #0F172A 72px, var(--chakra-colors-surface) 72px, var(--chakra-colors-surface) 100%)`;

  return (
    <Link
      href={href}
      style={{
        textDecoration: "none",
        color: "inherit",
        display: "block",
        flex: "0 0 auto",
        width: "min(220px, 70vw)",
        borderRadius: 14,
        background: face,
        outline: "1px solid var(--chakra-colors-cardBorder)",
        outlineOffset: 0,
        transition: "outline-color 0.15s ease, box-shadow 0.15s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.outlineColor = "var(--chakra-colors-blue-300)";
        e.currentTarget.style.boxShadow = "0 8px 22px rgba(0,0,0,0.32)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.outlineColor = "var(--chakra-colors-cardBorder)";
        e.currentTarget.style.boxShadow = "none";
      }}
    >
      <Box
        position="relative"
        h="72px"
        px={3.5}
        py={3}
        display="flex"
        flexDirection="column"
        justifyContent="space-between"
      >
        <Box
          position="absolute"
          inset={0}
          opacity={0.4}
          background={`radial-gradient(ellipse at 80% 20%, ${accent}55, transparent 55%)`}
          pointerEvents="none"
          borderTopRadius="14px"
        />
        <HStack justify="space-between" position="relative" zIndex={1}>
          <Box
            as="span"
            fontSize="10px"
            fontWeight="600"
            letterSpacing="0.06em"
            textTransform="uppercase"
            color="white"
            bg="blackAlpha.500"
            px={2}
            py={0.5}
            borderRadius="md"
          >
            {label}
          </Box>
          <Box w="7px" h="7px" borderRadius="full" bg={accent} flexShrink={0} />
        </HStack>
        <Text
          position="relative"
          zIndex={1}
          fontSize="11px"
          color="whiteAlpha.700"
          fontWeight="500"
        >
          {event.zones.length} zones · {event.rooms.length} rooms
        </Text>
      </Box>

      <VStack align="stretch" gap={1} px={3.5} py={3}>
        <Text
          fontSize="sm"
          fontWeight="700"
          color="text"
          letterSpacing="-0.02em"
          lineHeight="1.25"
          lineClamp={2}
          minH="2.4em"
        >
          {event.name}
        </Text>
        {place ? (
          <Text fontSize="xs" color="gray.500" lineClamp={2} lineHeight="short">
            {place}
          </Text>
        ) : (
          <Text fontSize="xs" color="gray.400">
            Location TBD
          </Text>
        )}
      </VStack>
    </Link>
  );
}

type EventPhaseTabsProps = {
  live: EventSummary[];
  setup: EventSummary[];
  history: EventSummary[];
  hrefForEvent: (eventId: string) => string;
};

const TABS: Array<{
  key: PhaseTab;
  label: string;
  empty: string;
}> = [
  { key: "live", label: "Live", empty: "Nothing live right now." },
  { key: "setup", label: "Setup", empty: "No events in setup." },
  {
    key: "history",
    label: "History",
    empty: "Past events will land here with metrics and wrap-up.",
  },
];

function pickDefaultTab(args: {
  live: EventSummary[];
  setup: EventSummary[];
  history: EventSummary[];
}): PhaseTab {
  if (args.live.length > 0) return "live";
  if (args.setup.length > 0) return "setup";
  return "history";
}

/**
 * Events panel — one large card with phase tabs in the header,
 * poster rail in the body.
 */
export function EventPhaseTabs({
  live,
  setup,
  history,
  hrefForEvent,
}: EventPhaseTabsProps) {
  const [tab, setTab] = useState<PhaseTab | null>(null);
  const resolved = tab ?? pickDefaultTab({ live, setup, history });

  const byTab: Record<PhaseTab, EventSummary[]> = {
    live,
    setup,
    history,
  };
  const counts: Record<PhaseTab, number> = {
    live: live.length,
    setup: setup.length,
    history: history.length,
  };

  const active = TABS.find((t) => t.key === resolved) ?? TABS[0]!;
  const events = byTab[resolved];

  return (
    <Box
      borderRadius="2xl"
      bg="surface"
      outline="1px solid var(--chakra-colors-cardBorder)"
      overflow="hidden"
    >
      {/* Header: title + tabs */}
      <Box
        px={{ base: 4, md: 5 }}
        pt={4}
        pb={0}
        borderBottomWidth="1px"
        borderColor="cardBorder"
      >
        <HStack
          justify="space-between"
          align={{ base: "stretch", sm: "flex-end" }}
          gap={4}
          flexWrap="wrap"
        >
          <VStack align="start" gap={0.5} pb={3}>
            <Text
              fontSize="sm"
              fontWeight="700"
              letterSpacing="0.04em"
              textTransform="uppercase"
              color="gray.400"
            >
              Events
            </Text>
            <Text fontSize="lg" fontWeight="700" color="text" letterSpacing="-0.02em">
              {active.label}
              <Text as="span" color="gray.400" fontWeight="600" ml={2}>
                {counts[resolved]}
              </Text>
            </Text>
          </VStack>

          <HStack gap={0} align="flex-end">
            {TABS.map((t) => {
              const selected = t.key === resolved;
              return (
                <Box
                  key={t.key}
                  as="button"
                  onClick={() => setTab(t.key)}
                  px={4}
                  py={3}
                  cursor="pointer"
                  border="none"
                  bg="transparent"
                  color={selected ? "text" : "gray.400"}
                  fontSize="sm"
                  fontWeight="700"
                  position="relative"
                  transition="color 0.12s ease"
                  _hover={{ color: "text" }}
                  _after={{
                    content: '""',
                    position: "absolute",
                    left: 3,
                    right: 3,
                    bottom: 0,
                    h: "2px",
                    borderRadius: "full",
                    bg: selected ? "blue.400" : "transparent",
                  }}
                >
                  {t.label}
                  <Text
                    as="span"
                    color={selected ? "gray.400" : "gray.500"}
                    ml={1.5}
                    fontWeight="600"
                  >
                    {counts[t.key]}
                  </Text>
                </Box>
              );
            })}
          </HStack>
        </HStack>
      </Box>

      {/* Body: rail */}
      <Box px={{ base: 3, md: 4 }} py={5}>
        {events.length === 0 ? (
          <Box
            borderRadius="xl"
            px={4}
            py={10}
            outline="1px dashed var(--chakra-colors-cardBorder)"
          >
            <Text fontSize="sm" color="gray.500">
              {active.empty}
            </Text>
          </Box>
        ) : (
          <Box
            display="flex"
            gap={3}
            overflowX="auto"
            overflowY="visible"
            px={1}
            py={3}
            css={{
              scrollbarWidth: "none",
              msOverflowStyle: "none",
              "&::-webkit-scrollbar": { display: "none" },
            }}
          >
            {events.map((ev) => (
              <EventPosterCard
                key={ev.id}
                event={ev}
                href={hrefForEvent(ev.id)}
              />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
}
