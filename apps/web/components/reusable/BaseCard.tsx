"use client";

import React from "react";
import { Box, Text, BoxProps } from "@chakra-ui/react";

type TitleAlign = "start" | "center" | "end";

interface BaseCardProps extends BoxProps {
  title?: string;
  titleAlign?: TitleAlign;
  variant?: "default" | "surface" | "elevated" | "outline";
  children?: React.ReactNode;
}

const variants = {
  default: {
    bg: "cardBg",
    shadow: "subtle",
    borderRadius: "lg",
    borderColor: "cardBorder",
    borderWidth: 1,
    p: 4,
    color: "text",
  },
  surface: {
    bg: "surface",
    shadow: "none",
    borderRadius: "lg",
    borderColor: "transparent",
    borderWidth: 0,
    p: 4,
    color: "text",
  },
  /** Prefer outline for admin panels; elevated kept for rare hero surfaces. */
  elevated: {
    bg: "surface",
    shadow: "subtle",
    borderRadius: "lg",
    borderColor: "cardBorder",
    borderWidth: 1,
    p: 4,
    color: "text",
  },
  outline: {
    bg: "surface",
    shadow: "none",
    borderRadius: "lg",
    borderColor: "cardBorder",
    borderWidth: 1,
    p: 4,
    color: "text",
  },
};

export const BaseCard: React.FC<BaseCardProps> = ({
  title,
  titleAlign = "center",
  variant = "outline",
  children,
  ...rest
}) => {
  const v = variants[variant];

  return (
    <Box
      bg={v.bg}
      shadow={v.shadow}
      borderRadius={v.borderRadius}
      borderColor={v.borderColor}
      borderWidth={v.borderWidth}
      p={v.p}
      w="100%"
      h="fit-content"
      color={v.color}
      {...rest}
    >
      {title && (
        <Text
          fontSize="sm"
          fontWeight="700"
          color="text"
          textAlign={titleAlign}
          mb={3}
          minW={0}
          overflowWrap="break-word"
        >
          {title}
        </Text>
      )}

      {children}
    </Box>
  );
};
