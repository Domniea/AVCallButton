"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Box, Text, VStack } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { getIdToken } from "@av/auth-client";

import type { RootState, WorkspaceMember } from "@av/store";
import {
  fetchWorkspaceMembers,
  hasPermissionForRank,
  personLabel,
  removeWorkspaceMember,
} from "@av/store";

import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseCard } from "@/components/reusable/BaseCard";
import { WorkspaceContent } from "@/components/workspace/WorkspaceContent";
import { personInitials } from "@/lib/personInitials";

export default function WorkspaceMemberDetailPage() {
  const params = useParams();
  const workspaceId = params.workspaceId as string;
  const userId = decodeURIComponent(params.userId as string);
  const router = useRouter();

  const authUser = useSelector((state: RootState) => state.auth.user);
  const workspace = useSelector((state: RootState) =>
    state.workspace.workspaces.find((w) => w.workspaceId === workspaceId),
  );

  const [member, setMember] = useState<WorkspaceMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const title = personLabel({
    displayName: member?.displayName,
    email: member?.email,
    fallback: userId,
  });
  const isSelf = authUser?.id === userId;
  const canRemove = Boolean(
    workspace &&
      hasPermissionForRank(workspace.roleRank, "workspace:removeMember") &&
      !isSelf,
  );

  const joinedLabel = useMemo(() => {
    if (!member?.joinedAt) return "—";
    try {
      return new Date(member.joinedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return member.joinedAt;
    }
  }, [member?.joinedAt]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await getIdToken();
        if (!token) throw new Error("Not signed in");
        const members = await fetchWorkspaceMembers(token, workspaceId);
        const found = members.find((m) => m.userId === userId) ?? null;
        if (!cancelled) {
          setMember(found);
          if (!found) setError("Member not found in this organization.");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load member.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, workspaceId]);

  const onRemove = useCallback(async () => {
    if (
      !window.confirm(
        `Remove ${title} from this organization? They will lose org access.`,
      )
    ) {
      return;
    }
    setRemoving(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Not signed in");
      await removeWorkspaceMember(token, workspaceId, userId);
      router.push(`/workspace/${workspaceId}/staff`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove member.");
    } finally {
      setRemoving(false);
    }
  }, [router, title, userId, workspaceId]);

  return (
    <WorkspaceContent
      title={loading ? "Member" : title}
      maxW="720px"
      subtitle="Organization member"
      headerRight={
        <BaseButton
          variety="tertiary"
          title="Back to People"
          btnWidth="auto"
          onClick={() => router.push(`/workspace/${workspaceId}/staff`)}
        />
      }
    >
      {loading ? (
        <Text fontSize="sm" color="gray.500">
          Loading…
        </Text>
      ) : null}
      {error ? (
        <Text fontSize="sm" color="red.500">
          {error}
        </Text>
      ) : null}

      {member ? (
        <>
          <BaseCard variant="outline" titleAlign="start">
            <VStack align="stretch" gap={5}>
              <Box
                w="64px"
                h="64px"
                borderRadius="2xl"
                bg="linear-gradient(145deg, #1E293B, #1E3A5F)"
                color="white"
                display="flex"
                alignItems="center"
                justifyContent="center"
                fontWeight="700"
                fontSize="lg"
                letterSpacing="0.04em"
              >
                {personInitials(title)}
              </Box>
              <Field label="Name" value={title} />
              <Field label="Email" value={member.email?.trim() || "—"} />
              <Field
                label="Workspace role"
                value={member.roleName || member.role || `Rank ${member.roleRank}`}
              />
              <Field label="Joined" value={joinedLabel} />
            </VStack>
          </BaseCard>

          <BaseCard title="Admin tools" titleAlign="start" variant="outline">
            <VStack align="stretch" gap={3}>
              <ToolRow title="Password reset" subtitle="Coming soon" />
              <ToolRow title="Employee metrics" subtitle="Coming soon" />
              {canRemove ? (
                <BaseButton
                  title={removing ? "Removing…" : "Remove from organization"}
                  variety="secondary"
                  btnWidth="100%"
                  disabled={removing}
                  onClick={() => void onRemove()}
                />
              ) : (
                <Text fontSize="sm" color="gray.500">
                  {isSelf
                    ? "You can’t remove yourself from the organization."
                    : "Only owners can remove members."}
                </Text>
              )}
            </VStack>
          </BaseCard>
        </>
      ) : null}
    </WorkspaceContent>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <VStack align="stretch" gap={0.5}>
      <Text fontSize="xs" color="gray.500" fontWeight="600" letterSpacing="0.04em" textTransform="uppercase">
        {label}
      </Text>
      <Text fontSize="md" color="text" fontWeight="600">
        {value}
      </Text>
    </VStack>
  );
}

function ToolRow({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Box
      borderWidth="1px"
      borderColor="cardBorder"
      borderRadius="lg"
      px={4}
      py={3}
      opacity={0.65}
    >
      <Text fontSize="sm" fontWeight="600" color="text">
        {title}
      </Text>
      <Text fontSize="xs" color="gray.500">
        {subtitle}
      </Text>
    </Box>
  );
}
