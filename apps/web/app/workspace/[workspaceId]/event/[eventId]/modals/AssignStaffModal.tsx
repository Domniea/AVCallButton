"use client";

import { useEffect, useMemo, useState } from "react";
import { BaseInput } from "@/components/reusable/BaseInput";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseModal } from "@/components/reusable/BaseModal";
import { useAppForm } from "@av/forms/src/useAppForm";
import { RHFInput } from "@av/forms/src/controllers/RHFInput";
import { assignStaffSchema } from "@av/forms/src/schemas/roster/assignStaffSchema";
import { HStack, Text, VStack } from "@chakra-ui/react";
import { useParams } from "next/navigation";
import type { z } from "zod";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "@av/store";
import {
  ASSIGN_WORKSPACE_ROLE_OPTIONS,
  buildAssignStaffPayload,
  fetchWorkspaceRolesThunk,
  useMemberEmailLookup,
} from "@av/store";
import {
  assignStaffThunk,
  fetchRosterThunk,
} from "@av/store/src/roster/roster.thunks";
import { roleRank } from "@av/store/src/permissions";

type AssignStaffModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onAssigned?: (message: string) => void;
};

function lookupStatusMessage(
  lookup: ReturnType<typeof useMemberEmailLookup>["lookup"],
): string | null {
  if (lookup.status === "loading") return "Checking workspace…";
  if (lookup.status === "error") return lookup.message;
  if (lookup.status === "found") {
    const role =
      lookup.result.workspaceRoleName ||
      lookup.result.workspaceRole ||
      "member";
    if (lookup.result.kind === "pending_invite") {
      return `Pending workspace invite as ${role}. Pick their event rank (cannot exceed that workspace role).`;
    }
    if (lookup.result.membershipStatus === "INACTIVE") {
      return `Inactive ${role} in this workspace. They’ll be reactivated — pick event rank only.`;
    }
    return `Already a workspace ${role}. Pick event rank only (cannot exceed workspace role).`;
  }
  if (lookup.status === "not_found") {
    return "New to this workspace — pick an invite level. That sets both workspace role and event rank.";
  }
  return null;
}

function RankChips({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  options: Array<{ label: string; rank: number }>;
  onChange: (rank: number) => void;
}) {
  return (
    <VStack align="stretch" gap={2}>
      <Text fontSize="sm" fontWeight="600" color="text">
        {label}
      </Text>
      {hint ? (
        <Text fontSize="xs" color="gray.500">
          {hint}
        </Text>
      ) : null}
      <HStack gap={2} flexWrap="wrap">
        {options.map((opt) => (
          <BaseButton
            key={opt.rank}
            title={opt.label}
            variety={value === opt.rank ? "primary" : "secondary"}
            btnWidth="auto"
            type="button"
            onClick={() => onChange(opt.rank)}
          />
        ))}
      </HStack>
    </VStack>
  );
}

