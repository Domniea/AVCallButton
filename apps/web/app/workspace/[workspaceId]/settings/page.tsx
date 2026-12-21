"use client";

import { useEffect } from "react";
import { Badge, Box, HStack, Text, VStack } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";

import type { AppDispatch, RootState } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchWorkspacesThunk,
  hasPermissionForRank,
} from "@av/store";

import {
  SettingsGrid,
  SettingsPanel,
} from "@/components/settings/SettingsPanel";
import { WorkspaceContent } from "@/components/workspace/WorkspaceContent";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";

export default function WorkspaceSettingsPage() {
  const params = useParams();
  const workspaceId = params.workspaceId as string;
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const workspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const isOrg = workspace?.type === "org";
  const showWorkspaceDash = canAccessWorkspaceDash(workspace);
  const canEdit = Boolean(
    workspace &&
      isOrg &&
      showWorkspaceDash &&
      hasPermissionForRank(workspace.roleRank, "workspace:update"),
  );

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  useEffect(() => {
    if (authStatus === "authenticated" && workspaces.length === 0) {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, dispatch, workspaces.length]);

  useEffect(() => {
    if (workspaces.length === 0) return;
    if (!showWorkspaceDash) {
      router.replace(`/workspace/${workspaceId}`);
    }
  }, [router, showWorkspaceDash, workspaceId, workspaces.length]);

  if (authStatus === "idle" || authStatus === "loading") {
    return (
      <WorkspaceContent title="Settings" maxW="1120px">
        <Text color="gray.500">Checking session…</Text>
      </WorkspaceContent>
    );
  }

  if (!workspace) {
    return (
      <WorkspaceContent title="Settings" maxW="1120px">
        <Text color="gray.500">Workspace not found.</Text>
      </WorkspaceContent>
    );
  }

  const label = workspaceDisplayName(workspace);

  return (
    <WorkspaceContent
      title="Settings"
      maxW="1120px"
      subtitle="Workspace preferences and admin controls"
    >
      <SettingsGrid>
        <SettingsPanel title="About" description="This workspace.">
          <VStack align="stretch" gap={3}>
            <Box
              h="72px"
              borderRadius="xl"
              background={
                isOrg
                  ? "linear-gradient(135deg, #0F172A 0%, #1E3A5F 100%)"
                  : "linear-gradient(135deg, #334155 0%, #475569 100%)"
              }
              px={4}
              display="flex"
              alignItems="flex-end"
              pb={3}
            >
              <HStack gap={2} flexWrap="wrap">
                <Badge size="sm" colorPalette="gray">
                  {workspace.type}
                </Badge>
                {workspace.role != null ? (
                  <Badge size="sm" colorPalette="blue">
                    {workspace.role}
                  </Badge>
                ) : null}
              </HStack>
            </Box>
            <Text fontSize="lg" fontWeight="700" color="text" letterSpacing="-0.02em">
              {label}
            </Text>
            <Text fontSize="sm" color="gray.500">
              {isOrg
                ? "Organization workspace — shared team and org tools."
                : "Personal workspace — your shows. Org messaging, files, and invites live on organization workspaces."}
            </Text>
          </VStack>
        </SettingsPanel>

        {isOrg && canEdit ? (
          <SettingsPanel
            title="Organization admin"
            description="Managers and owners."
          >
            <VStack align="stretch" gap={3}>
              <Text fontSize="sm" color="gray.500">
                Rename, rank display names, logo, and billing will live here.
              </Text>
              <Text fontSize="sm" color="gray.500">
                Internal member invites stay under{" "}
                <Text as="span" fontWeight="600" color="text">
                  People
                </Text>
                .
              </Text>
            </VStack>
          </SettingsPanel>
        ) : isOrg ? (
          <SettingsPanel
            title="Organization admin"
            description="Restricted."
          >
            <Text fontSize="sm" color="gray.500">
              Only managers and owners can edit organization admin settings.
              Everyone can still use Overview, People, and other workspace
              tools.
            </Text>
          </SettingsPanel>
        ) : (
          <SettingsPanel
            title="Preferences"
            description="Personal workspace."
          >
            <Text fontSize="sm" color="gray.500">
              Personal workspace preferences will show up here.
            </Text>
          </SettingsPanel>
        )}

        <SettingsPanel
          title="People"
          description="Internal members."
        >
          <Text fontSize="sm" color="gray.500" mb={3}>
            Invite and manage organization members from the People directory.
          </Text>
          <Box
            as="button"
            onClick={() => router.push(`/workspace/${workspaceId}/staff`)}
            textAlign="left"
            borderRadius="xl"
            px={4}
            py={3}
            cursor="pointer"
            border="none"
            outline="1px solid var(--chakra-colors-cardBorder)"
            bg="transparent"
            color="text"
            fontSize="sm"
            fontWeight="700"
            _hover={{ outlineColor: "blue.300" }}
          >
            Open People →
          </Box>
        </SettingsPanel>

        <SettingsPanel
          title="Danger zone"
          description="Coming later."
        >
          <Text fontSize="sm" color="gray.500">
            Archive workspace and transfer ownership will land here when
            ready.
          </Text>
        </SettingsPanel>
      </SettingsGrid>
    </WorkspaceContent>
  );
}
