import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { HStack, Text, VStack } from "../../../components/ui/layout";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { useSelector } from "react-redux";
import { fetchAuthSession } from "aws-amplify/auth";

import type { RootState, StoredFile } from "@av/store";
import {
  deleteRoomFile,
  fetchEventsThunk,
  hasPermissionForRank,
  listRoomFiles,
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
  const { muted, text, primary } = useThemeColors();
  const [assignCoverageModalOpen, setAssignCoverageModalOpen] = useState(false);
  const [docsMenuOpen, setDocsMenuOpen] = useState(false);
  const [docsSheetOpen, setDocsSheetOpen] = useState(false);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [sharingFileId, setSharingFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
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
  const canUploadFiles = hasPermissionForRank(roleRank, "event:update");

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

  const handleUpload = useCallback(
    async (source: RoomDocumentSource) => {
      setDocsMenuOpen(false);
      setDocsSheetOpen(false);
      setFilesError(null);
      // Let the action sheet finish dismissing before presenting a system picker.
      await new Promise((resolve) => setTimeout(resolve, 300));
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

  const handlePreview = useCallback(
    async (fileId: string) => {
      setDocsSheetOpen(false);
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
        `Remove “${file.originalName}” from this room packet? This can’t be undone.`,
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

  const documentsSummary = useMemo(() => {
    if (filesLoading && files.length === 0) return "Loading documents…";
    if (files.length === 0) return "No documents yet.";
    return `${files.length} file${files.length === 1 ? "" : "s"} in this room packet.`;
  }, [files.length, filesLoading]);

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
            <DetailRow label="Zone" value={zoneName ?? "Unassigned"} />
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

        <BaseCard
          title="Documents & schematics"
          titleAlign="start"
          variant="outline"
        >
          <VStack space={3}>
            <Text fontSize="sm" color={muted}>
              Floor plans, rack diagrams, and other reference files for this
              room. Open the packet to browse or preview files in-app.
            </Text>

            <Text fontSize="sm" color={text}>
              {documentsSummary}
              {files.length === 0 && canUploadFiles && !filesLoading
                ? " Upload a file to get started."
                : ""}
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

            {files.length > 0 || canUploadFiles ? (
              <BaseButton
                title={
                  uploading
                    ? "Uploading…"
                    : openingFileId
                      ? "Opening…"
                      : files.length > 0
                        ? `Documents (${files.length})`
                        : "Documents"
                }
                variety="tertiary"
                btnWidth="auto"
                isDisabled={uploading || Boolean(openingFileId)}
                onPress={() => setDocsMenuOpen(true)}
              />
            ) : null}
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
        isOpen={docsMenuOpen}
        onClose={() => setDocsMenuOpen(false)}
        title="Documents"
        subtitle="Room packet and uploads"
        items={[
          ...(files.length > 0
            ? [
                {
                  key: "packet",
                  label: `View packet (${files.length})`,
                  isDisabled: uploading || Boolean(openingFileId),
                  onPress: () => {
                    setTimeout(() => setDocsSheetOpen(true), 250);
                  },
                },
              ]
            : []),
          ...(canUploadFiles
            ? [
                {
                  key: "camera",
                  label: "Take photo",
                  isDisabled: uploading,
                  onPress: () => {
                    void handleUpload("camera");
                  },
                },
                {
                  key: "library",
                  label: "Photo library",
                  isDisabled: uploading,
                  onPress: () => {
                    void handleUpload("library");
                  },
                },
                {
                  key: "files",
                  label: "Browse files",
                  isDisabled: uploading,
                  onPress: () => {
                    void handleUpload("files");
                  },
                },
              ]
            : []),
        ]}
      />

      <BaseBottomSheet
        isOpen={docsSheetOpen}
        onClose={() => setDocsSheetOpen(false)}
        title={`Room packet · ${files.length}`}
        showCancel
        cancelLabel="Close"
      >
        <ScrollView
          style={{ width: "100%", maxHeight: 420 }}
          contentContainerStyle={{ paddingBottom: 8 }}
        >
          <VStack space={2} px={4} pb={2}>
            <Text fontSize="xs" color={muted} textAlign="center">
              Tap to view · long-press to share
              {canUploadFiles ? " · swipe left to delete" : ""}
            </Text>
            {canUploadFiles ? (
              <HStack space={2} flexWrap="wrap" justifyContent="center">
                <BaseButton
                  title={uploading ? "Uploading…" : "Take photo"}
                  variety="tertiary"
                  btnWidth="auto"
                  isDisabled={
                    uploading ||
                    Boolean(openingFileId) ||
                    Boolean(sharingFileId) ||
                    Boolean(deletingFileId)
                  }
                  onPress={() => void handleUpload("camera")}
                />
                <BaseButton
                  title="Photo library"
                  variety="tertiary"
                  btnWidth="auto"
                  isDisabled={
                    uploading ||
                    Boolean(openingFileId) ||
                    Boolean(sharingFileId) ||
                    Boolean(deletingFileId)
                  }
                  onPress={() => void handleUpload("library")}
                />
              </HStack>
            ) : null}
            {files.map((file) => {
              const isOpening = openingFileId === file.id;
              const isSharing = sharingFileId === file.id;
              const isDeleting = deletingFileId === file.id;
              const rowBusy = isOpening || isSharing || isDeleting;
              const anyBusy =
                Boolean(openingFileId) ||
                Boolean(sharingFileId) ||
                Boolean(deletingFileId);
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
                    anyBusy ? undefined : () => void handlePreview(file.id)
                  }
                  onLongPress={
                    anyBusy ? undefined : () => void handleShare(file)
                  }
                />
              );

              if (!canUploadFiles) {
                return <React.Fragment key={file.id}>{row}</React.Fragment>;
              }

              return (
                <SwipeDeleteRow
                  key={file.id}
                  disabled={anyBusy}
                  onDelete={() => handleDelete(file)}
                >
                  {row}
                </SwipeDeleteRow>
              );
            })}
          </VStack>
        </ScrollView>
      </BaseBottomSheet>
    </>
  );
}
