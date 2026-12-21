import React, { useCallback, useMemo, useState } from "react";
import { Alert } from "react-native";
import { fetchAuthSession } from "aws-amplify/auth";
import { useSelector } from "react-redux";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

import type { RootState } from "@av/store";
import {
  hasPermissionForRank,
  personLabel,
  removeWorkspaceMember,
} from "@av/store";

import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ListRow } from "../../../components/ListRow";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { Text, VStack } from "../../../components/ui/layout";
import { useThemeColors } from "../../../hooks/useThemeColors";
import type { MainStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<
  MainStackParamList,
  "workspaceMemberDetail"
>;
type R = RouteProp<MainStackParamList, "workspaceMemberDetail">;

export default function WorkspaceMemberDetail() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const {
    workspaceId,
    userId,
    email,
    displayName,
    roleName,
    roleRank,
    joinedAt,
  } = route.params;
  const { muted, text } = useThemeColors();

  const authUser = useSelector((state: RootState) => state.auth.user);
  const workspace = useSelector((state: RootState) =>
    state.workspace.workspaces.find((w) => w.workspaceId === workspaceId),
  );

  const [removing, setRemoving] = useState(false);

  const title = personLabel({
    displayName,
    email,
    fallback: userId,
  });
  const isSelf = authUser?.id === userId;
  const canRemove = Boolean(
    workspace &&
      hasPermissionForRank(workspace.roleRank, "workspace:removeMember") &&
      !isSelf,
  );

  const joinedLabel = useMemo(() => {
    try {
      return new Date(joinedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return joinedAt;
    }
  }, [joinedAt]);

  const onRemove = useCallback(() => {
    Alert.alert(
      "Remove from organization?",
      `${title} will lose org access. Event-only seats are unaffected until you change those separately.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setRemoving(true);
            void (async () => {
              try {
                const session = await fetchAuthSession();
                const token = session.tokens?.idToken?.toString();
                if (!token) throw new Error("Not signed in");
                await removeWorkspaceMember(token, workspaceId, userId);
                navigation.goBack();
              } catch (err) {
                Alert.alert(
                  "Could not remove",
                  err instanceof Error ? err.message : "Try again.",
                );
              } finally {
                setRemoving(false);
              }
            })();
          },
        },
      ],
    );
  }, [navigation, title, userId, workspaceId]);

  return (
    <ScreenLayout title={title} subtitle="Member" showBack showMenu={false} maxW="640">
      <BaseCard title="Profile" titleAlign="start" variant="outline">
        <VStack space={3} alignItems="stretch">
          <VStack space={1} alignItems="stretch">
            <Text fontSize="xs" color={muted}>
              Name
            </Text>
            <Text fontSize="md" fontWeight="semibold" color={text}>
              {title}
            </Text>
          </VStack>
          <VStack space={1} alignItems="stretch">
            <Text fontSize="xs" color={muted}>
              Email
            </Text>
            <Text fontSize="sm" color={text}>
              {email?.trim() || "—"}
            </Text>
          </VStack>
          <VStack space={1} alignItems="stretch">
            <Text fontSize="xs" color={muted}>
              Workspace role
            </Text>
            <Text fontSize="sm" color={text}>
              {roleName || `Rank ${roleRank}`}
            </Text>
          </VStack>
          <VStack space={1} alignItems="stretch">
            <Text fontSize="xs" color={muted}>
              Joined
            </Text>
            <Text fontSize="sm" color={text}>
              {joinedLabel}
            </Text>
          </VStack>
        </VStack>
      </BaseCard>

      <BaseCard title="Admin tools" titleAlign="start" variant="outline">
        <VStack space={2} alignItems="stretch">
          <ListRow
            title="Password reset"
            subtitle="Coming soon"
            compact
            dimmed
          />
          <ListRow
            title="Employee metrics"
            subtitle="Coming soon"
            compact
            dimmed
          />
          {canRemove ? (
            <BaseButton
              title={removing ? "Removing…" : "Remove from organization"}
              variety="secondary"
              btnWidth="100%"
              isDisabled={removing}
              onPress={onRemove}
            />
          ) : isSelf ? (
            <Text fontSize="sm" color={muted}>
              You can’t remove yourself from the organization.
            </Text>
          ) : (
            <Text fontSize="sm" color={muted}>
              Only owners can remove members.
            </Text>
          )}
        </VStack>
      </BaseCard>
    </ScreenLayout>
  );
}
