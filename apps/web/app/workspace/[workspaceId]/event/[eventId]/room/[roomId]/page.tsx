"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Badge, Box, Grid, HStack, Text, VStack } from "@chakra-ui/react";
import { fetchAuthSession } from "aws-amplify/auth";

import type { AppDispatch, RootState } from "@av/store";
import type {
  RoomFileCategory,
  RosterAssignment,
  StoredFile,
} from "@av/store";
import {
  fetchEventsThunk,
  fetchRosterThunk,
  fetchRoomCoverage,
  fetchWorkspacesThunk,
  deleteRoomFile,
  getRoomFileDownloadUrl,
  hasPermissionForRank,
  listRoomFiles,
  normalizeRoomFileCategory,
  removeRoomCoverage,
  ROOM_FILE_CATEGORIES,
  roomFileCategoryHint,
  roomFileCategoryLabel,
  uploadRoomDocument,
  type RoomCoverage,
} from "@av/store";

import AssignCoverageModal, {
  type CoverageTarget,
} from "../../modals/AssignCoverageModal";
import { BaseCard } from "@/components/reusable/BaseCard";
import { BaseButton } from "@/components/reusable/BaseButton";
import { RoomCallLinkActions } from "@/components/reusable/RoomCallLinkActions";

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <Box>
      <Text fontSize="xs" color="gray.500" mb={0.5}>
        {label}
      </Text>
      <Text fontSize="sm" color="text">
        {value?.trim() ? value : "—"}
      </Text>
    </Box>
  );
}

function coverageLabel(row: RoomCoverage, roster: RosterAssignment[]) {
  const rosterEmail = roster.find(
    (assignment) => assignment.membershipId === row.membershipId,
  )?.email;
  const email = row.membership.email ?? rosterEmail ?? "Staff";
  return `${email} · rank ${row.eventRank}`;
}

function apiErrorMessage(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "response" in err &&
    err.response &&
    typeof err.response === "object" &&
    "data" in err.response &&
    err.response.data &&
    typeof err.response.data === "object" &&
    "error" in err.response.data &&
    typeof err.response.data.error === "string"
  ) {
    return err.response.data.error;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Could not update coverage. Try again.";
}

