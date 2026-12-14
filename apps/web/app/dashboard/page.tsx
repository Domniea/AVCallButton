"use client";

import React, { useEffect, useMemo } from "react";
import { Text, VStack } from "@chakra-ui/react";
import { useSelector, useDispatch } from "react-redux";
import { useRouter } from "next/navigation";

import type { RootState, AppDispatch, WorkspaceSummary } from "@av/store";
import { fetchWorkspacesThunk, setActiveWorkspace } from "@av/store";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { PageShell } from "@/components/reusable/PageShell";
import { WorkspaceTileGrid } from "@/components/workspace/WorkspaceTileGrid";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";
import { resolveViewMode } from "@/lib/viewMode";
import { useViewMode } from "@/hooks/useViewMode";
import { logoutThunk } from "@av/store/src/auth";

/**
 * Externals only see workspaces with at least one event (active seat).
 * Internals always see their orgs / personal home.
 */
function visibleWorkspaces(list: WorkspaceSummary[]): WorkspaceSummary[] {
  return list.filter((ws) => {
    if (ws.membershipType === "EXTERNAL") return ws.eventCount > 0;
    return true;
  });
}

export default function DashboardPage() {
  const dispatch = useDispatch<AppDispatch>();
  const router = useRouter();
  const { viewMode } = useViewMode();
  const authStatus = useSelector((state: RootState) => state.auth.status);
  const user = useSelector((state: RootState) => state.auth.user);

  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const activeWorkspaceId = useSelector(
    (state: RootState) => state.workspace.activeWorkspaceId,
  );
  const fetchStatus = useSelector(
    (state: RootState) => state.workspace.fetchStatus,
  );
  const fetchError = useSelector(
    (state: RootState) => state.workspace.fetchError,
  );

  const shown = useMemo(() => visibleWorkspaces(workspaces), [workspaces]);

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace("/");
    }
  }, [authStatus, router]);

  useEffect(() => {
    if (authStatus === "authenticated") {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, dispatch]);

  const onLogout = async () => {
    try {
      await dispatch(logoutThunk()).unwrap();
      router.replace("/");
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  const onOpen = (ws: WorkspaceSummary) => {
    dispatch(setActiveWorkspace(ws.workspaceId));
    const mode = resolveViewMode(ws.roleRank, viewMode);
    router.push(
      mode === "admin"
        ? `/workspace/${ws.workspaceId}`
        : `/crew/workspace/${ws.workspaceId}`,
    );
  };

  if (authStatus === "idle" || authStatus === "loading") {
    return (
      <PageShell title="Dashboard" maxW="1120px">
        <Text color="gray.500">Checking session…</Text>
      </PageShell>
    );
  }

  if (authStatus === "unauthenticated") {
    return null;
  }

  const activeWorkspace = workspaces.find(
    (w) => w.workspaceId === activeWorkspaceId,
  );

  return (
    <PageShell
      title="Dashboard"
      maxW="1120px"
      subtitle={
        <VStack align="start" gap={0.5}>
          {user ? (
            <Text fontSize="sm" color="gray.500">
              {user.email ?? user.id}
            </Text>
          ) : null}
          {activeWorkspace ? (
            <Text fontSize="xs" color="gray.500">
              Active:{" "}
              <Text as="span" fontWeight="medium" color="text">
                {workspaceDisplayName(activeWorkspace)}
              </Text>
            </Text>
          ) : null}
        </VStack>
      }
      headerRight={
        <>
          <BaseButton
            variety="tertiary"
            btnWidth="auto"
            title="Account"
            onClick={() => router.push("/account")}
          />
          <BaseButton
            variety="secondary"
            btnWidth="auto"
            title="Log out"
            onClick={() => void onLogout()}
          />
        </>
      }
    >
      {fetchStatus === "loading" && (
        <Text color="gray.500">Loading workspaces…</Text>
      )}

      {fetchStatus === "failed" && fetchError && (
        <BaseCard variant="outline" title="Something went wrong" titleAlign="start">
          <Text color="text" mb={3} fontSize="sm">
            {fetchError}
          </Text>
          <BaseButton
            btnWidth="auto"
            title="Retry"
            onClick={() => void dispatch(fetchWorkspacesThunk())}
          />
        </BaseCard>
      )}

      {fetchStatus !== "loading" &&
        fetchStatus !== "failed" &&
        shown.length === 0 && (
          <BaseCard title="No workspaces yet" titleAlign="start" variant="outline">
            <Text color="gray.500" fontSize="sm">
              When you join or create a workspace, it will show up here.
            </Text>
          </BaseCard>
        )}

      {shown.length > 0 ? (
        <VStack align="stretch" gap={4}>
          <Text
            fontSize="sm"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="text"
          >
            Workspaces
          </Text>
          <WorkspaceTileGrid
            workspaces={shown}
            activeWorkspaceId={activeWorkspaceId}
            onOpen={onOpen}
          />
        </VStack>
      ) : null}
    </PageShell>
  );
}
