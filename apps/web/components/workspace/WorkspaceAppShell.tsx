"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import {
  Box,
  Flex,
  HStack,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  LuFolder,
  LuLayoutDashboard,
  LuMessageSquare,
  LuSettings,
  LuUsers,
} from "react-icons/lu";

import type { RootState } from "@av/store";

import { UserAvatar } from "@/components/reusable/UserAvatar";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";

const NAVY = "#101828";
const NAVY_MUTED = "#98A2B3";
const NAVY_ACTIVE_BG = "rgba(59, 130, 246, 0.18)";
const ACCENT = "#3B82F6";

type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number }>;
  soon?: boolean;
};

type WorkspaceAppShellProps = {
  workspaceId: string;
  children: ReactNode;
};

function navActive(pathname: string, href: string, exact = false): boolean {
  if (exact) return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Desktop organization/personal workspace shell.
 * Event routes use EventAppShell instead.
 */
export function WorkspaceAppShell({
  workspaceId,
  children,
}: WorkspaceAppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useSelector((state: RootState) => state.auth.user);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const workspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const label = workspace ? workspaceDisplayName(workspace) : "Workspace";
  const isOrg = workspace?.type === "org";
  const kind = isOrg ? "Organization" : workspace?.type === "personal" ? "Personal" : "Workspace";
  const shellEyebrow = isOrg ? "Organization" : "Personal workspace";

  const base = `/workspace/${workspaceId}`;

  const items: NavItem[] = [
    {
      key: "overview",
      label: "Overview",
      href: base,
      icon: LuLayoutDashboard,
    },
    {
      key: "staff",
      label: "People",
      href: `${base}/staff`,
      icon: LuUsers,
    },
    {
      key: "messaging",
      label: "Messaging",
      href: `${base}/messaging`,
      icon: LuMessageSquare,
      soon: true,
    },
    {
      key: "files",
      label: "Files",
      href: `${base}/files`,
      icon: LuFolder,
      soon: true,
    },
    {
      key: "settings",
      label: "Settings",
      href: `${base}/settings`,
      icon: LuSettings,
    },
  ];

  const youLabel =
    user?.displayName?.trim() || user?.email?.split("@")[0] || "Account";

  return (
    <Flex h="100vh" bg="bg" overflow="hidden">
      <Box
        as="nav"
        w="220px"
        flexShrink={0}
        bg={NAVY}
        color="white"
        display="flex"
        flexDirection="column"
        px={3}
        py={4}
      >
        <Box px={2} mb={6}>
          <Text fontSize="lg" fontWeight="700" letterSpacing="-0.02em">
            AV Call Button
          </Text>
          <Text fontSize="xs" color={NAVY_MUTED} mt={0.5}>
            {shellEyebrow}
          </Text>
        </Box>

        <VStack align="stretch" gap={1} flex={1}>
          {items.map((item) => {
            const Icon = item.icon;
            const active =
              item.key === "overview"
                ? navActive(pathname, item.href, true)
                : navActive(pathname, item.href);
            if (item.soon) {
              return (
                <Box
                  key={item.key}
                  display="flex"
                  alignItems="center"
                  gap={3}
                  px={3}
                  py={2.5}
                  borderRadius="md"
                  color={NAVY_MUTED}
                  opacity={0.7}
                  title="Coming soon"
                >
                  <Icon size={18} />
                  <Text fontSize="sm" fontWeight="600" flex={1}>
                    {item.label}
                  </Text>
                  <Text fontSize="2xs" fontWeight="600">
                    Soon
                  </Text>
                </Box>
              );
            }
            return (
              <Link
                key={item.key}
                href={item.href}
                style={{ textDecoration: "none" }}
              >
                <Box
                  display="flex"
                  alignItems="center"
                  gap={3}
                  px={3}
                  py={2.5}
                  borderRadius="md"
                  bg={active ? NAVY_ACTIVE_BG : "transparent"}
                  color={active ? "white" : "#E4E7EC"}
                  _hover={{ bg: NAVY_ACTIVE_BG, color: "white" }}
                  transition="background 0.12s ease"
                >
                  <Icon size={18} />
                  <Text fontSize="sm" fontWeight="600" flex={1}>
                    {item.label}
                  </Text>
                </Box>
              </Link>
            );
          })}
        </VStack>

        <Box
          as="button"
          textAlign="left"
          px={3}
          py={2.5}
          borderRadius="md"
          color={NAVY_MUTED}
          fontSize="sm"
          fontWeight="600"
          cursor="pointer"
          _hover={{ bg: "rgba(255,255,255,0.06)", color: "white" }}
          onClick={() => router.push("/dashboard")}
        >
          All workspaces
        </Box>
      </Box>

      <Flex flex={1} direction="column" minW={0} minH={0}>
        <HStack
          as="header"
          justify="space-between"
          align="center"
          gap={4}
          px={5}
          py={3}
          borderBottomWidth={1}
          borderBottomColor="cardBorder"
          bg="surface"
          flexShrink={0}
        >
          <HStack gap={2} minW={0}>
            <Box
              w="8px"
              h="8px"
              borderRadius="full"
              bg={ACCENT}
              flexShrink={0}
            />
            <VStack align="start" gap={0} minW={0}>
              <Text fontSize="xs" color="gray.500" fontWeight="600">
                {kind}
              </Text>
              <Text fontSize="sm" fontWeight="700" color="text" truncate>
                {label}
              </Text>
            </VStack>
          </HStack>

          <HStack
            as="button"
            gap={2}
            cursor="pointer"
            onClick={() => router.push("/account")}
            borderRadius="md"
            px={2}
            py={1}
            _hover={{ bg: "bg" }}
          >
            <UserAvatar
              name={youLabel}
              imageUri={user?.avatarUrl}
              size={32}
            />
            <Box textAlign="left" display={{ base: "none", md: "block" }}>
              <Text fontSize="sm" fontWeight="600" color="text" lineHeight="1.2">
                {youLabel}
              </Text>
              {workspace?.roleName || workspace?.role ? (
                <Text fontSize="xs" color="gray.500" lineHeight="1.2">
                  {workspace.roleName || workspace.role}
                </Text>
              ) : null}
            </Box>
          </HStack>
        </HStack>

        <Box flex={1} minH={0} overflow="auto" bg="bg">
          {children}
        </Box>
      </Flex>
    </Flex>
  );
}
