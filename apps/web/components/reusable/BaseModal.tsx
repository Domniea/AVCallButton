"use client";

import React from "react";
import {
  Dialog,
  Portal,
  type DialogContentProps,
  type DialogRootProps,
} from "@chakra-ui/react";

type BaseModalProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: DialogRootProps["size"];
  scrollBehavior?: DialogRootProps["scrollBehavior"];
  contentProps?: DialogContentProps;
};

function BaseModalBody({ children }: { children: React.ReactNode }) {
  return (
    <Dialog.Body px={6} py={4}>
      {children}
    </Dialog.Body>
  );
}

function BaseModalFooter({ children }: { children: React.ReactNode }) {
  return (
    <Dialog.Footer gap={3} px={6} pt={2} pb={5}>
      {children}
    </Dialog.Footer>
  );
}

export function BaseModal({
  isOpen,
  onClose,
  title,
  children,
  size,
  scrollBehavior,
  contentProps,
}: BaseModalProps) {
  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      size={size}
      scrollBehavior={scrollBehavior}
    >
      <Portal>
        <Dialog.Backdrop
          bg="blackAlpha.600"
          backdropFilter="blur(10px)"
        />
        <Dialog.Positioner px={4}>
          <Dialog.Content
            bg="surfaceElevated"
            borderWidth="1px"
            borderColor="cardBorder"
            borderRadius="2xl"
            shadow="outer"
            overflow="hidden"
            {...contentProps}
          >
            <Dialog.Header px={6} pt={5} pb={1}>
              <Dialog.Title fontSize="lg" fontWeight="semibold" color="text">
                {title}
              </Dialog.Title>
            </Dialog.Header>
            {children}
            <Dialog.CloseTrigger
              top={3}
              insetEnd={3}
              borderRadius="full"
              color="textMuted"
            />
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

BaseModal.Body = BaseModalBody;
BaseModal.Footer = BaseModalFooter;
