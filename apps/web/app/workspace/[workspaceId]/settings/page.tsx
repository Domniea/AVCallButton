"use client";

import { useEffect } from "react";
import { Badge, HStack, Text, VStack } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";

import type { AppDispatch, RootState } from "@av/store";
import {
  canAccessWorkspaceDash,
  fetchWorkspacesThunk,
  hasPermissionForRank,
} from "@av/store";

import { BaseCard } from "@/components/reusable/BaseCard";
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
      <WorkspaceContent title="Settings">
        <Text color="gray.500">Checking session…</Text>
      </WorkspaceContent>
    );
  }

  if (!workspace) {
    return (
      <WorkspaceContent title="Settings">
        <Text color="gray.500">Workspace not found.</Text>
      </WorkspaceContent>
    );
  }

  const label = workspaceDisplayName(workspace);

  return (
    <WorkspaceContent
      title="Settings"
      subtitle="Workspace preferences and admin controls"
    >
      <BaseCard title="About" titleAlign="start" variant="outline">
        <VStack align="stretch" gap={2}>
          <HStack gap={2} flexWrap="wrap">
            <Badge size="sm">{workspace.type}</Badge>
            {workspace.role != null ? (
              <Badge size="sm" colorPalette="blue">
                {workspace.role}
              </Badge>
            ) : null}
          </HStack>
          <Text fontSize="sm" color="text" fontWeight="600">
            {label}
          </Text>
          <Text fontSize="sm" color="gray.500">
            {isOrg
              ? "Organization workspace — shared team and org tools."
              : "Personal workspace — your shows. Org messaging, files, and invites live on organization workspaces."}
          </Text>
        </VStack>
      </BaseCard>

      {isOrg && canEdit ? (
        <BaseCard title="Organization admin" titleAlign="start" variant="outline">
          <Text fontSize="sm" color="gray.500">
            Rename, rank display names, logo, and billing will live here.
            Internal member invites are under People.
          </Text>
        </BaseCard>
      ) : isOrg ? (
        <BaseCard title="Organization admin" titleAlign="start" variant="outline">
          <Text fontSize="sm" color="gray.500">
            Only managers and owners can edit organization admin settings.
            Everyone can still use Overview, Staff, and other workspace tools.
          </Text>
        </BaseCard>
      ) : (
        <BaseCard title="Preferences" titleAlign="start" variant="outline">
          <Text fontSize="sm" color="gray.500">
            Personal workspace preferences will show up here.
          </Text>
        </BaseCard>
      )}
    </WorkspaceContent>
  );
}
