import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, StyleSheet, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text, VStack } from "../../../components/ui/layout";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { useSelector } from "react-redux";
import { fetchAuthSession } from "aws-amplify/auth";

import type { RoomFileCategory, RootState, StoredFile } from "@av/store";
import {
  deleteRoomFile,
  fetchEventsThunk,
  hasPermissionForRank,
  listRoomFiles,
  normalizeRoomFileCategory,
  ROOM_FILE_CATEGORIES,
  roomFileCategoryHint,
  roomFileCategoryLabel,
  updateRoom,
} from "@av/store";

import { BaseBottomSheet } from "../../../components/BaseBottomSheet";
import { BaseButton } from "../../../components/BaseButton";
import { BaseCard } from "../../../components/BaseCard";
import { ListRow } from "../../../components/ListRow";
import { LoadingScreen } from "../../../components/LoadingScreen";
import { RoomCallLinkActions } from "../../../components/RoomCallLinkActions";
import { ScreenLayout } from "../../../components/ScreenLayout";
import { SwipeDeleteRow } from "../../../components/SwipeDeleteRow";
import { useThemeColors } from "../../../hooks/useThemeColors";
import AssignCoverageModal from "../zones/AssignCoverageModal";
import { CoverageList, DetailRow } from "../../event/EventUi";
import { apiErrorMessage, removingMembershipIdFor } from "../../event/eventHelpers";
import { useEventCoverage } from "../../event/useEventCoverage";
import { useEventScreenData } from "../../event/useEventScreenData";
import {
  pickAndUploadRoomDocument,
  previewRoomDocument,
  shareRoomDocument,
  type RoomDocumentSource,
} from "../../lib/roomDocuments";
import type { RoomDetailParams } from "../../navigation/types";

type RoomDetailRoute = RouteProp<{ roomDetail: RoomDetailParams }, "roomDetail">;

function documentsErrorMessage(err: unknown): string {
  const msg = apiErrorMessage(err);
  if (msg === "Could not update coverage. Try again.") {
    if (err instanceof Error && err.message) return err.message;
    return "Could not update documents. Try again.";
  }
  return msg;
}

function fileTypeIcon(
  contentType: string,
  originalName: string,
): keyof typeof Ionicons.glyphMap {
  const type = contentType.toLowerCase();
  const name = originalName.toLowerCase();
  if (type.startsWith("image/") || /\.(png|jpe?g|gif|webp|heic)$/.test(name)) {
    return "image-outline";
  }
  if (type.includes("pdf") || name.endsWith(".pdf")) {
    return "document-text-outline";
  }
  if (
    type.includes("sheet") ||
    type.includes("excel") ||
    /\.(xlsx?|csv)$/.test(name)
  ) {
    return "grid-outline";
  }
  if (
    type.includes("presentation") ||
    type.includes("powerpoint") ||
    /\.pptx?$/.test(name)
  ) {
    return "easel-outline";
  }
  return "document-outline";
}

