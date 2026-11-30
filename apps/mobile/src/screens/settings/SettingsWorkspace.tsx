import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { useFocusEffect } from "@react-navigation/native";

import type { AppDispatch, RootState } from "@av/store";
import {
  fetchWorkspaceRolesThunk,
  fetchWorkspacesThunk,
  updateWorkspaceRolesThunk,
  updateWorkspaceThunk,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { BaseInput } from "../../../components/BaseInput";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { WorkspaceMark } from "../../../components/WorkspaceMark";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import { getLastSession, type LastSession } from "../../lib/lastSession";
import { canManageOrgWorkspace } from "../../lib/workspaceAdmin";
import { workspaceDisplayName } from "../../lib/workspaceDisplayName";

const RANK_HINT: Record<number, string> = {
  2: "Guest",
  4: "Crew",
  6: "Lead",
  8: "Manager",
  10: "Owner",
};

/** Org-only admin: name + rank display names. Personal has no settings surface. */
export default function SettingsWorkspace() {
  const dispatch = useDispatch<AppDispatch>();
  const { text, muted } = useThemeColors();

  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const rolesByWorkspaceId = useSelector(
    (state: RootState) => state.workspace.rolesByWorkspaceId,
  );

  const [session, setSession] = useState<LastSession | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [roleDrafts, setRoleDrafts] = useState<Record<number, string>>({});
  const [savingName, setSavingName] = useState(false);
  const [savingRoles, setSavingRoles] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const next = await getLastSession();
        setSession(next);
        void dispatch(fetchWorkspacesThunk());
        if (next?.workspaceId) {
          void dispatch(
            fetchWorkspaceRolesThunk({ workspaceId: next.workspaceId }),
          );
        }
      })();
    }, [dispatch]),
  );

  const workspace = workspaces.find(
    (w) => w.workspaceId === session?.workspaceId,
  );
  const canEdit = canManageOrgWorkspace(workspace);
  const label = workspace ? workspaceDisplayName(workspace) : "Workspace";
  const roles = workspace
    ? rolesByWorkspaceId[workspace.workspaceId] ?? []
    : [];

  useEffect(() => {
    if (workspace?.type === "org") {
      setNameDraft(workspace.name);
    }
  }, [workspace?.workspaceId, workspace?.name, workspace?.type]);

  useEffect(() => {
    if (roles.length === 0) return;
    const next: Record<number, string> = {};
    for (const role of roles) {
      next[role.rank] = role.name;
    }
    setRoleDrafts(next);
  }, [roles]);

  const rolesDirty = useMemo(() => {
    if (roles.length === 0) return false;
    return roles.some((r) => (roleDrafts[r.rank] ?? "").trim() !== r.name);
  }, [roleDrafts, roles]);

  const onSaveName = useCallback(() => {
    if (!workspace || !canEdit) return;
    const next = nameDraft.trim();
    if (next.length < 2) {
      setStatus("Name must be at least 2 characters.");
      return;
    }
    setSavingName(true);
    setStatus(null);
    void dispatch(
      updateWorkspaceThunk({ workspaceId: workspace.workspaceId, name: next }),
    )
      .unwrap()
      .then(() => setStatus("Organization name saved."))
      .catch((err) => {
        Alert.alert(
          "Could not save",
          typeof err === "string" ? err : "Try again.",
        );
      })
      .finally(() => setSavingName(false));
  }, [canEdit, dispatch, nameDraft, workspace]);

  const onSaveRoles = useCallback(() => {
    if (!workspace || !canEdit) return;
    const payload = roles.map((r) => ({
      rank: r.rank,
      name: (roleDrafts[r.rank] ?? r.name).trim(),
    }));
    if (payload.some((p) => p.name.length < 1 || p.name.length > 40)) {
      setStatus("Each rank name must be 1–40 characters.");
      return;
    }
    setSavingRoles(true);
    setStatus(null);
    void dispatch(
      updateWorkspaceRolesThunk({
        workspaceId: workspace.workspaceId,
        roles: payload,
      }),
    )
      .unwrap()
      .then(() => setStatus("Rank names saved."))
      .catch((err) => {
        Alert.alert(
          "Could not save ranks",
          typeof err === "string" ? err : "Try again.",
        );
      })
      .finally(() => setSavingRoles(false));
  }, [canEdit, dispatch, roleDrafts, roles, workspace]);

  if (!workspace) {
    return (
      <ScreenLayout title="Workspace settings" showBack showMenu={false} maxW="640">
        <Text fontSize="sm" color={muted}>
          Open an event in an organization workspace to manage its settings.
        </Text>
      </ScreenLayout>
    );
  }

  if (workspace.type !== "org") {
    return (
      <ScreenLayout title="Personal" showBack showMenu={false} maxW="640">
        <BaseCard title="No workspace admin" titleAlign="start" variant="outline">
          <Text fontSize="sm" color={muted}>
            Personal workspaces stay simple — no rename, rank labels, logo, or
            billing. Use an organization workspace for those controls.
          </Text>
        </BaseCard>
      </ScreenLayout>
    );
  }

  if (!canEdit) {
    return (
      <ScreenLayout title={label} showBack showMenu={false} maxW="640">
        <Text fontSize="sm" color={muted}>
          Only managers and owners can edit organization settings.
        </Text>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      title="Workspace settings"
      subtitle={label}
      showBack
      showMenu={false}
      maxW="640"
    >
      <BaseCard variant="outline">
        <HStack space={3} alignItems="center">
          <WorkspaceMark name={label} type="org" size={40} />
          <VStack flex={1} space={0.5}>
            <Text fontSize="md" fontWeight="semibold" color={text}>
              {label}
            </Text>
            <Text fontSize="sm" color={muted}>
              Organization
            </Text>
          </VStack>
        </HStack>
      </BaseCard>

      <BaseCard title="Organization name" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <BaseInput
            label="Name"
            value={nameDraft}
            onChangeText={setNameDraft}
            autoCapitalize="words"
            maxLength={100}
          />
          <BaseButton
            title={savingName ? "Saving…" : "Save name"}
            variety="secondary"
            btnWidth="100%"
            isDisabled={
              savingName ||
              nameDraft.trim() === workspace.name ||
              nameDraft.trim().length < 2
            }
            onPress={onSaveName}
          />
        </VStack>
      </BaseCard>

      <BaseCard title="Rank display names" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <Text fontSize="sm" color={muted}>
            Rename how ranks show on staff lists (permissions stay the same).
            Example: Lead → Lead Bartender.
          </Text>
          {roles.map((role) => (
            <BaseInput
              key={role.uuid}
              label={`${RANK_HINT[role.rank] ?? `Rank ${role.rank}`} (rank ${role.rank})`}
              value={roleDrafts[role.rank] ?? role.name}
              onChangeText={(t) =>
                setRoleDrafts((prev) => ({ ...prev, [role.rank]: t }))
              }
              autoCapitalize="words"
              maxLength={40}
            />
          ))}
          <BaseButton
            title={savingRoles ? "Saving…" : "Save rank names"}
            variety="secondary"
            btnWidth="100%"
            isDisabled={savingRoles || !rolesDirty || roles.length === 0}
            onPress={onSaveRoles}
          />
        </VStack>
      </BaseCard>

      <BaseCard title="Coming later" titleAlign="start" variant="outline">
        <Text fontSize="sm" color={muted}>
          Organization logo and billing/seats will live here.
        </Text>
      </BaseCard>

      {status ? (
        <Text fontSize="sm" color={text}>
          {status}
        </Text>
      ) : null}
    </ScreenLayout>
  );
}
