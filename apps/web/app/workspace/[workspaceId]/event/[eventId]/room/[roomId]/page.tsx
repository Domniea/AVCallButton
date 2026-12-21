"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import {
  Badge,
  Box,
  Grid,
  HStack,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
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
  personLabel,
  updateRoom,
  uploadRoomDocument,
  type RoomCoverage,
} from "@av/store";

import AssignCoverageModal, {
  type CoverageTarget,
} from "../../modals/AssignCoverageModal";
import { AdminListRow } from "@/components/reusable/AdminListRow";
import { BaseCard } from "@/components/reusable/BaseCard";
import { BaseButton } from "@/components/reusable/BaseButton";
import { BaseSelect } from "@/components/reusable/BaseSelect";
import { EventContent } from "@/components/event/EventContent";
import { RoomCallLinkActions } from "@/components/reusable/RoomCallLinkActions";

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <HStack justify="space-between" align="baseline" gap={3}>
      <Text fontSize="xs" color="gray.500" flexShrink={0}>
        {label}
      </Text>
      <Text fontSize="sm" color="text" textAlign="right">
        {value?.trim() ? value : "—"}
      </Text>
    </HStack>
  );
}

function coverageLabel(row: RoomCoverage, roster: RosterAssignment[]) {
  const rosterRow = roster.find(
    (assignment) => assignment.membershipId === row.membershipId,
  );
  const label = personLabel({
    displayName: row.membership.displayName ?? rosterRow?.displayName,
    email: row.membership.email ?? rosterRow?.email,
  });
  return `${label} · rank ${row.eventRank}`;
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
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [zoneDraft, setZoneDraft] = useState<string>("");
  const [zoneSaving, setZoneSaving] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);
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
  const canManageRoom = workspace
    ? hasPermissionForRank(workspace.roleRank, "event:update")
    : false;
  const canUploadFiles = canManageRoom;
  const savedNotes = room?.notes?.trim() ?? "";
  const notesDirty = notesDraft.trim() !== savedNotes;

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

  useEffect(() => {
    setNotesDraft(room?.notes ?? "");
    setNotesError(null);
  }, [room?.id, room?.notes]);

  useEffect(() => {
    setZoneDraft(room?.zoneId ?? "");
    setZoneError(null);
  }, [room?.id, room?.zoneId]);

  const zoneDirty = (zoneDraft || "") !== (room?.zoneId ?? "");

  const handleSaveZone = useCallback(async () => {
    if (!canManageRoom || !zoneDirty) return;
    setZoneSaving(true);
    setZoneError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) {
        setZoneError("Not signed in.");
        return;
      }
      await updateRoom(token, eventId, roomId, {
        zoneId: zoneDraft.trim() ? zoneDraft.trim() : null,
      });
      await dispatch(fetchEventsThunk(workspaceId));
    } catch (err) {
      setZoneError(apiErrorMessage(err));
    } finally {
      setZoneSaving(false);
    }
  }, [
    canManageRoom,
    dispatch,
    eventId,
    roomId,
    zoneDirty,
    zoneDraft,
    workspaceId,
  ]);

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

  const handleSaveNotes = useCallback(async () => {
    if (!canManageRoom || !notesDirty) return;
    setNotesSaving(true);
    setNotesError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) {
        setNotesError("Not signed in.");
        return;
      }
      await updateRoom(token, eventId, roomId, {
        notes: notesDraft.trim() || null,
      });
      await dispatch(fetchEventsThunk(workspaceId));
    } catch (err) {
      setNotesError(apiErrorMessage(err));
    } finally {
      setNotesSaving(false);
    }
  }, [
    canManageRoom,
    dispatch,
    eventId,
    notesDirty,
    notesDraft,
    roomId,
    workspaceId,
  ]);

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
    <EventContent title="Room" maxW="960px">
      <Text color="gray.500">{message}</Text>
    </EventContent>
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
      <EventContent title="Room" maxW="960px">
        <Text color="gray.500">Room not found.</Text>
        <BaseButton
          variety="tertiary"
          title="Back to zones"
          btnWidth="auto"
          onClick={() =>
            router.push(`/workspace/${workspaceId}/event/${eventId}/zones`)
          }
        />
      </EventContent>
    );
  }

  const roster = rosterMatchesEvent ? assignments : [];
  const roomTarget: CoverageTarget = {
    kind: "room",
    id: room.id,
    name: room.name,
  };

  return (
    <>
      <AssignCoverageModal
        isOpen={coverageTarget != null}
        target={coverageTarget}
        onClose={() => setCoverageTarget(null)}
        onAssigned={handleCoverageAssigned}
      />

      <EventContent
        title={room.name}
        maxW="960px"
        subtitle={
          <HStack flexWrap="wrap" gap={2} pt={0.5}>
            <Badge variant="outline" colorPalette="gray" size="sm">
              {event.name}
            </Badge>
            <Badge variant="outline" colorPalette="gray" size="sm">
              {zone?.name ?? "Unassigned zone"}
            </Badge>
          </HStack>
        }
        headerRight={
          <BaseButton
            variety="tertiary"
            title={zone ? "← Zone" : "← Zones"}
            btnWidth="auto"
            onClick={() =>
              router.push(
                zone
                  ? `/workspace/${workspaceId}/event/${eventId}/zones/${zone.id}`
                  : `/workspace/${workspaceId}/event/${eventId}/zones`,
              )
            }
          />
        }
      >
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
          gap={4}
          alignItems="start"
          templateColumns={{ base: "1fr", lg: "repeat(2, minmax(0, 1fr))" }}
        >
          <BaseCard title="Details" titleAlign="start" variant="outline">
            <VStack align="stretch" gap={3}>
              <DetailRow label="Room" value={room.name} />
              {canManageRoom ? (
                <VStack align="stretch" gap={1.5}>
                  <Text fontSize="xs" color="gray.500">
                    Zone
                  </Text>
                  <BaseSelect
                    aria-label="Zone"
                    value={zoneDraft}
                    onChange={setZoneDraft}
                    options={[
                      { value: "", label: "Unassigned" },
                      ...(event?.zones ?? []).map((z) => ({
                        value: z.id,
                        label: z.name,
                      })),
                    ]}
                  />
                  <HStack justify="space-between" align="center" gap={2}>
                    <Text fontSize="xs" color="gray.500">
                      {zoneDirty ? "Unsaved zone change" : "Saved"}
                    </Text>
                    <BaseButton
                      variety="tertiary"
                      title={zoneSaving ? "Saving…" : "Save zone"}
                      btnWidth="auto"
                      disabled={!zoneDirty || zoneSaving}
                      onClick={() => void handleSaveZone()}
                    />
                  </HStack>
                  {zoneError ? (
                    <Text fontSize="sm" color="red.500">
                      {zoneError}
                    </Text>
                  ) : null}
                </VStack>
              ) : (
                <DetailRow label="Zone" value={zone?.name ?? "Unassigned"} />
              )}
              <VStack align="stretch" gap={1.5} pt={1}>
                <Text fontSize="xs" color="gray.500">
                  Notes
                </Text>
                {canManageRoom ? (
                  <>
                    <Textarea
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Setup cues, access notes, known quirks…"
                      rows={4}
                      maxLength={4000}
                      bg="inputBg"
                      color="inputFg"
                      borderColor="inputBorder"
                      borderWidth="1px"
                      borderRadius="lg"
                      fontSize="sm"
                      px={3}
                      py={2}
                      resize="vertical"
                      _placeholder={{ color: "inputPlaceholder" }}
                      _focus={{
                        borderColor: "inputFocusBorder",
                        boxShadow: "inputShadow",
                      }}
                    />
                    <HStack justify="space-between" align="center" gap={2}>
                      <Text fontSize="xs" color="gray.500">
                        {notesDirty ? "Unsaved changes" : "Saved"}
                      </Text>
                      <BaseButton
                        variety="tertiary"
                        title={notesSaving ? "Saving…" : "Save notes"}
                        btnWidth="auto"
                        disabled={!notesDirty || notesSaving}
                        onClick={() => void handleSaveNotes()}
                      />
                    </HStack>
                  </>
                ) : (
                  <Text
                    fontSize="sm"
                    color={savedNotes ? "text" : "gray.500"}
                    whiteSpace="pre-wrap"
                  >
                    {savedNotes || "No notes yet."}
                  </Text>
                )}
                {notesError ? (
                  <Text fontSize="sm" color="red.500">
                    {notesError}
                  </Text>
                ) : null}
              </VStack>
            </VStack>
          </BaseCard>

          <BaseCard title="Coverage" titleAlign="start" variant="outline">
            <VStack align="stretch" gap={2}>
              <HStack justify="space-between" align="center" gap={2}>
                <Text fontSize="xs" color="gray.500">
                  Crew notified for help requests here.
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
                <VStack align="stretch" gap={1.5}>
                  {coverageRows.map((row) => {
                    const isRemoving = removingMembershipId === row.membershipId;
                    return (
                      <AdminListRow
                        key={row.id}
                        title={coverageLabel(row, roster)}
                        compact
                        rightElement={
                          <BaseButton
                            variety="tertiary"
                            title={isRemoving ? "Removing…" : "Remove"}
                            btnWidth="auto"
                            disabled={isRemoving}
                            onClick={() =>
                              void handleRemoveCoverage(row.membershipId)
                            }
                          />
                        }
                      />
                    );
                  })}
                </VStack>
              )}
            </VStack>
          </BaseCard>
        </Grid>

        <BaseCard title="Guest help link" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={3}>
            <Text fontSize="sm" color="gray.500">
              Share or print so guests can request AV help from this room.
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

        <BaseCard title="Documents" titleAlign="start" variant="outline">
          <VStack align="stretch" gap={3}>
            <Text fontSize="sm" color="gray.500">
              Schedule, reference, and other room files.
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
                <Box
                  key={category}
                  borderTopWidth={1}
                  borderColor="cardBorder"
                  pt={3}
                >
                  <HStack
                    justify="space-between"
                    align="center"
                    flexWrap="wrap"
                    gap={2}
                    mb={2}
                  >
                    <Box>
                      <Text fontSize="sm" fontWeight="600" color="text">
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
                    <VStack align="stretch" gap={1.5}>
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
                          <AdminListRow
                            key={file.id}
                            title={file.originalName}
                            subtitle={meta || null}
                            compact
                            rightElement={
                              <HStack gap={1}>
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
                            }
                          />
                        );
                      })}
                    </VStack>
                  )}
                </Box>
              );
            })}
          </VStack>
        </BaseCard>

        <Text fontSize="xs" color="gray.500">
          Physical call button — device config and sideload instructions coming
          soon.
        </Text>
      </EventContent>
    </>
  );
}