export default function RoomDetailScreen() {
  const route = useRoute<RoomDetailRoute>();
  const { workspaceId, eventId, roomId } = route.params;
  const { muted, text, primary, surface, border } = useThemeColors();
  const [assignCoverageModalOpen, setAssignCoverageModalOpen] = useState(false);
  const [docsSheetOpen, setDocsSheetOpen] = useState(false);
  const [docsSheetCategory, setDocsSheetCategory] =
    useState<RoomFileCategory>("REFERENCE");
  const [docsSheetMode, setDocsSheetMode] = useState<"browse" | "add">("browse");
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [sharingFileId, setSharingFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [zoneSheetOpen, setZoneSheetOpen] = useState(false);
  const [zoneSaving, setZoneSaving] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);
  const filesLoadGenerationRef = useRef(0);
  const filesRoomIdRef = useRef(roomId);

  const eventsWorkspaceId = useSelector(
    (state: RootState) => state.events.workspaceId,
  );

  const {
    authStatus,
    event,
    eventsFetchStatus,
    assignments,
    rosterMatchesEvent,
    dispatch,
  } = useEventScreenData(workspaceId, eventId);

  const roleRank = useSelector((state: RootState) => {
    const ws = state.workspace.workspaces.find(
      (w) => w.workspaceId === workspaceId,
    );
    return ws?.roleRank ?? 0;
  });
  const canManageRoom = hasPermissionForRank(roleRank, "event:update");
  const canUploadFiles = canManageRoom;

  const roomNotesFromStore = useSelector((state: RootState) => {
    if (state.events.workspaceId !== workspaceId) return null;
    const evt = state.events.events.find((entry) => entry.id === eventId);
    return evt?.rooms.find((entry) => entry.id === roomId)?.notes ?? null;
  });

  const coverageScope = useMemo(
    () => ({ zoneIds: [] as string[], roomIds: [roomId] }),
    [roomId],
  );

  const {
    roomCoverage,
    coverageActionError,
    coverageLoadError,
    coverageLoading,
    loadCoverage,
    removingCoverage,
    handleCoverageAssigned,
    handleRemoveCoverage,
  } = useEventCoverage(eventId, event, coverageScope);

  useEffect(() => {
    if (filesRoomIdRef.current === roomId) return;
    filesRoomIdRef.current = roomId;
    filesLoadGenerationRef.current += 1;
    setFiles([]);
    setFilesError(null);
    setFilesLoading(true);
  }, [roomId]);

  const loadFiles = useCallback(async () => {
    const generation = ++filesLoadGenerationRef.current;
    setFilesLoading(true);
    setFilesError(null);
    try {
      const session = await fetchAuthSession();
      const token = session.tokens?.idToken?.toString();
      if (!token) {
        if (generation !== filesLoadGenerationRef.current) return;
        setFilesError("Not signed in.");
        return;
      }
      const { files: nextFiles } = await listRoomFiles(token, eventId, roomId);
      if (generation !== filesLoadGenerationRef.current) return;
      setFiles(nextFiles);
    } catch (err) {
      console.error("Failed to load room files:", err);
      if (generation !== filesLoadGenerationRef.current) return;
      setFilesError(documentsErrorMessage(err));
    } finally {
      if (generation === filesLoadGenerationRef.current) {
        setFilesLoading(false);
      }
    }
  }, [eventId, roomId]);

  useFocusEffect(
    useCallback(() => {
      if (authStatus !== "authenticated") return;
      void loadFiles();
    }, [authStatus, loadFiles]),
  );

  useEffect(() => {
    setNotesDraft(roomNotesFromStore ?? "");
    setNotesError(null);
  }, [roomId, roomNotesFromStore]);

  const savedNotes = roomNotesFromStore?.trim() ?? "";
  const notesDirty = notesDraft.trim() !== savedNotes;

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

  const handleMoveToZone = useCallback(
    async (nextZoneId: string | null) => {
      if (!canManageRoom) return;
      const current =
        event?.rooms.find((r) => r.id === roomId)?.zoneId ?? null;
      if ((nextZoneId ?? null) === current) {
        setZoneSheetOpen(false);
        return;
      }
      setZoneSaving(true);
      setZoneError(null);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) {
          setZoneError("Not signed in.");
          return;
        }
        await updateRoom(token, eventId, roomId, { zoneId: nextZoneId });
        await dispatch(fetchEventsThunk(workspaceId));
        setZoneSheetOpen(false);
      } catch (err) {
        setZoneError(apiErrorMessage(err));
      } finally {
        setZoneSaving(false);
      }
    },
    [canManageRoom, dispatch, event?.rooms, eventId, roomId, workspaceId],
  );

  const handleUpload = useCallback(
    async (source: RoomDocumentSource, category: RoomFileCategory) => {
      setFilesError(null);
      setDocsSheetMode("browse");
      // Let the sheet settle before presenting a system picker.
      await new Promise((resolve) => setTimeout(resolve, 280));
      setUploading(true);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        const uploaded = await pickAndUploadRoomDocument(
          token,
          eventId,
          roomId,
          source,
          category,
        );
        if (uploaded) await loadFiles();
      } catch (err) {
        setFilesError(documentsErrorMessage(err));
      } finally {
        setUploading(false);
      }
    },
    [eventId, loadFiles, roomId],
  );

  const openDocsCategory = useCallback((category: RoomFileCategory) => {
    setDocsSheetCategory(category);
    setDocsSheetMode("browse");
    setDocsSheetOpen(true);
  }, []);

  const handlePreview = useCallback(
    async (fileId: string) => {
      setDocsSheetOpen(false);
      setDocsSheetMode("browse");
      setFilesError(null);
      // Let the sheet dismiss before presenting Quick Look / the system viewer.
      await new Promise((resolve) => setTimeout(resolve, 300));
      setOpeningFileId(fileId);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        await previewRoomDocument(token, eventId, roomId, fileId, files);
      } catch (err) {
        setFilesError(documentsErrorMessage(err));
      } finally {
        setOpeningFileId(null);
      }
    },
    [eventId, files, roomId],
  );

  const handleShare = useCallback(
    async (file: StoredFile) => {
      setFilesError(null);
      setSharingFileId(file.id);
      try {
        const session = await fetchAuthSession();
        const token = session.tokens?.idToken?.toString();
        if (!token) return;
        await shareRoomDocument(
          token,
          eventId,
          roomId,
          file.id,
          file.originalName,
          file.contentType,
        );
      } catch (err) {
        setFilesError(documentsErrorMessage(err));
      } finally {
        setSharingFileId(null);
      }
    },
    [eventId, roomId],
  );

  const handleDelete = useCallback(
    (file: StoredFile) => {
      Alert.alert(
        "Delete document?",
        `Remove “${file.originalName}” from this room’s documents? This can’t be undone.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => {
              void (async () => {
                setFilesError(null);
                setDeletingFileId(file.id);
                try {
                  const session = await fetchAuthSession();
                  const token = session.tokens?.idToken?.toString();
                  if (!token) return;
                  await deleteRoomFile(token, eventId, roomId, file.id);
                  setFiles((prev) => prev.filter((f) => f.id !== file.id));
                } catch (err) {
                  setFilesError(documentsErrorMessage(err));
                } finally {
                  setDeletingFileId(null);
                }
              })();
            },
          },
        ],
      );
    },
    [eventId, roomId],
  );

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

  const activeDocsFiles = filesByCategory[docsSheetCategory];
  const docsBusy =
    uploading ||
    Boolean(openingFileId) ||
    Boolean(sharingFileId) ||
    Boolean(deletingFileId);

  if (authStatus === "idle" || authStatus === "loading") {
    return <LoadingScreen message="Checking session…" />;
  }

  const roomFromEvent = event?.rooms.find((r) => r.id === roomId) ?? null;
  const zoneFromEvent = roomFromEvent?.zoneId
    ? event?.zones.find((z) => z.id === roomFromEvent.zoneId)
    : null;

  const roomName = roomFromEvent?.name ?? null;
  const zoneName = zoneFromEvent?.name ?? null;

  const eventsPending =
    !event &&
    (eventsFetchStatus === "loading" ||
      eventsFetchStatus === "idle" ||
      eventsWorkspaceId !== workspaceId);

  const reloadRoom = () => {
    void dispatch(fetchEventsThunk(workspaceId));
    void loadFiles();
  };

  if (!roomName && eventsPending) {
    return <LoadingScreen message="Loading event…" />;
  }

  if (!roomName) {
    return (
      <ScreenLayout title="Room not found" maxW="720">
        <VStack space={3}>
          <Text fontSize="sm" color={muted}>
            {eventsFetchStatus === "failed"
              ? "Could not load this event yet."
              : "This room may have been removed."}
          </Text>
          <BaseButton title="Retry" onPress={reloadRoom} />
        </VStack>
      </ScreenLayout>
    );
  }

  const roster = rosterMatchesEvent ? assignments : [];
  const roomTarget = {
    kind: "room" as const,
    id: roomId,
    name: roomName,
  };
  const subtitle = [
    event?.name,
    zoneName ?? (roomFromEvent ? "Unassigned" : null),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <ScreenLayout title={roomName} subtitle={subtitle || undefined} maxW="720">
        {coverageActionError ? (
          <Text fontSize="sm" color="red.500">
            {coverageActionError}
          </Text>
        ) : null}

        {coverageLoadError ? (
          <VStack space={2}>
            <Text fontSize="sm" color="red.500">
              {coverageLoadError}
            </Text>
            <BaseButton
              title="Retry coverage"
              variety="tertiary"
              btnWidth="auto"
              onPress={() => void loadCoverage()}
            />
          </VStack>
        ) : null}

        <BaseCard title="Room details" titleAlign="start" variant="outline">
          <VStack space={3}>
            <DetailRow label="Room name" value={roomName} />
            <VStack space={2}>
              <DetailRow label="Zone" value={zoneName ?? "Unassigned"} />
              {canManageRoom ? (
                <BaseButton
                  title={zoneSaving ? "Moving…" : "Change zone"}
                  variety="secondary"
                  btnWidth="auto"
                  isDisabled={zoneSaving}
                  onPress={() => setZoneSheetOpen(true)}
                />
              ) : null}
              {zoneError ? (
                <Text fontSize="sm" color="red.500">
                  {zoneError}
                </Text>
              ) : null}
            </VStack>
            <VStack space={2}>
              <Text fontSize="xs" color={muted}>
                Notes
              </Text>
              {canManageRoom ? (
                <>
                  <TextInput
                    value={notesDraft}
                    onChangeText={setNotesDraft}
                    placeholder="Setup cues, access notes, known quirks…"
                    placeholderTextColor={muted}
                    multiline
                    textAlignVertical="top"
                    maxLength={4000}
                    style={[
                      notesStyles.input,
                      {
                        backgroundColor: surface,
                        borderColor: border,
                        color: text,
                      },
                    ]}
                  />
                  <BaseButton
                    title={notesSaving ? "Saving…" : "Save notes"}
                    variety="tertiary"
                    btnWidth="auto"
                    isDisabled={!notesDirty || notesSaving}
                    onPress={() => void handleSaveNotes()}
                  />
                </>
              ) : (
                <Text fontSize="sm" color={savedNotes ? text : muted}>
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

        {roomFromEvent?.callToken ? (
          <BaseCard title="Guest help link" titleAlign="start" variant="outline">
            <RoomCallLinkActions
              roomName={roomName}
              callToken={roomFromEvent.callToken}
              eventName={event?.name ?? "Event"}
              zoneName={zoneName ?? undefined}
            />
          </BaseCard>
        ) : null}

        <BaseCard title="Documents" titleAlign="start" variant="outline">
          <VStack space={3}>
            <Text fontSize="sm" color={muted}>
              Schedule, reference, and other room files.
            </Text>

            {filesError ? (
              <VStack space={2}>
                <Text fontSize="sm" color="red.500">
                  {filesError}
                </Text>
                <BaseButton
                  title="Retry"
                  variety="tertiary"
                  btnWidth="auto"
                  onPress={() => void loadFiles()}
                />
              </VStack>
            ) : null}

            <BaseButton
              title={
                filesLoading
                  ? "Loading…"
                  : files.length > 0
                    ? `Browse documents (${files.length})`
                    : "Browse documents"
              }
              variety="tertiary"
              btnWidth="auto"
              isDisabled={filesLoading}
              onPress={() => openDocsCategory("REFERENCE")}
            />
          </VStack>
        </BaseCard>

        <BaseCard variant="outline">
          {coverageLoading && (roomCoverage[roomId] ?? []).length === 0 ? (
            <VStack space={2}>
              <Text fontSize="sm" fontWeight="semibold" color={text}>
                Room coverage
              </Text>
              <Text fontSize="sm" color={muted}>
                Loading coverage…
              </Text>
            </VStack>
          ) : (
            <CoverageList
              rows={roomCoverage[roomId] ?? []}
              roster={roster}
              label="Room coverage"
              onAdd={() => setAssignCoverageModalOpen(true)}
              onRemove={(membershipId) =>
                void handleRemoveCoverage(roomTarget, membershipId)
              }
              removingMembershipId={removingMembershipIdFor(
                removingCoverage,
                "room",
                roomId,
              )}
            />
          )}
        </BaseCard>
      </ScreenLayout>

      <AssignCoverageModal
        isOpen={assignCoverageModalOpen}
        eventId={eventId}
        target={roomTarget}
        onClose={() => setAssignCoverageModalOpen(false)}
        onAssigned={handleCoverageAssigned}
      />

      <BaseBottomSheet
        isOpen={docsSheetOpen}
        onClose={() => {
          setDocsSheetOpen(false);
          setDocsSheetMode("browse");
        }}
        title={
          docsSheetMode === "add"
            ? `Add to ${roomFileCategoryLabel(docsSheetCategory)}`
            : "Documents"
        }
        subtitle={roomFileCategoryHint(docsSheetCategory)}
        showCancel={false}
        segments={
          docsSheetMode === "browse"
            ? ROOM_FILE_CATEGORIES.map((category) => ({
                key: category,
                label: roomFileCategoryLabel(category),
              }))
            : undefined
        }
        selectedSegment={docsSheetCategory}
        onSegmentChange={(key) =>
          setDocsSheetCategory(normalizeRoomFileCategory(key))
        }
        variant={docsSheetMode === "add" ? "chooser" : "menu"}
        items={
          docsSheetMode === "add"
            ? [
                {
                  key: "camera",
                  label: "Take photo",
                  subtitle: "Capture a page or diagram",
                  icon: "camera-outline",
                  isDisabled: docsBusy,
                  onPress: () =>
                    void handleUpload("camera", docsSheetCategory),
                },
                {
                  key: "library",
                  label: "Photo library",
                  subtitle: "Choose an existing image",
                  icon: "images-outline",
                  isDisabled: docsBusy,
                  onPress: () =>
                    void handleUpload("library", docsSheetCategory),
                },
                {
                  key: "files",
                  label: "Browse files",
                  subtitle: "PDF, Office, or other docs",
                  icon: "folder-outline",
                  isDisabled: docsBusy,
                  onPress: () =>
                    void handleUpload("files", docsSheetCategory),
                },
              ]
            : undefined
        }
        closeOnItemPress={false}
        footer={
          canUploadFiles ? (
            <BaseButton
              title={
                docsSheetMode === "add"
                  ? "Back to files"
                  : uploading
                    ? "Uploading…"
                    : "Add file"
              }
              variety={docsSheetMode === "add" ? "secondary" : "primary"}
              isDisabled={docsBusy && docsSheetMode === "browse"}
              onPress={() =>
                setDocsSheetMode((mode) =>
                  mode === "add" ? "browse" : "add",
                )
              }
            />
          ) : undefined
        }
      >
        {docsSheetMode === "browse" ? (
          <VStack space={2}>
            <Text fontSize="xs" color={muted}>
              Tap to view · long-press to share
              {canUploadFiles ? " · swipe left to delete" : ""}
            </Text>
            {!filesLoading && activeDocsFiles.length === 0 ? (
              <Text fontSize="sm" color={muted}>
                {docsSheetCategory === "SCHEDULE"
                  ? "No schedule yet. Upload a day sheet or agenda photo when ready."
                  : "Nothing here yet."}
              </Text>
            ) : null}
            {activeDocsFiles.map((file) => {
              const isOpening = openingFileId === file.id;
              const isSharing = sharingFileId === file.id;
              const isDeleting = deletingFileId === file.id;
              const rowBusy = isOpening || isSharing || isDeleting;
              const icon = fileTypeIcon(file.contentType, file.originalName);

              const row = (
                <ListRow
                  compact
                  variant="solid"
                  title={file.originalName}
                  dimmed={rowBusy}
                  leftElement={
                    <Ionicons name={icon} size={22} color={primary} />
                  }
                  onPress={
                    docsBusy ? undefined : () => void handlePreview(file.id)
                  }
                  onLongPress={
                    docsBusy ? undefined : () => void handleShare(file)
                  }
                />
              );

              if (!canUploadFiles) {
                return <React.Fragment key={file.id}>{row}</React.Fragment>;
              }

              return (
                <SwipeDeleteRow
                  key={file.id}
                  disabled={docsBusy}
                  onDelete={() => handleDelete(file)}
                >
                  {row}
                </SwipeDeleteRow>
              );
            })}
          </VStack>
        ) : null}
      </BaseBottomSheet>

      <BaseBottomSheet
        isOpen={zoneSheetOpen}
        onClose={() => setZoneSheetOpen(false)}
        title="Move to zone"
        subtitle={roomName ?? undefined}
        variant="options"
        items={[
          {
            key: "unassigned",
            label: "Unassigned",
            selected: !roomFromEvent?.zoneId,
            isDisabled: zoneSaving,
            onPress: () => void handleMoveToZone(null),
          },
          ...(event?.zones ?? []).map((z) => ({
            key: z.id,
            label: z.name,
            selected: roomFromEvent?.zoneId === z.id,
            isDisabled: zoneSaving,
            onPress: () => void handleMoveToZone(z.id),
          })),
        ]}
      />
    </>
  );
}

const notesStyles = StyleSheet.create({
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 20,
  },
});
