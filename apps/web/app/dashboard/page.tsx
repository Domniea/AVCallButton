"use client";

import React, { useEffect } from "react";
import { Badge, HStack, Text, VStack } from "@chakra-ui/react";
import { useSelector, useDispatch } from "react-redux";
import { useRouter } from "next/navigation";

import type { RootState, AppDispatch } from "@av/store";
import { fetchWorkspacesThunk, setActiveWorkspace } from "@av/store";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { PageShell, SectionLabel } from "@/components/reusable/PageShell";
import { workspaceDisplayName } from "@/lib/workspaceDisplayName";
import { resolveViewMode } from "@/lib/viewMode";
import { useViewMode } from "@/hooks/useViewMode";
import { logoutThunk } from "@av/store/src/auth";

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

  if (authStatus === "idle" || authStatus === "loading") {
    return (
      <PageShell title="Dashboard" maxW="720px">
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
      maxW="720px"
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
        workspaces.length === 0 && (
          <BaseCard title="No workspaces yet" titleAlign="start" variant="outline">
            <Text color="gray.500" fontSize="sm">
              When you join or create a workspace, it will show up here.
            </Text>
          </BaseCard>
        )}

      {workspaces.length > 0 ? (
        <VStack align="stretch" gap={2}>
          <SectionLabel>Workspaces</SectionLabel>
          {workspaces.map((ws) => {
            const isActive = ws.workspaceId === activeWorkspaceId;
            const eventLabel =
              ws.eventCount === 0
                ? "No events yet"
                : `${ws.eventCount} event${ws.eventCount === 1 ? "" : "s"}`;
            return (
              <AdminListRow
                key={ws.workspaceId}
                title={workspaceDisplayName(ws)}
                subtitle={eventLabel}
                onClick={() => {
                  dispatch(setActiveWorkspace(ws.workspaceId));
                  const mode = resolveViewMode(ws.roleRank, viewMode);
                  router.push(
                    mode === "admin"
                      ? `/workspace/${ws.workspaceId}`
                      : `/crew/workspace/${ws.workspaceId}`,
                  );
                }}
                rightElement={
                  <HStack gap={1.5} flexShrink={0}>
                    {isActive ? (
                      <Badge size="sm" colorPalette="blue">
                        Active
                      </Badge>
                    ) : null}
                    <Badge size="sm">{ws.type}</Badge>
                    {ws.role != null ? (
                      <Badge size="sm" variant="outline" colorPalette="blue">
                        {ws.role}
                      </Badge>
                    ) : (
                      <Badge size="sm" variant="outline">
                        Pending
                      </Badge>
                    )}
                  </HStack>
                }
              />
            );
          })}
        </VStack>
      ) : null}
    </PageShell>
  );
}
