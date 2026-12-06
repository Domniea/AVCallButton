"use client";

import React, { type ReactNode } from "react";
import { Box, HStack, Text, VStack } from "@chakra-ui/react";
import Link from "next/link";

type AdminListRowProps = {
  title: string;
  subtitle?: string | null;
  meta?: ReactNode;
  href?: string;
  onClick?: () => void;
  rightElement?: ReactNode;
  /** Soft filled row vs bordered outline. */
  variant?: "outline" | "plain";
  compact?: boolean;
  children?: ReactNode;
};

/**
 * Dense admin list row — closer to mobile ListRow than nested card stacks.
 */
export function AdminListRow({
  title,
  subtitle,
  meta,
  href,
  onClick,
  rightElement,
  variant = "outline",
  compact = false,
  children,
}: AdminListRowProps) {
  const interactive = Boolean(href || onClick);
  const py = compact ? 2 : 2.5;
  const px = compact ? 2.5 : 3;

  const body = (
    <HStack
      justify="space-between"
      align="center"
      gap={3}
      py={py}
      px={px}
      borderWidth={variant === "outline" ? 1 : 0}
      borderColor="cardBorder"
      borderRadius="md"
      bg={variant === "outline" ? "surface" : "transparent"}
      _hover={
        interactive
          ? {
              bg: "color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 6%, transparent)",
              borderColor: "cardBorder",
            }
          : undefined
      }
      transition="background 0.12s ease"
      cursor={interactive ? "pointer" : undefined}
      onClick={onClick}
      w="100%"
    >
      <VStack align="start" gap={0.5} minW={0} flex={1}>
        <Text fontSize="sm" fontWeight="600" color="text" truncate w="100%">
          {title}
        </Text>
        {subtitle ? (
          <Text fontSize="xs" color="gray.500" truncate w="100%">
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Box fontSize="xs" color="gray.500">
            {meta}
          </Box>
        ) : null}
        {children}
      </VStack>
      {rightElement ? (
        <Box flexShrink={0} onClick={(e) => e.stopPropagation()}>
          {rightElement}
        </Box>
      ) : interactive && !rightElement ? (
        <Text fontSize="md" color="gray.400" flexShrink={0} aria-hidden>
          ›
        </Text>
      ) : null}
    </HStack>
  );

  if (href) {
    return (
      <Link href={href} style={{ textDecoration: "none", display: "block" }}>
        {body}
      </Link>
    );
  }

  return body;
}