export default function AssignStaffModal({
  isOpen,
  onClose,
  onAssigned,
}: AssignStaffModalProps) {
  const { eventId, workspaceId } = useParams<{
    eventId: string;
    workspaceId: string;
  }>();
  const dispatch = useDispatch<AppDispatch>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const workspaceRoles = useSelector(
    (state: RootState) =>
      state.workspace.rolesByWorkspaceId[workspaceId as string],
  );

  const assignableRanks = useMemo(() => {
    const ranks = [
      roleRank.guest,
      roleRank.crew,
      roleRank.lead,
      roleRank.manager,
    ];
    return ranks.map((rank) => {
      const custom = workspaceRoles?.find((r) => r.rank === rank)?.name?.trim();
      const fallback =
        ASSIGN_WORKSPACE_ROLE_OPTIONS.find((o) => o.rank === rank)?.label ??
        `Rank ${rank}`;
      return { rank, label: custom || fallback };
    });
  }, [workspaceRoles]);

  const form = useAppForm(assignStaffSchema, {
    email: "",
    eventRank: roleRank.crew,
    workspaceRoleRank: roleRank.crew,
  });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isSubmitting },
  } = form;

  const email = watch("email");
  const eventRank = watch("eventRank");
  const workspaceRoleRank = watch("workspaceRoleRank") ?? roleRank.crew;
  const { lookup, resetLookup } = useMemberEmailLookup(
    workspaceId,
    email ?? "",
    isOpen,
  );

  const isExternalInvite = lookup.status === "not_found";
  const isExisting = lookup.status === "found";
  const maxEventRank = isExisting
    ? lookup.result.workspaceRoleRank
    : roleRank.manager;

  const eventRankOptions = useMemo(
    () => assignableRanks.filter((o) => o.rank <= maxEventRank),
    [assignableRanks, maxEventRank],
  );

  useEffect(() => {
    if (!isOpen || !workspaceId) return;
    if (!workspaceRoles?.length) {
      void dispatch(fetchWorkspaceRolesThunk({ workspaceId }));
    }
  }, [dispatch, isOpen, workspaceId, workspaceRoles?.length]);

  useEffect(() => {
    if (!isExisting) return;
    const current = Number(eventRank) || roleRank.crew;
    if (current > maxEventRank) {
      setValue("eventRank", maxEventRank, { shouldValidate: true });
    }
  }, [eventRank, isExisting, maxEventRank, setValue]);

  useEffect(() => {
    if (!isExternalInvite) return;
    const rank = Number(workspaceRoleRank) || roleRank.crew;
    setValue("eventRank", rank, { shouldValidate: true });
  }, [isExternalInvite, setValue, workspaceRoleRank]);

  const handleClose = () => {
    setSubmitError(null);
    resetLookup();
    reset({
      email: "",
      eventRank: roleRank.crew,
      workspaceRoleRank: roleRank.crew,
    });
    onClose();
  };

  const onSubmit = async (data: z.infer<typeof assignStaffSchema>) => {
    setSubmitError(null);
    const { payload, error } = buildAssignStaffPayload(
      {
        email: data.email,
        eventRank: data.eventRank,
        workspaceRoleRank: data.workspaceRoleRank,
      },
      lookup,
    );
    if (!payload) {
      setSubmitError(error);
      return;
    }

    try {
      const result = await dispatch(
        assignStaffThunk({ eventId: eventId as string, data: payload }),
      ).unwrap();
      await dispatch(fetchRosterThunk(eventId as string)).unwrap();
      onAssigned?.(result.message);
      handleClose();
    } catch (err) {
      setSubmitError(
        typeof err === "string" ? err : "Could not assign staff. Try again.",
      );
    }
  };

  const statusMessage = lookupStatusMessage(lookup);
  const lookupBlocking =
    lookup.status === "idle" ||
    lookup.status === "loading" ||
    lookup.status === "error";

  return (
    <BaseModal isOpen={isOpen} onClose={handleClose} title="Assign staff">
      <form onSubmit={handleSubmit(onSubmit)}>
        <BaseModal.Body>
          <VStack align="stretch" gap={4}>
            <RHFInput
              control={control}
              name="email"
              label="Email"
              Component={BaseInput}
              componentProps={{
                placeholder: "technician@example.com",
                autoComplete: "email",
                type: "email",
              }}
            />

            {statusMessage ? (
              <Text
                fontSize="sm"
                color={lookup.status === "error" ? "red.500" : "gray.500"}
              >
                {statusMessage}
              </Text>
            ) : null}

            {isExternalInvite ? (
              <RankChips
                label="Invite level"
                hint="Sets workspace role and event rank to the same level."
                value={Number(workspaceRoleRank) || roleRank.crew}
                options={assignableRanks}
                onChange={(rank) => {
                  setValue("workspaceRoleRank", rank, { shouldValidate: true });
                  setValue("eventRank", rank, { shouldValidate: true });
                }}
              />
            ) : null}

            {isExisting ? (
              <RankChips
                label="Event rank"
                hint="Powers on this event only. Cannot exceed their workspace role."
                value={Number(eventRank) || roleRank.crew}
                options={eventRankOptions}
                onChange={(rank) =>
                  setValue("eventRank", rank, { shouldValidate: true })
                }
              />
            ) : null}

            {submitError ? (
              <Text fontSize="sm" color="red.500">
                {submitError}
              </Text>
            ) : null}
          </VStack>
        </BaseModal.Body>
        <BaseModal.Footer>
          <BaseButton variety="tertiary" type="button" onClick={handleClose}>
            Cancel
          </BaseButton>
          <BaseButton
            variety="primary"
            type="submit"
            title={isSubmitting ? "Assigning…" : "Assign"}
            disabled={isSubmitting || lookupBlocking}
          />
        </BaseModal.Footer>
      </form>
    </BaseModal>
  );
}
