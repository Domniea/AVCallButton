"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Box, Text, VStack, chakra } from "@chakra-ui/react";

export type BaseSelectOption = {
  value: string;
  label: string;
};

type BaseSelectProps = {
  value: string;
  options: BaseSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  /** Match BaseInput / Add room heights when needed. */
  size?: "sm" | "md";
  disabled?: boolean;
  "aria-label"?: string;
};

const SelectTrigger = chakra("button", {
  base: {
    w: "100%",
    display: "flex",
    alignItems: "center",
    textAlign: "left",
    borderWidth: "1px",
    borderColor: "inputBorder",
    borderRadius: "md",
    bg: "inputBg",
    color: "inputFg",
    outline: "none",
    cursor: "pointer",
    _disabled: {
      cursor: "not-allowed",
      opacity: 0.6,
    },
  },
});

const SelectOption = chakra("button", {
  base: {
    w: "100%",
    textAlign: "left",
    color: "inputFg",
    bg: "transparent",
    cursor: "pointer",
    _hover: { bg: "whiteAlpha.200" },
  },
});

/**
 * Custom select so trigger + menu share the same radius/padding.
 * Native `<select>` popups are OS-styled and cannot match input radius.
 */
export function BaseSelect({
  value,
  options,
  onChange,
  placeholder = "Select…",
  size = "sm",
  disabled = false,
  "aria-label": ariaLabel,
}: BaseSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const height = size === "md" ? "52px" : "44px";
  const px = size === "md" ? 4 : 3;
  const fontSize = size === "md" ? "md" : "sm";

  const selected = options.find((o) => o.value === value);
  const label = selected?.label ?? placeholder;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <Box ref={rootRef} position="relative" w="100%">
      <SelectTrigger
        type="button"
        h={height}
        px={px}
        pr={10}
        fontSize={fontSize}
        borderColor={open ? "inputFocusBorder" : "inputBorder"}
        boxShadow={open ? "inputShadow" : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
      >
        <Text truncate flex={1} color={selected ? "inputFg" : "inputPlaceholder"}>
          {label}
        </Text>
      </SelectTrigger>
      <Box
        position="absolute"
        right="12px"
        top="50%"
        transform="translateY(-50%)"
        pointerEvents="none"
        color="gray.400"
        fontSize={size === "md" ? "sm" : "xs"}
        lineHeight="1"
      >
        ▾
      </Box>

      {open ? (
        <VStack
          id={listId}
          role="listbox"
          align="stretch"
          gap={0}
          position="absolute"
          left={0}
          right={0}
          top={`calc(${height} + 4px)`}
          zIndex={20}
          borderWidth="1px"
          borderColor="inputBorder"
          borderRadius="md"
          bg="inputBg"
          shadow="md"
          overflow="hidden"
          py={1}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <SelectOption
                key={opt.value || "__empty"}
                type="button"
                role="option"
                aria-selected={isSelected}
                px={px}
                py={2}
                fontSize={fontSize}
                bg={isSelected ? "whiteAlpha.100" : "transparent"}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                {opt.label}
                {isSelected ? " ✓" : ""}
              </SelectOption>
            );
          })}
        </VStack>
      ) : null}
    </Box>
  );
}