function formatFileSize(bytes: number | null): string {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function RoomDetailPage() {
  const params = useParams();
  const router = useRouter();
  const workspaceId = params.workspaceId as string;
  const eventId = params.eventId as string;
  const roomId = params.roomId as string;
  const dispatch = useDispatch<AppDispatch>();

  const [coverageRows, setCoverageRows] = useState<RoomCoverage[]>([]);
  const [coverageLoading, setCoverageLoading] = useState(true);
  const [coverageTarget, setCoverageTarget] = useState<CoverageTarget | null>(
    null,
  );
  const [removingMembershipId, setRemovingMembershipId] = useState<
    string | null
  >(null);
  const [coverageActionError, setCoverageActionError] = useState<string | null>(
    null,
  );
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadCategoryRef = useRef<RoomFileCategory>("OTHER");

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const workspaces = useSelector(
    (state: RootState) => state.workspace.workspaces,
  );
  const workspaceFetchStatus = useSelector(
    (state: RootState) => state.workspace.fetchStatus,
  );

  const eventsWorkspaceId = useSelector(
    (state: RootState) => state.events.workspaceId,
  );
  const event = useSelector((state: RootState) =>
    state.events.workspaceId === workspaceId
      ? state.events.events.find((entry) => entry.id === eventId)
      : undefined,
  );
  const eventsFetchStatus = useSelector(
    (state: RootState) => state.events.fetchStatus,
  );

  const assignments = useSelector(
    (state: RootState) => state.roster.assignments,
  );
  const rosterEventId = useSelector((state: RootState) => state.roster.eventId);
  const rosterFetchStatus = useSelector(
    (state: RootState) => state.roster.fetchStatus,
  );
  const rosterMatchesEvent =
    rosterEventId === eventId && rosterFetchStatus === "succeeded";
  const rosterAutoRetriedRef = useRef(false);

  const room = event?.rooms.find((entry) => entry.id === roomId);
  const zone = room?.zoneId
    ? event?.zones.find((entry) => entry.id === room.zoneId)
    : null;

  const workspace = workspaces.find((entry) => entry.workspaceId === workspaceId);
  const canUploadFiles = workspace
    ? hasPermissionForRank(workspace.roleRank, "event:update")
    : false;

  const loadCoverage = useCallback(async () => {
    setCoverageLoading(true);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) return;
      const { coverage } = await fetchRoomCoverage(token, eventId, roomId);
      setCoverageRows(coverage);
    } catch (err) {
      console.error("Failed to load room coverage:", err);
    } finally {
      setCoverageLoading(false);
    }
  }, [eventId, roomId]);

  const loadFiles = useCallback(async () => {
    setFilesLoading(true);
    setFilesError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) return;
      const { files: nextFiles } = await listRoomFiles(token, eventId, roomId);
      setFiles(nextFiles);
    } catch (err) {
      console.error("Failed to load room files:", err);
      setFilesError(apiErrorMessage(err));
    } finally {
      setFilesLoading(false);
    }
  }, [eventId, roomId]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    if (workspaces.length === 0 && workspaceFetchStatus === "idle") {
      void dispatch(fetchWorkspacesThunk());
    }
  }, [authStatus, dispatch, workspaceFetchStatus, workspaces.length]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    // Don't keep another workspace's events when opening a room deep link.
    if (
      eventsWorkspaceId === workspaceId &&
      (eventsFetchStatus === "succeeded" || eventsFetchStatus === "loading")
    ) {
      return;
    }
    void dispatch(fetchEventsThunk(workspaceId));
  }, [
    authStatus,
    dispatch,
    eventsFetchStatus,
    eventsWorkspaceId,
    workspaceId,
  ]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    if (rosterFetchStatus === "idle") {
      void dispatch(fetchRosterThunk(eventId));
    }
  }, [authStatus, dispatch, eventId, rosterFetchStatus]);

  useEffect(() => {
    if (rosterFetchStatus !== "failed" || rosterAutoRetriedRef.current) return;
    rosterAutoRetriedRef.current = true;
    void dispatch(fetchRosterThunk(eventId));
  }, [dispatch, eventId, rosterFetchStatus]);

  useEffect(() => {
    if (!room) return;
    void loadCoverage();
    void loadFiles();
  }, [loadCoverage, loadFiles, room]);

  const filesByCategory = useMemo(() => {
    const grouped: Record<RoomFileCategory, StoredFile[]> = {
      SCHEDULE: [],
      REFERENCE: [],
      OTHER: [],
    };
    for (const file of files) {
      grouped[normalizeRoomFileCategory(file.category)].push(file);
    }
    return grouped;
  }, [files]);

  const startUpload = useCallback((category: RoomFileCategory) => {
    uploadCategoryRef.current = category;
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    async (selected: File | undefined) => {
      if (!selected) return;
      setFilesError(null);
      setUploading(true);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        await uploadRoomDocument(
          token,
          eventId,
          roomId,
          {
            originalName: selected.name,
            contentType: selected.type || "application/octet-stream",
            sizeBytes: selected.size,
            category: uploadCategoryRef.current,
          },
          selected,
        );
        await loadFiles();
      } catch (err) {
        setFilesError(apiErrorMessage(err));
      } finally {
        setUploading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [eventId, loadFiles, roomId],
  );

  const handleOpenFile = useCallback(
    async (fileId: string) => {
      setFilesError(null);
      setOpeningFileId(fileId);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        const { downloadUrl } = await getRoomFileDownloadUrl(
          token,
          eventId,
          roomId,
          fileId,
        );
        window.open(downloadUrl, "_blank", "noopener,noreferrer");
      } catch (err) {
        setFilesError(apiErrorMessage(err));
      } finally {
        setOpeningFileId(null);
      }
    },
    [eventId, roomId],
  );

  const handleDeleteFile = useCallback(
    async (file: StoredFile) => {
      const ok = window.confirm(
        `Remove “${file.originalName}” from this room packet? This can’t be undone.`,
      );
      if (!ok) return;
      setFilesError(null);
      setDeletingFileId(file.id);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        await deleteRoomFile(token, eventId, roomId, file.id);
        setFiles((prev) => prev.filter((f) => f.id !== file.id));
      } catch (err) {
        setFilesError(apiErrorMessage(err));
      } finally {
        setDeletingFileId(null);
      }
    },
    [eventId, roomId],
  );

  const handleRemoveCoverage = useCallback(
    async (membershipId: string) => {
      setCoverageActionError(null);
      setRemovingMembershipId(membershipId);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        await removeRoomCoverage(token, eventId, roomId, membershipId);
        setCoverageRows((prev) =>
          prev.filter((row) => row.membershipId !== membershipId),
        );
      } catch (err) {
        setCoverageActionError(apiErrorMessage(err));
      } finally {
        setRemovingMembershipId(null);
      }
    },
    [eventId, roomId],
  );

  const handleCoverageAssigned = useCallback(() => {
    void loadCoverage();
    setCoverageTarget(null);
  }, [loadCoverage]);

  const loadingShell = (message: string) => (
    <Box minHeight="100vh" bg="bg" px={6} py={10}>
      <Text color="gray.500">{message}</Text>
    </Box>
  );

  if (authStatus === "idle" || authStatus === "loading") {
    return loadingShell("Loading…");
  }

  if (!event && eventsFetchStatus === "succeeded") {
    return loadingShell("Event not found");
  }

  if (!event) {
    return loadingShell("Loading event…");
  }

  if (!room) {
    return (
      <Box minHeight="100vh" bg="bg" px={6} py={10}>
        <VStack align="stretch" maxW="720px" mx="auto" gap={4}>
          <Text color="gray.500">Room not found.</Text>
          <BaseButton
            variety="tertiary"
            title="Back to event"
            btnWidth="auto"
            onClick={() =>
              router.push(`/workspace/${workspaceId}/event/${eventId}`)
            }
          />
        </VStack>
      </Box>
    );
  }

  const roster = rosterMatchesEvent ? assignments : [];
  const roomTarget: CoverageTarget = {
    kind: "room",
    id: room.id,
    name: room.name,
  };

  return (
    <Box minHeight="100vh" bg="bg" px={6} py={10}>
      <VStack align="stretch" maxW="960px" mx="auto" gap={6}>
        <AssignCoverageModal
          isOpen={coverageTarget != null}
          target={coverageTarget}
          onClose={() => setCoverageTarget(null)}
          onAssigned={handleCoverageAssigned}
        />

        <HStack justify="space-between" align="center" flexWrap="wrap" gap={3}>
          <BaseButton
            variety="tertiary"
            title="← Back to event"
            btnWidth="auto"
            onClick={() =>
              router.push(`/workspace/${workspaceId}/event/${eventId}`)
            }
          />
          <Text fontSize="sm" color="gray.500">
            <Link
              href={`/workspace/${workspaceId}/event/${eventId}`}
              style={{ textDecoration: "underline" }}
            >
              {event.name}
            </Link>
            {zone ? ` · ${zone.name}` : ""}
          </Text>
        </HStack>

        <BaseCard title={room.name} titleAlign="start" variant="elevated">
          <HStack flexWrap="wrap" gap={2}>
            <Badge variant="outline" colorPalette="gray">
              {event.name}
            </Badge>
            {zone ? (
              <Badge variant="outline" colorPalette="gray">
                {zone.name}
              </Badge>
            ) : (
              <Badge variant="outline" colorPalette="gray">
                Unassigned zone
              </Badge>
            )}
          </HStack>
        </BaseCard>

        {coverageActionError ? (
          <Text fontSize="sm" color="red.500">
            {coverageActionError}
          </Text>
        ) : null}

        {filesError ? (
          <Text fontSize="sm" color="red.500">
            {filesError}
          </Text>
        ) : null}

        <Grid
          w="100%"
          gap={6}
          alignItems="stretch"
          templateColumns={{ base: "1fr", lg: "repeat(2, minmax(0, 1fr))" }}
        >
          <BaseCard title="Room details" titleAlign="start" variant="elevated">
            <VStack align="stretch" gap={4}>
              <DetailRow label="Room name" value={room.name} />
              <DetailRow label="Zone" value={zone?.name ?? "Unassigned"} />
              <Box>
                <Text fontSize="xs" color="gray.500" mb={0.5}>
                  Description
                </Text>
                <Text fontSize="sm" color="gray.500">
                  No description yet. Room notes and setup details will live
                  here.
                </Text>
              </Box>
            </VStack>
          </BaseCard>

          <BaseCard
            title="Guest help link"
            titleAlign="start"
            variant="elevated"
          >
            <VStack align="stretch" gap={3}>
              <Text fontSize="sm" color="gray.500">
                Share, print, or post this link so guests can request AV help
                from this room.
              </Text>
              <RoomCallLinkActions
                roomName={room.name}
                callToken={room.callToken}
                eventName={event.name}
                zoneName={zone?.name}
                expanded
              />
            </VStack>
          </BaseCard>

          <BaseCard title="Room coverage" titleAlign="start" variant="elevated">
            <VStack align="stretch" gap={3}>
              <HStack justify="space-between" align="center">
                <Text fontSize="sm" color="gray.500">
                  Crew notified for help requests in this room.
                </Text>
                <BaseButton
                  variety="tertiary"
                  title="Add staff"
                  btnWidth="auto"
                  onClick={() => setCoverageTarget(roomTarget)}
                />
              </HStack>
              {coverageLoading ? (
                <Text fontSize="sm" color="gray.500">
                  Loading coverage…
                </Text>
              ) : coverageRows.length === 0 ? (
                <Text fontSize="sm" color="gray.500">
                  No coverage assigned yet.
                </Text>
              ) : (
                <VStack align="stretch" gap={2}>
                  {coverageRows.map((row) => {
                    const isRemoving = removingMembershipId === row.membershipId;
                    return (
                      <HStack
                        key={row.id}
                        justify="space-between"
                        align="center"
                        gap={2}
                        py={2}
                        px={3}
                        borderWidth={1}
                        borderColor="cardBorder"
                        borderRadius="md"
                        bg="surface"
                      >
                        <Text fontSize="sm" color="text" flex={1} truncate>
                          {coverageLabel(row, roster)}
                        </Text>
                        <BaseButton
                          variety="tertiary"
                          title={isRemoving ? "Removing…" : "Remove"}
                          btnWidth="auto"
                          disabled={isRemoving}
                          onClick={() =>
                            void handleRemoveCoverage(row.membershipId)
                          }
                        />
                      </HStack>
                    );
                  })}
                </VStack>
              )}
            </VStack>
          </BaseCard>

          <BaseCard title="Documents" titleAlign="start" variant="elevated">
            <VStack align="stretch" gap={4}>
              <Text fontSize="sm" color="gray.500">
                Room files by purpose — schedule, reference, or other.
              </Text>
              {canUploadFiles ? (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.zip,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  style={{ display: "none" }}
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                />
              ) : null}
              {ROOM_FILE_CATEGORIES.map((category) => {
                const categoryFiles = filesByCategory[category];
                return (
                  <VStack key={category} align="stretch" gap={2}>
                    <HStack
                      justify="space-between"
                      align="center"
                      flexWrap="wrap"
                      gap={2}
                    >
                      <Box>
                        <Text fontSize="sm" fontWeight="semibold" color="text">
                          {roomFileCategoryLabel(category)}
                        </Text>
                        <Text fontSize="xs" color="gray.500">
                          {roomFileCategoryHint(category)}
                        </Text>
                      </Box>
                      {canUploadFiles ? (
                        <BaseButton
                          variety="tertiary"
                          title={uploading ? "Uploading…" : "Upload"}
                          btnWidth="auto"
                          disabled={uploading}
                          onClick={() => startUpload(category)}
                        />
                      ) : null}
                    </HStack>
                    {filesLoading ? (
                      <Text fontSize="sm" color="gray.500">
                        Loading…
                      </Text>
                    ) : categoryFiles.length === 0 ? (
                      <Text fontSize="sm" color="gray.500">
                        {category === "SCHEDULE"
                          ? "No schedule yet."
                          : "Nothing here yet."}
                      </Text>
                    ) : (
                      <VStack align="stretch" gap={2}>
                        {categoryFiles.map((file) => {
                          const isOpening = openingFileId === file.id;
                          const isDeleting = deletingFileId === file.id;
                          const busy =
                            Boolean(openingFileId) || Boolean(deletingFileId);
                          const meta = [
                            formatFileSize(file.sizeBytes),
                            file.contentType,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <HStack
                              key={file.id}
                              justify="space-between"
                              align="center"
                              gap={2}
                              py={2}
                              px={3}
                              borderWidth={1}
                              borderColor="cardBorder"
                              borderRadius="md"
                              bg="surface"
                            >
                              <Box flex={1} minW={0}>
                                <Text fontSize="sm" color="text" truncate>
                                  {file.originalName}
                                </Text>
                                {meta ? (
                                  <Text fontSize="xs" color="gray.500" truncate>
                                    {meta}
                                  </Text>
                                ) : null}
                              </Box>
                              <HStack gap={2}>
                                <BaseButton
                                  variety="tertiary"
                                  title={isOpening ? "Opening…" : "Open"}
                                  btnWidth="auto"
                                  disabled={busy}
                                  onClick={() => void handleOpenFile(file.id)}
                                />
                                {canUploadFiles ? (
                                  <BaseButton
                                    variety="tertiary"
                                    title={isDeleting ? "Deleting…" : "Delete"}
                                    btnWidth="auto"
                                    disabled={busy}
                                    onClick={() => void handleDeleteFile(file)}
                                  />
                                ) : null}
                              </HStack>
                            </HStack>
                          );
                        })}
                      </VStack>
                    )}
                  </VStack>
                );
              })}
            </VStack>
          </BaseCard>

          <BaseCard
            title="Physical call button"
            titleAlign="start"
            variant="elevated"
          >
            <Text fontSize="sm" color="gray.500">
              Download device config and sideload instructions for in-room
              hardware buttons. Coming soon.
            </Text>
          </BaseCard>
        </Grid>
      </VStack>
    </Box>
  );
}
