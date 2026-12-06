"use client";

import React, { useMemo } from "react";
import { Box, Image, Text } from "@chakra-ui/react";

type UserAvatarProps = {
  /** Full display name, short label, or email — used for initials. */
  name?: string | null;
  /** When set, shown instead of initials (local preview or remote URL). */
  imageUri?: string | null;
  size?: number;
};

function initialsFromName(name: string | null | undefined): string {
  if (!name?.trim()) return "?";
  const cleaned = name.trim().replace(/\./g, " ");
  const parts = cleaned.split(/[@\s._-]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return (parts[0]![0] ?? "?").toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

/** Initials bubble avatar; swaps to a photo when `imageUri` is available. */
export function UserAvatar({
  name,
  imageUri,
  size = 40,
}: UserAvatarProps) {
  const initials = useMemo(() => initialsFromName(name), [name]);
  const fontSize = Math.max(11, Math.round(size * 0.36));

  return (
    <Box
      w={`${size}px`}
      h={`${size}px`}
      borderRadius="full"
      overflow="hidden"
      bg="color-mix(in srgb, var(--chakra-colors-buttonPrimaryBg) 12%, transparent)"
      display="flex"
      alignItems="center"
      justifyContent="center"
      flexShrink={0}
    >
      {imageUri ? (
        <Image
          src={imageUri}
          alt=""
          w="100%"
          h="100%"
          objectFit="cover"
        />
      ) : (
        <Text
          fontSize={`${fontSize}px`}
          fontWeight="700"
          color="buttonPrimaryBg"
          lineHeight={1}
        >
          {initials}
        </Text>
      )}
    </Box>
  );
}
