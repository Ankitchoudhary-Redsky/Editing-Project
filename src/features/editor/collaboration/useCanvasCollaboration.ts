import {
  classRegistry,
  FabricImage,
  type Canvas,
  type FabricObject,
} from "fabric";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import {
  assertCanvasDocumentsAvailable,
  createBlankCanvasDocument,
  createCanvasDocument,
  deleteCanvasDocument,
  deleteCanvasWorkspace,
  getPagePreviewUrls,
  groupCanvasDocumentsByWorkspace,
  getCanvasWorkspaceName,
  listCanvasLibrarySnapshot,
  listOriginalImagesFromStorage,
  openCanvasDocument,
  replaceCanvasDocument,
  renameCanvasWorkspace,
  saveCanvasDocument,
  saveCanvasWorkspacePageOrder,
  type CanvasDocument,
  type CanvasDocumentSaveResult,
  type CanvasDocumentState,
  type CanvasLibraryItem,
  type CanvasWorkspaceLibraryItem,
} from "./canvasDocumentService";
import { getCanvasAssetUrl, uploadCanvasAsset } from "./canvasStorageService";
import { preparePageDocumentScene } from "./pageDocumentState";
import { markPageDocumentDeleted } from "../operations/projectStorage";
import { restartAnimatedStickers } from "../operations/animatedStickerPlayback";
import {
  joinDocumentRoom,
  joinWorkspaceRoom,
  leaveDocumentRoom,
  leaveWorkspaceRoom,
  notifyCanvasDocumentReplaced,
  publishWorkspacePageAdded,
  publishWorkspacePageDeleted,
  publishWorkspacePageChanged,
  publishWorkspacePageOrder,
  sendCanvasOperation,
  type CanvasOperation,
} from "./canvasRealtimeService";
import { getGuestClientId, getSocketClient } from "./socketClient";
import { isSupabaseConfigured } from "./supabaseClient";
import {
  EDITOR_OBJECT_SERIALIZED_PROPERTIES,
  hasCanvasDocument,
} from "../model/constants";
import type { PersistedEditorPages } from "../model/types";

type SaveStatus = "local" | "saved" | "saving" | "unsaved" | "error";
type ConnectionStatus = "offline" | "connecting" | "connected" | "disconnected";
type ObjectClock = { timestamp: string; clientId: string };
const WORKSPACE_CACHE_KEY = "estudio-canvas-workspace-v1";
const WORKSPACE_PARENT_CACHE_KEY = "estudio-canvas-workspaces-v1";
const CURRENT_WORKSPACE_KEY = "estudio-current-workspace-v1";
const COLLABORATION_OBJECT_PROPERTIES = [
  ...EDITOR_OBJECT_SERIALIZED_PROPERTIES,
  "collabId",
  "collabUpdatedAt",
  "collabUpdatedBy",
] as const;

function readCurrentWorkspaceId() {
  try {
    return sessionStorage.getItem(CURRENT_WORKSPACE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeCurrentWorkspaceId(workspaceId: string) {
  try {
    if (workspaceId) sessionStorage.setItem(CURRENT_WORKSPACE_KEY, workspaceId);
    else sessionStorage.removeItem(CURRENT_WORKSPACE_KEY);
  } catch {
    // Keep using the in-memory workspace when browser storage is unavailable.
  }
}


function readWorkspaceCache(): CanvasLibraryItem[] {
  try {
    const stored = localStorage.getItem(WORKSPACE_CACHE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter(
      (item): item is CanvasLibraryItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        (item.workspace_id === undefined || typeof item.workspace_id === "string") &&
        typeof item.name === "string" &&
        typeof item.storage_path === "string" &&
        typeof item.storage_bucket === "string" &&
        typeof item.imageUrl === "string",
    );
      return groupCanvasDocumentsByWorkspace(items);
  } catch {
    return [];
  }
}

function readWorkspaceParentCache(): CanvasWorkspaceLibraryItem[] {
  try {
    const stored = localStorage.getItem(WORKSPACE_PARENT_CACHE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CanvasWorkspaceLibraryItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.firstPageDocumentId === "string" &&
        typeof item.imageUrl === "string" &&
        Array.isArray(item.pages),
    );
  } catch {
    return [];
  }
}

type UseCanvasCollaborationOptions = {
  canvasRef: MutableRefObject<Canvas | null>;
  fabricCanvas: Canvas | null;
  imageObjectRef: MutableRefObject<FabricObject | null>;
  imageSourceRef: MutableRefObject<string>;
  suppressHistoryRef: MutableRefObject<boolean>;
  historyVersion: number;
  pagesVersion: number;
  userEditedBeforeDraftLoadRef: MutableRefObject<boolean>;
  setDimensions: (dimensions: { width: number; height: number }) => void;
  resizeDisplay: () => void;
  setImageThumbnail: (thumbnail: string) => void;
  setHasDocument: (hasDocument: boolean) => void;
  setHasImage: (hasImage: boolean) => void;
  setProjectName: (name: string) => void;
  syncObjects: () => void;
  initializeHistory: (canvas: Canvas) => void;
  setNotice: (notice: string) => void;
  getPersistedPages: () => PersistedEditorPages;
  restorePersistedPages: (pages?: PersistedEditorPages) => void;
};

function objectId(object: FabricObject) {
  return object.get("collabId") as string | undefined;
}

function compareClock(left: ObjectClock, right: ObjectClock) {
  const timeDifference =
    Date.parse(left.timestamp) - Date.parse(right.timestamp);
  if (timeDifference !== 0) return timeDifference;
  return left.clientId.localeCompare(right.clientId);
}

function readSceneObjects(scene: Record<string, unknown>) {
  return Array.isArray(scene.objects)
    ? scene.objects.filter(
        (object): object is Record<string, unknown> =>
          Boolean(object) && typeof object === "object",
      )
    : [];
}

function removeDeletedObjectsFromActivePage(
  pages: PersistedEditorPages | undefined,
  deletedObjectIds: Set<string>,
  deletedImageSource: string,
) {
  if (!pages || deletedObjectIds.size === 0) return pages;

  const activePage = pages.activeId === null
    ? undefined
    : pages.items.find((page) => page.id === pages.activeId);
  const snapshot = pages.activeId === null
    ? pages.pageOneSnapshot
    : activePage?.snapshot;
  if (!snapshot) return pages;
  const deletedImageSources = new Set([
    deletedImageSource,
    pages.activeId === null ? pages.pageOneImageSource : activePage?.imageSource,
    activePage?.imageUrl,
  ].filter((source): source is string => Boolean(source)));

  try {
    const parsed = JSON.parse(snapshot) as {
      scene?: Record<string, unknown> & { objects?: unknown[] };
    };
    if (!parsed.scene || !Array.isArray(parsed.scene.objects)) return pages;
    const originalObjects = parsed.scene.objects;
    parsed.scene.objects = originalObjects.filter((value) => {
      if (!value || typeof value !== "object") return true;
      const object = value as Record<string, unknown>;
      if (
        typeof object.collabId === "string" &&
        deletedObjectIds.has(object.collabId)
      ) return false;
      return !(typeof object.src === "string" && deletedImageSources.has(object.src));
    });
    if (parsed.scene.objects.length === originalObjects.length) return pages;
    if (parsed.scene.objects.length === 0 && !parsed.scene.backgroundImage) {
      parsed.scene.background = "#ffffff";
    }
    const nextSnapshot = JSON.stringify(parsed);
    if (pages.activeId === null) {
      return {
        ...pages,
        pageOneSnapshot: nextSnapshot,
        pageOneImageSource: "",
        pageOnePreview: "",
      };
    }
    return {
      ...pages,
      items: pages.items.map((page) => page.id === pages.activeId
        ? {
            ...page,
            snapshot: nextSnapshot,
            imageSource: "",
            imageUrl: undefined,
            preview: "",
          }
        : page),
    };
  } catch {
    return pages;
  }
}

function serializedObject(object: FabricObject) {
  return JSON.stringify(object.toObject([...COLLABORATION_OBJECT_PROPERTIES]));
}

function serializedCanvasProperties(canvas: Canvas) {
  const scene = canvas.toObject([
    ...COLLABORATION_OBJECT_PROPERTIES,
  ]) as Record<string, unknown>;
  return JSON.stringify({ ...scene, objects: [] });
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

function isVersionConflict(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const details = error as { code?: unknown; message?: unknown };
  return (
    details.code === "40001" ||
    (typeof details.message === "string" &&
      /canvas_document_version_conflict|version changed/i.test(details.message))
  );
}

function mergeDocumentStates(
  current: CanvasDocumentState,
  incoming: CanvasDocumentState,
): CanvasDocumentState {
  const objects = new Map<string, Record<string, unknown>>();
  const clocks = new Map<string, ObjectClock>();
  const tombstones = new Map<string, ObjectClock>();

  for (const tombstone of [...current.tombstones, ...incoming.tombstones]) {
    const previous = tombstones.get(tombstone.objectId);
    const candidate = {
      timestamp: tombstone.timestamp,
      clientId: tombstone.clientId,
    };
    if (!previous || compareClock(candidate, previous) > 0)
      tombstones.set(tombstone.objectId, candidate);
  }

  for (const state of [current, incoming]) {
    for (const object of readSceneObjects(state.scene)) {
      const id = object.collabId;
      if (typeof id !== "string") continue;
      const candidate = {
        timestamp:
          typeof object.collabUpdatedAt === "string"
            ? object.collabUpdatedAt
            : "1970-01-01T00:00:00.000Z",
        clientId:
          typeof object.collabUpdatedBy === "string"
            ? object.collabUpdatedBy
            : "",
      };
      const previous = clocks.get(id);
      if (!previous || compareClock(candidate, previous) > 0) {
        clocks.set(id, candidate);
        objects.set(id, object);
      }
    }
  }

  for (const [id, tombstone] of tombstones) {
    const objectClock = clocks.get(id);
    if (!objectClock || compareClock(tombstone, objectClock) >= 0)
      objects.delete(id);
  }

  const source = incoming.scene;
  return {
    width: incoming.width,
    height: incoming.height,
    originalImageObjectId:
      typeof incoming.originalImageObjectId === "string"
        ? incoming.originalImageObjectId
        : current.originalImageObjectId,
    tombstones: [...tombstones].map(([id, clock]) => ({
      objectId: id,
      ...clock,
    })),
    scene: {
      ...source,
      objects: [...objects.values()],
    },
    pages: incoming.pages ?? current.pages,
  };
}

export function useCanvasCollaboration({
  canvasRef,
  fabricCanvas,
  imageObjectRef,
  imageSourceRef,
  suppressHistoryRef,
  historyVersion,
  pagesVersion,
  userEditedBeforeDraftLoadRef,
  setDimensions,
  resizeDisplay,
  setImageThumbnail,
  setHasDocument,
  setHasImage,
  setProjectName,
  syncObjects,
  initializeHistory,
  setNotice,
  getPersistedPages,
  restorePersistedPages,
}: UseCanvasCollaborationOptions) {
  const [documentId, setDocumentId] = useState("");
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("offline");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("local");
  const [activeUsers, setActiveUsers] = useState(0);
  const [loading, setLoading] = useState(false);
  const [openingDocumentId, setOpeningDocumentId] = useState("");
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [storageOnlyActive, setStorageOnlyActive] = useState(false);
  const [libraryItems, setLibraryItems] =
    useState<CanvasLibraryItem[]>(readWorkspaceCache);
  const [workspaceItems, setWorkspaceItems] =
    useState<CanvasWorkspaceLibraryItem[]>(readWorkspaceParentCache);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const libraryRequestRef = useRef<Promise<void> | null>(null);
  const libraryLoadedAtRef = useRef(0);
  const storageFallbackRef = useRef(false);
  const autoOpenedDocumentIdRef = useRef("");
  const openRequestRef = useRef(0);
  const openDocumentQueueRef = useRef(Promise.resolve());
  const documentIdRef = useRef("");
  const storageOnlySessionRef = useRef(false);
  const documentRef = useRef<CanvasDocument | null>(null);
  const workspaceIdRef = useRef(readCurrentWorkspaceId());
  const joinedWorkspaceIdRef = useRef("");
  const workspaceDocumentIdRef = useRef("");
  const versionRef = useRef(0);
  const originalImageIdRef = useRef("");
  const originalImageUrlRef = useRef("");
  const remoteDepthRef = useRef(0);
  const pageActivationInProgressRef = useRef(false);
  const operationIdsRef = useRef(new Set<string>());
  const objectClocksRef = useRef(new Map<string, ObjectClock>());
  const objectBaselineRef = useRef(
    new Map<string, { serialized: string; stackIndex: number }>(),
  );
  const canvasPropertiesBaselineRef = useRef("");
  const canvasDimensionsBaselineRef = useRef({ width: 0, height: 0 });
  const processedHistoryVersionRef = useRef(historyVersion);
  const processedPagesVersionRef = useRef(pagesVersion);
  const tombstonesRef = useRef(new Map<string, ObjectClock>());
  const assetUrlPromisesRef = useRef(new Map<string, Promise<string>>());
  const assetSourcesRef = useRef(
    new Map<string, { source: string; url: Promise<string> }>(),
  );
  const pendingOperationsRef = useRef<CanvasOperation[]>([]);
  const deferredRemoteOperationsRef = useRef<CanvasOperation[]>([]);
  const movementPublishTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const syncCanvasDiffRef = useRef<() => void>(() => {});
  const dirtyRef = useRef(false);
  const dirtyRevisionRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const saveRetryDelayRef = useRef(30_000);
  const saveInFlightRef = useRef(false);
  const saveAgainRef = useRef(false);
  const saveWaitersRef = useRef<Array<() => void>>([]);
  const persistDocumentRef = useRef<() => Promise<void>>(async () => {});
  const scheduleSaveRef = useRef<(delay?: number) => void>(() => {});
  const socket = getSocketClient();
  const [clientId] = useState(getGuestClientId);

  const refreshLibrary = useCallback(async (force = false) => {
    console.log("Refreshing library...");
    if (storageFallbackRef.current && !force) return;
    if (libraryRequestRef.current) return libraryRequestRef.current;
    if (!force && Date.now() - libraryLoadedAtRef.current < 30_000) return;
    if (!isSupabaseConfigured) {
      setLibraryItems([]);
      setWorkspaceItems([]);
      setLibraryError("Configure Supabase to browse saved images.");
      return;
    }
    setLibraryLoading(true);
    setLibraryError("");
    const request = (async () => {
      try {
        const { items, workspaces } = await listCanvasLibrarySnapshot();
        storageFallbackRef.current = false;
        setLibraryItems(items);
        setWorkspaceItems(Array.isArray(workspaces) ? workspaces : []);
        setLibraryError("");
      } catch (databaseError) {
        const cachedItems = readWorkspaceCache();
        const cachedWorkspaces = readWorkspaceParentCache();
        if (cachedItems.length > 0 || cachedWorkspaces.length > 0) {
          storageFallbackRef.current = true;
          setLibraryItems(cachedItems);
          setWorkspaceItems(cachedWorkspaces);
          setLibraryError(
            "Database is unavailable. Showing the last cached Workspace list.",
          );
          return;
        }

        try {
          const storageItems = await listOriginalImagesFromStorage();
          storageFallbackRef.current = true;
          if (storageItems.length > 0) {
            setLibraryItems(storageItems);
            console.log("Recovered items from storage:", storageItems);
            setLibraryError(
              "Database is unavailable. Showing original images from Storage; saved edits cannot be loaded until the database recovers.",
            );
          } else {
            setLibraryError(
              errorMessage(databaseError, "Saved images could not be loaded."),
            );
          }
        } catch {
          storageFallbackRef.current = true;
          setLibraryError(
            errorMessage(databaseError, "Saved images could not be loaded."),
          );
        }
      } finally {
        libraryLoadedAtRef.current = Date.now();
        setLibraryLoading(false);
        libraryRequestRef.current = null;
      }
    })();
    libraryRequestRef.current = request;
    return request;
  }, []);

  const openWorkspace = useCallback(() => {
    setWorkspaceOpen(true);
    if (!storageFallbackRef.current) void refreshLibrary();
  }, [refreshLibrary]);

  const deleteDocument = useCallback(async (documentId: string) => {
    await deleteCanvasWorkspace(documentId);
    await refreshLibrary(true);
  }, [refreshLibrary]);

  const renameWorkspace = useCallback(async (name: string) => {
    const workspaceId = workspaceIdRef.current;
    const normalizedName = name.trim();
    if (
      !normalizedName ||
      !workspaceId ||
      !isSupabaseConfigured ||
      storageOnlySessionRef.current
    ) return;

    await renameCanvasWorkspace(workspaceId, normalizedName);
    if (documentRef.current)
      documentRef.current = { ...documentRef.current, name: normalizedName };
    setLibraryItems((items) => items.map((item) =>
      item.workspace_id === workspaceId
        ? { ...item, name: normalizedName }
        : item,
    ));
    setWorkspaceItems((items) => items.map((item) =>
      item.id === workspaceId
        ? { ...item, name: normalizedName }
        : item,
    ));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify(libraryItems));
    } catch {
      // Workspace remains available from Supabase if browser storage is full.
    }
  }, [libraryItems]);

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_PARENT_CACHE_KEY, JSON.stringify(workspaceItems));
    } catch {
      // Workspace entries remain available from Supabase if browser storage is full.
    }
  }, [workspaceItems]);

  const rememberOperation = useCallback((operationId: string) => {
    const ids = operationIdsRef.current;
    if (ids.has(operationId)) return false;
    ids.add(operationId);
    if (ids.size > 10_000) ids.delete(ids.values().next().value as string);
    return true;
  }, []);

  const externalizeObject = useCallback(
    async (
      object: Record<string, unknown>,
      id: string,
      documentId = documentIdRef.current,
      allowAssetUpload = true,
    ) => {
      let externalizedObject = object;
      const stickerAnimationUrl = object.stickerAnimationUrl;
      if (
        typeof stickerAnimationUrl === "string" &&
        stickerAnimationUrl.startsWith("data:")
      ) {
        const blob = await fetch(stickerAnimationUrl).then((response) => response.blob());
        const bytes = await blob.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        const assetRevision = [...digest]
          .map((value) => value.toString(16).padStart(2, "0"))
          .join("");
        const assetKey = `${documentId}:${assetRevision}`;
        let upload = assetUrlPromisesRef.current.get(assetKey);
        if (!upload) {
          if (!allowAssetUpload) return externalizedObject;
          upload = uploadCanvasAsset(documentId, blob, assetRevision);
          assetUrlPromisesRef.current.set(assetKey, upload);
          void upload.catch(() => assetUrlPromisesRef.current.delete(assetKey));
        }
        externalizedObject = {
          ...object,
          stickerAnimationUrl: await upload,
        };
      }
      if (
        typeof object.src !== "string" ||
        !object.src.startsWith("data:image/")
      )
        return externalizedObject;
      if (id === originalImageIdRef.current) {
        if (object.src === imageSourceRef.current) {
          return originalImageUrlRef.current
            ? {
                ...externalizedObject,
                src: originalImageUrlRef.current,
                crossOrigin: "anonymous",
              }
            : externalizedObject;
        }
      }

      const sourceCacheKey = `${documentId}:${id}`;
      const cachedSource = assetSourcesRef.current.get(sourceCacheKey);
      if (cachedSource?.source === object.src) {
        const src = await cachedSource.url;
        return { ...externalizedObject, src, crossOrigin: "anonymous" };
      }
      if (!allowAssetUpload) return externalizedObject;

      const blob = await fetch(object.src).then((response) => response.blob());
      const bytes = await blob.arrayBuffer();
      const digest = new Uint8Array(
        await crypto.subtle.digest("SHA-256", bytes),
      );
      const assetRevision = [...digest]
        .map((value) => value.toString(16).padStart(2, "0"))
        .join("");
      const assetKey = `${documentId}:${assetRevision}`;
      let upload = assetUrlPromisesRef.current.get(assetKey);
      if (!upload) {
        upload = uploadCanvasAsset(documentId, blob, assetRevision);
        assetUrlPromisesRef.current.set(assetKey, upload);
        void upload.catch(() => {
          assetUrlPromisesRef.current.delete(assetKey);
          if (assetSourcesRef.current.get(sourceCacheKey)?.url === upload) {
            assetSourcesRef.current.delete(sourceCacheKey);
          }
        });
      }
      assetSourcesRef.current.set(sourceCacheKey, {
        source: object.src,
        url: upload,
      });
      const src = await upload;
      return { ...externalizedObject, src, crossOrigin: "anonymous" };
    },
    [imageSourceRef],
  );

  const serializeState = useCallback(async (): Promise<CanvasDocumentState> => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("The canvas is not ready to save.");
    const scene = structuredClone(
      canvas.toObject([...COLLABORATION_OBJECT_PROPERTIES]),
    ) as Record<string, unknown>;
    const objects = await Promise.all(
      readSceneObjects(scene).map(async (object) => {
        const id = object.collabId;
        return typeof id === "string" ? externalizeObject(object, id) : object;
      }),
    );
    scene.objects = objects;
    return {
      width: canvas.getWidth(),
      height: canvas.getHeight(),
      scene,
      originalImageObjectId: originalImageIdRef.current,
      tombstones: [...tombstonesRef.current].map(([id, clock]) => ({
        objectId: id,
        ...clock,
      })),
      pages: getPersistedPages(),
    };
  }, [canvasRef, externalizeObject, getPersistedPages]);

  const applyScene = useCallback(
    async (state: CanvasDocumentState, imageUrl?: string, restorePages = true) => {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("The canvas is not ready.");
      const scene = structuredClone(state.scene);
      const deletedObjectIds = new Set(
        state.tombstones.map((tombstone) => tombstone.objectId),
      );
      const originalImageWasDeleted = Boolean(
        state.originalImageObjectId &&
        deletedObjectIds.has(state.originalImageObjectId),
      );
      scene.objects = readSceneObjects(scene).filter((object) =>
        typeof object.collabId !== "string" ||
        !deletedObjectIds.has(object.collabId),
      );
      const restoredPages = removeDeletedObjectsFromActivePage(
        state.pages,
        deletedObjectIds,
        originalImageWasDeleted ? imageUrl ?? "" : "",
      );
      for (const object of readSceneObjects(scene)) {
        if (
          object.collabId === state.originalImageObjectId &&
          imageUrl &&
          (typeof object.src !== "string" || !object.src.trim())
        ) {
          object.src = imageUrl;
          object.crossOrigin = "anonymous";
        }
      }
      remoteDepthRef.current += 1;
      suppressHistoryRef.current = true;
      try {
        canvas.setDimensions({ width: state.width, height: state.height });
        await canvas.loadFromJSON(scene);
        if (restorePages) restorePersistedPages(restoredPages);
        let originalImage = canvas
          .getObjects()
          .find(
            (object) =>
              object.get("collabId") === state.originalImageObjectId &&
              object instanceof FabricImage,
          );
        if (
          !originalImage &&
          imageUrl &&
          state.originalImageObjectId &&
          !originalImageWasDeleted
        ) {
          originalImage = await FabricImage.fromURL(imageUrl, {
            crossOrigin: "anonymous",
          });
          const imageWidth = originalImage.width || state.width;
          const imageHeight = originalImage.height || state.height;
          const imageScale = Math.min(
            state.width / imageWidth,
            state.height / imageHeight,
          );
          originalImage.set({
            left: (state.width - imageWidth * imageScale) / 2,
            top: (state.height - imageHeight * imageScale) / 2,
            originX: "left",
            originY: "top",
            scaleX: imageScale,
            scaleY: imageScale,
            name: "Original image",
            collabId: state.originalImageObjectId,
          });
          canvas.add(originalImage);
          canvas.sendObjectToBack(originalImage);
        }
        void restartAnimatedStickers(canvas);
        canvas.requestRenderAll();
        setDimensions({ width: state.width, height: state.height });
        resizeDisplay();
        imageObjectRef.current = originalImage ?? null;
        setHasDocument(hasCanvasDocument(canvas));
        setHasImage(Boolean(originalImage));
        try {
          setImageThumbnail(
            imageObjectRef.current
              ? canvas.toDataURL({ format: "png", multiplier: 0.12 })
              : "",
          );
        } catch {
          setImageThumbnail("");
        }
        originalImageIdRef.current = originalImageWasDeleted
          ? ""
          : state.originalImageObjectId;
        if (originalImageWasDeleted) {
          originalImageUrlRef.current = "";
          imageSourceRef.current = "";
        } else if (imageUrl) {
          originalImageUrlRef.current = imageUrl;
        }
        objectClocksRef.current.clear();
        tombstonesRef.current.clear();
        for (const object of readSceneObjects(scene)) {
          if (typeof object.collabId === "string") {
            objectClocksRef.current.set(object.collabId, {
              timestamp:
                typeof object.collabUpdatedAt === "string"
                  ? object.collabUpdatedAt
                  : "1970-01-01T00:00:00.000Z",
              clientId:
                typeof object.collabUpdatedBy === "string"
                  ? object.collabUpdatedBy
                  : "",
            });
          }
        }
        for (const tombstone of state.tombstones) {
          tombstonesRef.current.set(tombstone.objectId, {
            timestamp: tombstone.timestamp,
            clientId: tombstone.clientId,
          });
        }
        objectBaselineRef.current.clear();
        canvas.getObjects().forEach((object, stackIndex) => {
          const id =
            objectId(object) ||
            (object === imageObjectRef.current
              ? originalImageIdRef.current
              : undefined);
          if (id)
            objectBaselineRef.current.set(id, {
              serialized: serializedObject(object),
              stackIndex,
            });
        });
        canvasPropertiesBaselineRef.current =
          serializedCanvasProperties(canvas);
        canvasDimensionsBaselineRef.current = {
          width: state.width,
          height: state.height,
        };
        processedHistoryVersionRef.current = historyVersion;
        syncObjects();
        initializeHistory(canvas);
        userEditedBeforeDraftLoadRef.current = true;
      } finally {
        suppressHistoryRef.current = false;
        remoteDepthRef.current -= 1;
      }
    },
    [
      canvasRef,
      historyVersion,
      imageObjectRef,
      initializeHistory,
      resizeDisplay,
      setDimensions,
      setImageThumbnail,
      setHasImage,
      setHasDocument,
      suppressHistoryRef,
      syncObjects,
      userEditedBeforeDraftLoadRef,
      restorePersistedPages,
    ],
  );

  const documentStateFromRecord = useCallback(
    (document: CanvasDocument): CanvasDocumentState => {
      const value = document.document as CanvasDocumentState;
      const storedScene = value.scene as Record<string, unknown> | undefined;
      const nestedScene = storedScene?.scene;
      const scene = Array.isArray(storedScene?.objects)
        ? storedScene
        : nestedScene && typeof nestedScene === "object"
          ? nestedScene as Record<string, unknown>
          : storedScene ?? {};
      return {
        width: Number(value.width) || 1200,
        height: Number(value.height) || 800,
        scene,
        originalImageObjectId: value.originalImageObjectId,
        tombstones: Array.isArray(value.tombstones) ? value.tombstones : [],
        pages: value.pages,
      };
    },
    [],
  );

  const setActiveDocument = useCallback(
    (document: CanvasDocument, imageUrl: string) => {
      const previousId = documentIdRef.current;
      if (previousId && socket.connected)
        leaveDocumentRoom(socket, previousId, clientId);
      workspaceIdRef.current = document.workspace_id;
      writeCurrentWorkspaceId(document.workspace_id);
      documentRef.current = document;
      documentIdRef.current = document.id;
      workspaceDocumentIdRef.current = document.id;
      workspaceIdRef.current = document.workspace_id;
      writeCurrentWorkspaceId(document.workspace_id);
      if (joinedWorkspaceIdRef.current !== document.workspace_id) {
        if (joinedWorkspaceIdRef.current && socket.connected) {
          leaveWorkspaceRoom(socket, joinedWorkspaceIdRef.current, clientId);
        }
        joinedWorkspaceIdRef.current = document.workspace_id;
        if (socket.connected) joinWorkspaceRoom(socket, document.workspace_id, clientId);
      }
      storageOnlySessionRef.current = false;
      setStorageOnlyActive(false);
      versionRef.current = document.version;
      setDocumentId(document.id);
      originalImageUrlRef.current = imageUrl;
      if (socket.connected) joinDocumentRoom(socket, document.id, clientId);
      else {
        setConnectionStatus("connecting");
        socket.connect();
      }
    },
    [clientId, socket],
  );

  const flushPendingSave = useCallback(async () => {
    if (!documentRef.current || !dirtyRef.current) return;
    await persistDocumentRef.current();
  }, []);

  // const renameWorkspace = useCallback(async (name: string) => {
  //   const workspaceId = workspaceIdRef.current;
  //   const trimmedName = name.trim();
  //   if (!workspaceId || !trimmedName) return;
  //   await renameCanvasWorkspace(workspaceId, trimmedName);
  //   setWorkspaceItems((items) => items.map((item) => item.id === workspaceId
  //     ? { ...item, name: trimmedName }
  //     : item));
  // }, []);

  const persistWorkspacePageOrder = useCallback(async (documentIds: string[]) => {
    const workspaceId = workspaceIdRef.current;
    if (!workspaceId || !documentIds.length) return;
    await saveCanvasWorkspacePageOrder(workspaceId, documentIds);
    if (socket.connected) {
      publishWorkspacePageOrder(socket, { workspaceId, documentIds, clientId });
    }
    setWorkspaceItems((items) => items.map((workspace) => workspace.id === workspaceId
      ? { ...workspace, pageOrder: documentIds }
      : workspace));
  }, [clientId, socket]);

  const deletePageDocument = useCallback(async (
    targetDocumentId: string | undefined,
    fallbackSources: string[] = [],
  ) => {
    if (targetDocumentId && targetDocumentId === documentIdRef.current) await flushPendingSave();
    const result = await deleteCanvasDocument(targetDocumentId, fallbackSources, () => {
      if (targetDocumentId) markPageDocumentDeleted(targetDocumentId);
      const workspaceId = workspaceIdRef.current;
      if (targetDocumentId && workspaceId && socket.connected) {
        publishWorkspacePageDeleted(socket, { workspaceId, documentId: targetDocumentId, clientId });
      }
    });
    if (!result.deleted) return result;

    if (targetDocumentId && targetDocumentId === documentIdRef.current) {
      if (socket.connected) leaveDocumentRoom(socket, targetDocumentId, clientId);
      pendingOperationsRef.current = pendingOperationsRef.current.filter(
        (operation) => operation.documentId !== targetDocumentId,
      );
      documentRef.current = null;
      documentIdRef.current = "";
      workspaceDocumentIdRef.current = "";
      versionRef.current = 0;
      originalImageIdRef.current = "";
      originalImageUrlRef.current = "";
      objectBaselineRef.current.clear();
      tombstonesRef.current.clear();
      objectClocksRef.current.clear();
      dirtyRef.current = false;
      setDocumentId("");
      setActiveUsers(0);
      setSaveStatus("local");
    }

    if (targetDocumentId) {
      setLibraryItems((items) => items.filter((item) => item.id !== targetDocumentId));
      const removeDeletedPageFromWorkspaces = () => setWorkspaceItems((items) =>
        items.flatMap((workspace) => {
          const pages = workspace.pages.filter((page) => page.id !== targetDocumentId);
          if (!pages.length) return [];

          const pageOrder = workspace.pageOrder.filter((pageId) => pageId !== targetDocumentId);
          const firstPage = pages.find((page) => page.id === workspace.firstPageDocumentId) ?? pages[0];
          const deletedThumbnail = workspace.pages.find((page) => page.id === targetDocumentId)?.imageUrl === workspace.imageUrl;
          return [{
            ...workspace,
            firstPageDocumentId: firstPage.id,
            firstPageName: firstPage.name,
            pageOrder,
            imageUrl: deletedThumbnail
              ? pages.find((page) => page.imageUrl)?.imageUrl ?? ""
              : workspace.imageUrl,
            pages,
          }];
        }),
      );
      removeDeletedPageFromWorkspaces();
      await refreshLibrary(true);
      removeDeletedPageFromWorkspaces();
      return result;
    }
    void refreshLibrary(true);
    return result;
  }, [clientId, flushPendingSave, refreshLibrary, socket]);

  const prepareForImageUpload = useCallback(async () => {
    syncCanvasDiffRef.current();
    await flushPendingSave();
    const previousDocumentId = documentIdRef.current;
    workspaceIdRef.current = "";
    workspaceDocumentIdRef.current = "";
    writeCurrentWorkspaceId("");
    if (!previousDocumentId) return;
    if (socket.connected)
      leaveDocumentRoom(socket, previousDocumentId, clientId);
    pendingOperationsRef.current = pendingOperationsRef.current.filter(
      (operation) => operation.documentId !== previousDocumentId,
    );
    documentRef.current = null;
    documentIdRef.current = "";
    storageOnlySessionRef.current = false;
    setStorageOnlyActive(false);
    versionRef.current = 0;
    originalImageIdRef.current = "";
    originalImageUrlRef.current = "";
    objectBaselineRef.current.clear();
    tombstonesRef.current.clear();
    objectClocksRef.current.clear();
    setDocumentId("");
    setActiveUsers(0);
    setSaveStatus("local");
  }, [
    clientId,
    flushPendingSave,
    setActiveUsers,
    setSaveStatus,
    setStorageOnlyActive,
    socket,
  ]);

  const prepareForImageReplacement = useCallback(async () => {
    syncCanvasDiffRef.current();
    await flushPendingSave();
    originalImageIdRef.current = "";
    originalImageUrlRef.current = "";
  }, [flushPendingSave]);

  const openStorageOriginal = useCallback(
    async (item: CanvasLibraryItem) => {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("The canvas is not ready.");
      await flushPendingSave();
      workspaceIdRef.current = item.workspace_id || "";
      writeCurrentWorkspaceId(workspaceIdRef.current);
      const image = await FabricImage.fromURL(item.imageUrl, {
        crossOrigin: "anonymous",
      });
      const width = image.width || 1200;
      const height = image.height || 800;
      if (width > 12000 || height > 12000) {
        throw new Error("This image has invalid or unsupported dimensions.");
      }

      const previousDocumentId = documentIdRef.current;
      if (previousDocumentId && socket.connected) {
        leaveDocumentRoom(socket, previousDocumentId, clientId);
      }
      remoteDepthRef.current += 1;
      suppressHistoryRef.current = true;
      try {
        canvas.clear();
        canvas.setDimensions({ width, height });
        canvas.backgroundColor = "rgba(0,0,0,0)";
        image.set({
          left: 0,
          top: 0,
          originX: "left",
          originY: "top",
          name: item.name,
          collabId: item.id,
        });
        canvas.add(image);
        canvas.sendObjectToBack(image);
        canvas.requestRenderAll();
        imageObjectRef.current = image;
        imageSourceRef.current = item.imageUrl;
        originalImageIdRef.current = item.id;
        originalImageUrlRef.current = item.imageUrl;
        documentRef.current = null;
        documentIdRef.current = item.id;
        workspaceDocumentIdRef.current = "";
        workspaceIdRef.current = item.workspace_id ?? workspaceIdRef.current;
        writeCurrentWorkspaceId(workspaceIdRef.current);
        versionRef.current = 0;
        storageOnlySessionRef.current = true;
        setStorageOnlyActive(true);
        objectClocksRef.current.clear();
        objectBaselineRef.current.set(item.id, {
          serialized: serializedObject(image),
          stackIndex: 0,
        });
        tombstonesRef.current.clear();
        setDocumentId("");
        setProjectName(item.name);
        setDimensions({ width, height });
        resizeDisplay();
        setHasDocument(true);
        setHasImage(true);
        setImageThumbnail(
          canvas.toDataURL({ format: "png", multiplier: 0.12 }),
        );
        setActiveUsers(0);
        setSaveStatus("local");
        dirtyRef.current = false;
        syncObjects();
        initializeHistory(canvas);
        userEditedBeforeDraftLoadRef.current = true;
      } finally {
        suppressHistoryRef.current = false;
        remoteDepthRef.current -= 1;
      }
      setNotice(
        "Database is unavailable. Live edits are shared with connected guests but will not be saved until the database recovers.",
      );
      if (socket.connected) joinDocumentRoom(socket, item.id, clientId);
      else {
        setConnectionStatus("connecting");
        socket.connect();
      }
    },
    [
      canvasRef,
      clientId,
      flushPendingSave,
      imageObjectRef,
      imageSourceRef,
      initializeHistory,
      resizeDisplay,
      setDimensions,
      setHasDocument,
      setHasImage,
      setImageThumbnail,
      setNotice,
      setProjectName,
      socket,
      suppressHistoryRef,
      syncObjects,
      userEditedBeforeDraftLoadRef,
      setStorageOnlyActive,
    ],
  );

  const openDocument = useCallback(
    (id: string, flushCurrent = true, restorePages = true) => {
      if (!id.trim()) return Promise.resolve();
      const requestId = ++openRequestRef.current;
      const request = openDocumentQueueRef.current.then(async () => {
        if (requestId !== openRequestRef.current) return;
        if (!flushCurrent && documentIdRef.current === id.trim()) return;
        userEditedBeforeDraftLoadRef.current = true;
        setOpeningDocumentId(id.trim());
        setLoading(true);
        try {
          if (flushCurrent) await flushPendingSave();
          if (requestId !== openRequestRef.current) return;
          const libraryItem = libraryItems.find((item) => item.id === id.trim());
          let result: Awaited<ReturnType<typeof openCanvasDocument>>;
          try {
            result = await openCanvasDocument(id.trim());
          } catch (databaseError) {
            if (requestId !== openRequestRef.current) return;
            if (!libraryItem) throw databaseError;
            await openStorageOriginal({ ...libraryItem, storageOnly: true });
            return;
          }
          if (requestId !== openRequestRef.current) return;
          const state = documentStateFromRecord(result.document);
          await applyScene(state, result.imageUrl, restorePages);
          if (requestId !== openRequestRef.current) return;
          imageSourceRef.current = result.imageUrl;
          setActiveDocument(result.document, result.imageUrl);
          const workspaceName = await getCanvasWorkspaceName(result.document.workspace_id);
          if (requestId !== openRequestRef.current) return;
          if (workspaceName) setProjectName(workspaceName);
          dirtyRef.current = false;
          setSaveStatus("saved");
        } catch (error) {
          if (requestId !== openRequestRef.current) return;
          const message =
            error instanceof Error
              ? error.message
              : "The shared document could not be opened.";
          setNotice(message);
          throw error;
        } finally {
          if (requestId === openRequestRef.current) {
            setLoading(false);
            setOpeningDocumentId("");
          }
        }
      });
      openDocumentQueueRef.current = request.catch(() => undefined);
      return request;
    },
    [
      applyScene,
      documentStateFromRecord,
      flushPendingSave,
      imageSourceRef,
      libraryItems,
      openStorageOriginal,
      setActiveDocument,
      setProjectName,
      setNotice,
      userEditedBeforeDraftLoadRef,
    ],
  );

  const createDocument = useCallback(
    async (file: File, targetDocumentId?: string) => {
      if (!isSupabaseConfigured) {
        setSaveStatus("local");
        return;
      }
      const canvas = canvasRef.current;
      const activeObject = canvas?.getActiveObject();
      const previousImageObject = imageObjectRef.current;
      const imageObject = activeObject instanceof FabricImage
        ? activeObject
        : previousImageObject;
      if (!canvas || !imageObject)
        throw new Error("Load an image before creating a shared document.");
      const isNewPrimaryImage = imageObject !== previousImageObject;

      await assertCanvasDocumentsAvailable();
      const existingDocumentId =
        targetDocumentId || workspaceDocumentIdRef.current;
      const id = existingDocumentId || crypto.randomUUID();
      originalImageUrlRef.current = "";
      assetUrlPromisesRef.current.clear();
      assetSourcesRef.current.clear();
      for (const object of canvas.getObjects()) {
        if (!objectId(object)) object.set("collabId", crypto.randomUUID());
      }
      const originalImageObjectId = objectId(imageObject) || id;
      imageObject.set("collabId", originalImageObjectId);
      originalImageIdRef.current = originalImageObjectId;
      const scene = structuredClone(
        canvas.toObject([...COLLABORATION_OBJECT_PROPERTIES]),
      ) as Record<string, unknown>;
      const imageSource = imageObject.toObject() as { src?: string };
      const originalImageIsModified =
        !isNewPrimaryImage &&
        typeof imageSource.src === "string" &&
        imageSource.src !== imageSourceRef.current;
      imageObjectRef.current = imageObject;
      if (isNewPrimaryImage) imageSourceRef.current = imageSource.src || "";
      scene.objects = await Promise.all(
        readSceneObjects(scene).map(async (object) => {
          const objectCollabId = object.collabId;
          return typeof objectCollabId === "string"
            ? externalizeObject(object, objectCollabId, id)
            : object;
        }),
      );
      const documentInput = {
        id,
        workspaceId: workspaceIdRef.current || undefined,
        file,
        name: file.name.replace(/\.[^.]+$/, "") || "Shared image",
        scene,
        width: canvas.getWidth(),
        height: canvas.getHeight(),
        originalImageObjectId,
        originalImageIsModified,
      };
      const created = existingDocumentId
        ? await replaceCanvasDocument(documentInput)
        : await createCanvasDocument(documentInput);
      const realImageUrl = `${getCanvasAssetUrl(
        created.storage_path,
        created.storage_bucket,
      )}?v=${encodeURIComponent(created.updated_at)}`;
      originalImageUrlRef.current = realImageUrl;
      const previousDocumentId = documentIdRef.current;
      if (previousDocumentId && socket.connected)
        leaveDocumentRoom(socket, previousDocumentId, clientId);
      documentRef.current = created;
      documentIdRef.current = created.id;
      workspaceDocumentIdRef.current = created.id;
      workspaceIdRef.current = created.workspace_id;
      writeCurrentWorkspaceId(created.workspace_id);
      if (joinedWorkspaceIdRef.current !== created.workspace_id) {
        if (joinedWorkspaceIdRef.current && socket.connected) {
          leaveWorkspaceRoom(socket, joinedWorkspaceIdRef.current, clientId);
        }
        joinedWorkspaceIdRef.current = created.workspace_id;
        if (socket.connected) joinWorkspaceRoom(socket, created.workspace_id, clientId);
      }
      storageOnlySessionRef.current = false;
      setStorageOnlyActive(false);
      versionRef.current = created.version;
      setDocumentId(created.id);
      if (!existingDocumentId) setProjectName(created.name);
      setSaveStatus("saved");
      objectBaselineRef.current.clear();
      canvas.getObjects().forEach((object, stackIndex) => {
        const objectIdValue = objectId(object);
        if (objectIdValue)
          objectBaselineRef.current.set(objectIdValue, {
            serialized: serializedObject(object),
            stackIndex,
          });
      });
      canvasPropertiesBaselineRef.current = serializedCanvasProperties(canvas);
      canvasDimensionsBaselineRef.current = {
        width: canvas.getWidth(),
        height: canvas.getHeight(),
      };
      processedHistoryVersionRef.current = historyVersion;
      dirtyRef.current = true;
      dirtyRevisionRef.current += 1;
      scheduleSaveRef.current(0);
      setLibraryItems((items) => [
        {
          id: created.id,
          workspace_id: created.workspace_id,
          name: created.name,
          storage_path: created.storage_path,
          storage_bucket: created.storage_bucket,
          created_at: created.created_at,
          updated_at: created.updated_at,
          imageUrl: realImageUrl,
        },
        ...items.filter((item) => item.id !== created.id),
      ]);
      void refreshLibrary(true);
      if (socket.connected) joinDocumentRoom(socket, created.id, clientId);
      else {
        setConnectionStatus("connecting");
        socket.connect();
      }
      if (existingDocumentId && socket.connected) {
        notifyCanvasDocumentReplaced(socket, {
          documentId: created.id,
          clientId,
        });
      }
    },
    [
      canvasRef,
      clientId,
      externalizeObject,
      historyVersion,
      imageObjectRef,
      imageSourceRef,
      setStorageOnlyActive,
      setProjectName,
      socket,
      refreshLibrary,
    ],
  );

  const createFromUpload = useCallback(
    async (file: File, targetDocumentId?: string) => {
      if (!isSupabaseConfigured) return;
      try {
        await createDocument(file, targetDocumentId);
      } catch (error) {
        setSaveStatus("local");
        setNotice(
          error instanceof Error
            ? `Image is local, but shared upload failed: ${error.message}`
            : "Image is local, but shared upload failed.",
        );
      }
    },
    [canvasRef, createDocument, flushPendingSave, setNotice, setSaveStatus],
  );

  const createPageDocument = useCallback(
    async (
      name: string,
      width: number,
      height: number,
      seed?: { scene: Record<string, unknown>; file?: File; originalImageObjectId?: string },
      options?: { newWorkspace?: boolean },
    ) => {
      const id = crypto.randomUUID();
      const hasBaseImage = Boolean(
        seed && readSceneObjects(seed.scene).some((object) => object.isBaseImage === true),
      );
      const originalImageObjectId = hasBaseImage
        ? seed?.originalImageObjectId || crypto.randomUUID()
        : "";
      const scene = seed
        ? preparePageDocumentScene(seed.scene, originalImageObjectId)
        : { version: "6.9.0", objects: [] };
      if (Array.isArray(scene.objects)) {
        scene.objects = await Promise.all(
          readSceneObjects(scene).map(async (object) => {
            const objectId = object.collabId;
            if (typeof objectId !== "string" || objectId === originalImageObjectId)
              return object;
            return externalizeObject(object, objectId, id);
          }),
        );
      }
      const created = seed?.file
        ? await createCanvasDocument({
            id,
            workspaceId: options?.newWorkspace ? undefined : workspaceIdRef.current || undefined,
            file: seed.file,
            name,
            scene,
            width,
            height,
            originalImageObjectId,
            originalImageIsModified: false,
          })
        : await createBlankCanvasDocument({
            id,
          workspaceId: options?.newWorkspace ? undefined : workspaceIdRef.current || undefined,
            name,
            width,
            height,
            document: {
              width,
              height,
              scene,
              originalImageObjectId,
              tombstones: [],
            },
          });
      workspaceIdRef.current = created.workspace_id;
      writeCurrentWorkspaceId(created.workspace_id);
      setLibraryItems((items) => [
        {
          id: created.id,
          workspace_id: created.workspace_id,
          name: created.name,
          storage_path: created.storage_path,
          storage_bucket: created.storage_bucket,
          updated_at: created.updated_at,
          imageUrl: "",
        },
        ...items.filter((item) => item.id !== created.id),
      ]);
      if (socket.connected) {
        publishWorkspacePageAdded(socket, {
          workspaceId: created.workspace_id,
          documentId: created.id,
          name: created.name,
          imageUrl: created.storage_path
            ? getCanvasAssetUrl(created.storage_path, created.storage_bucket)
            : "",
          clientId,
        });
      }
      void refreshLibrary(true);
      return created;
    },
    [clientId, externalizeObject, refreshLibrary, socket],
  );

  const createNewWorkspaceFromCanvas = useCallback(async (
    name: string,
    width: number,
    height: number,
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("The canvas is not ready.");
    const scene = structuredClone(
      canvas.toObject(["collabId", "collabUpdatedAt", "collabUpdatedBy"]),
    ) as Record<string, unknown>;
    if (!isSupabaseConfigured) {
      setProjectName(name);
      setSaveStatus("local");
      return null;
    }
    setProjectName(name);
    try {
      const created = await createPageDocument(name, width, height, {
        scene,
      }, { newWorkspace: true });
      await openDocument(created.id);
      setSaveStatus("saved");
      return created;
    } catch (error) {
      setSaveStatus("local");
      setNotice(error instanceof Error
        ? `Canvas is ready locally, but cloud workspace creation failed: ${error.message}`
        : 'Canvas is ready locally, but cloud workspace creation failed.')
      return null;
    }
  }, [canvasRef, createPageDocument, openDocument, setNotice, setProjectName]);

  const createBlankWorkspace = useCallback(async (width: number, height: number) => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("The canvas is not ready.");
    await prepareForImageUpload();
    suppressHistoryRef.current = true;
    try {
      canvas.clear();
      canvas.setDimensions({ width, height });
      canvas.backgroundColor = "#ffffff";
      imageObjectRef.current = null;
      imageSourceRef.current = "";
      setDimensions({ width, height });
      setHasImage(false);
      setHasDocument(true);
      setImageThumbnail("");
      syncObjects();
      initializeHistory(canvas);
      userEditedBeforeDraftLoadRef.current = true;
    } finally {
      suppressHistoryRef.current = false;
    }
    return createNewWorkspaceFromCanvas("Untitled", width, height);
  }, [
    canvasRef,
    createNewWorkspaceFromCanvas,
    imageObjectRef,
    imageSourceRef,
    initializeHistory,
    prepareForImageUpload,
    setDimensions,
    setHasDocument,
    setHasImage,
    setImageThumbnail,
    suppressHistoryRef,
    syncObjects,
    userEditedBeforeDraftLoadRef,
  ]);

  const createSharedCopy = useCallback(async () => {
    if (documentIdRef.current && !storageOnlySessionRef.current) return;
    const source = imageSourceRef.current;
    if (!source) {
      setNotice("The original image source is unavailable for sharing.");
      return;
    }
    try {
      const blob = await fetch(source).then((response) => response.blob());
      const file = new File([blob], "shared-image", {
        type: blob.type || "image/png",
      });
      await createDocument(file);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "The shared document could not be created.",
      );
    }
  }, [createDocument, imageSourceRef, setNotice]);

  const scheduleSave = useCallback((delay = 1500) => {
    if (saveTimerRef.current !== null)
      window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistDocumentRef.current();
    }, delay);
  }, []);
  useEffect(() => {
    scheduleSaveRef.current = scheduleSave;
  }, [scheduleSave]);

  const persistDocument = useCallback(async () => {
    const document = documentRef.current;
    if (!document || !dirtyRef.current) return;
    if (saveInFlightRef.current) {
      saveAgainRef.current = true;
      await new Promise<void>((resolve) =>
        saveWaitersRef.current.push(resolve),
      );
      return;
    }
    saveInFlightRef.current = true;
    const savedRevision = dirtyRevisionRef.current;
    setSaveStatus("saving");
    try {
      let state = await serializeState();
      let saved: CanvasDocumentSaveResult;
      try {
        saved = await saveCanvasDocument(
          document.id,
          state,
          versionRef.current,
        );
      } catch (saveError) {
        if (!isVersionConflict(saveError)) throw saveError;
        const latest = await openCanvasDocument(document.id);
        state = mergeDocumentStates(
          latest.document.document as CanvasDocumentState,
          await serializeState(),
        );
        await applyScene(state, latest.imageUrl);
        saved = await saveCanvasDocument(
          document.id,
          state,
          latest.document.version,
        );
      }
      documentRef.current = { ...document, ...saved };
      versionRef.current = saved.version;
      saveRetryDelayRef.current = 30_000;
      let previewUrl: string | undefined;
      const canvas = canvasRef.current;
      if (canvas && documentIdRef.current === saved.id) {
        try {
          previewUrl = canvas.toDataURL({
            format: "png",
            multiplier: Math.min(
              1,
              320 / canvas.getWidth(),
              200 / canvas.getHeight(),
            ),
          });
        } catch {
          previewUrl = undefined;
        }
      }
      setLibraryItems((items) =>
        items.map((item) =>
          item.id === saved.id
            ? {
                ...item,
                name: saved.name,
                updated_at: saved.updated_at,
                imageUrl: previewUrl ?? item.imageUrl,
                pagePreviews: getPagePreviewUrls(state.pages, previewUrl ?? item.imageUrl),
                pageCount: getPagePreviewUrls(state.pages, previewUrl ?? item.imageUrl).length,
              }
            : item,
        ),
      );
        setWorkspaceItems((items) => items.map((workspace) => {
          const page = workspace.pages.find((item) => item.id === saved.id);
          if (!page) return workspace;
          const updatedPage = {
            ...page,
            name: saved.name,
            imageUrl: previewUrl ?? page.imageUrl,
          };
          return {
            ...workspace,
            updated_at: saved.updated_at,
            imageUrl: workspace.firstPageDocumentId === saved.id
              ? updatedPage.imageUrl
              : workspace.imageUrl,
            pages: workspace.pages.map((item) => item.id === saved.id ? updatedPage : item),
          };
        }));
      dirtyRef.current = dirtyRevisionRef.current !== savedRevision;
      setSaveStatus(dirtyRef.current ? "unsaved" : "saved");
      if (socket.connected && workspaceIdRef.current) {
        publishWorkspacePageChanged(socket, {
          workspaceId: workspaceIdRef.current,
          documentId: saved.id,
          clientId,
        });
      }
      if (dirtyRef.current) saveAgainRef.current = true;
    } catch (error) {
      setSaveStatus("error");
      setNotice(
        error instanceof Error
          ? `Cloud save failed; local changes are retained. ${error.message}`
          : "Cloud save failed; local changes are retained.",
      );
      const retryDelay = saveRetryDelayRef.current;
      saveRetryDelayRef.current = Math.min(retryDelay * 2, 5 * 60_000);
      scheduleSave(retryDelay);
    } finally {
      saveInFlightRef.current = false;
      if (saveAgainRef.current) {
        saveAgainRef.current = false;
        await persistDocumentRef.current();
      }
      for (const resolve of saveWaitersRef.current.splice(0)) resolve();
    }
  }, [applyScene, clientId, scheduleSave, serializeState, setNotice, socket]);

  useEffect(() => {
    persistDocumentRef.current = persistDocument;
  }, [persistDocument]);

  const publishLocalOperation = useCallback(
    (
      action: CanvasOperation["action"],
      target?: FabricObject,
      idOverride?: string,
      stackIndex?: number,
    ) => {
      const activeDocumentId = documentIdRef.current;
      if (!activeDocumentId || pageActivationInProgressRef.current) return;
      let id = target ? objectId(target) : idOverride;
      if (target && !id) {
        id = crypto.randomUUID();
        target.set("collabId", id);
      }
      if (!id) return;
      if (action === "update" && target) {
        const currentIndex =
          canvasRef.current?.getObjects().indexOf(target) ?? -1;
        const previous = objectBaselineRef.current.get(id);
        if (
          previous?.serialized === serializedObject(target) &&
          previous.stackIndex === (stackIndex ?? Math.max(0, currentIndex))
        )
          return;
      }

      const timestamp = new Date().toISOString();
      const operationBase: CanvasOperation = {
        operationId: crypto.randomUUID(),
        documentId: activeDocumentId,
        clientId,
        action,
        objectId: id,
        timestamp,
        ...(stackIndex === undefined ? {} : { stackIndex }),
      };
      objectClocksRef.current.set(id, { timestamp, clientId });
      if (action === "remove") {
        tombstonesRef.current.set(id, { timestamp, clientId });
        objectBaselineRef.current.delete(id);
        if (id === originalImageIdRef.current) {
          originalImageIdRef.current = "";
          originalImageUrlRef.current = "";
          imageSourceRef.current = "";
          imageObjectRef.current = null;
        }
      } else if (target) {
        target.set({ collabUpdatedAt: timestamp, collabUpdatedBy: clientId });
        tombstonesRef.current.delete(id);
        const currentIndex =
          canvasRef.current?.getObjects().indexOf(target) ?? -1;
        objectBaselineRef.current.set(id, {
          serialized: serializedObject(target),
          stackIndex: stackIndex ?? Math.max(0, currentIndex),
        });
      }

      if (!storageOnlySessionRef.current) {
        dirtyRef.current = true;
        dirtyRevisionRef.current += 1;
        setSaveStatus("unsaved");
        scheduleSave(action === "remove" ? 0 : undefined);
      }

      if (action === "remove") {
        if (socket.connected) sendCanvasOperation(socket, operationBase);
        else pendingOperationsRef.current.push(operationBase);
        return;
      }
      if (!target) return;

      void externalizeObject(
        target.toObject([...COLLABORATION_OBJECT_PROPERTIES]),
        id,
        activeDocumentId,
        action !== "update",
      )
        .then((object) => {
          const operation = { ...operationBase, object };
          if (socket.connected) sendCanvasOperation(socket, operation);
          else pendingOperationsRef.current.push(operation);
        })
        .catch((error: unknown) => {
          setSaveStatus("error");
          setNotice(
            error instanceof Error
              ? `An image asset could not be shared. ${error.message}`
              : "An image asset could not be shared.",
          );
        });
    },
    [
      canvasRef,
      clientId,
      externalizeObject,
      imageObjectRef,
      imageSourceRef,
      scheduleSave,
      setNotice,
      socket,
    ],
  );

  const syncCanvasDiff = useCallback(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !documentIdRef.current ||
      pageActivationInProgressRef.current ||
      suppressHistoryRef.current ||
      remoteDepthRef.current > 0
    )
      return;
    const presentIds = new Set<string>();
    let changed = false;

    canvas.getObjects().forEach((object, stackIndex) => {
      let id = objectId(object);
      if (
        !id &&
        object === imageObjectRef.current &&
        originalImageIdRef.current
      ) {
        id = originalImageIdRef.current;
        object.set("collabId", id);
      }
      if (!id) {
        id = crypto.randomUUID();
        object.set("collabId", id);
      }
      presentIds.add(id);
      const serialized = serializedObject(object);
      const previous = objectBaselineRef.current.get(id);
      if (!previous) {
        publishLocalOperation("add", object, id, stackIndex);
        changed = true;
      } else if (
        previous.serialized !== serialized ||
        previous.stackIndex !== stackIndex
      ) {
        publishLocalOperation("update", object, id, stackIndex);
        changed = true;
      }
    });

    for (const id of objectBaselineRef.current.keys()) {
      if (!presentIds.has(id)) {
        publishLocalOperation("remove", undefined, id);
        changed = true;
      }
    }

    const properties = serializedCanvasProperties(canvas);
    const width = canvas.getWidth();
    const height = canvas.getHeight();
    if (
      properties !== canvasPropertiesBaselineRef.current ||
      width !== canvasDimensionsBaselineRef.current.width ||
      height !== canvasDimensionsBaselineRef.current.height
    )
      changed = true;
    canvasPropertiesBaselineRef.current = properties;
    canvasDimensionsBaselineRef.current = { width, height };

    if (changed && !storageOnlySessionRef.current) {
      dirtyRef.current = true;
      dirtyRevisionRef.current += 1;
      setSaveStatus("unsaved");
      scheduleSave();
    }
  }, [
    canvasRef,
    imageObjectRef,
    publishLocalOperation,
    scheduleSave,
    setSaveStatus,
    suppressHistoryRef,
  ]);

  const resetCanvasDiffBaseline = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    objectBaselineRef.current.clear();
    objectClocksRef.current.clear();
    canvas.getObjects().forEach((object, stackIndex) => {
      let id = objectId(object);
      if (!id && object === imageObjectRef.current && originalImageIdRef.current) {
        id = originalImageIdRef.current;
        object.set("collabId", id);
      }
      if (!id) {
        id = crypto.randomUUID();
        object.set("collabId", id);
      }
      objectBaselineRef.current.set(id, {
        serialized: serializedObject(object),
        stackIndex,
      });
      objectClocksRef.current.set(id, {
        timestamp: typeof object.get("collabUpdatedAt") === "string"
          ? object.get("collabUpdatedAt") as string
          : "1970-01-01T00:00:00.000Z",
        clientId: typeof object.get("collabUpdatedBy") === "string"
          ? object.get("collabUpdatedBy") as string
          : "",
      });
    });
    canvasPropertiesBaselineRef.current = serializedCanvasProperties(canvas);
    canvasDimensionsBaselineRef.current = {
      width: canvas.getWidth(),
      height: canvas.getHeight(),
    };
    processedHistoryVersionRef.current = historyVersion;
  }, [canvasRef, historyVersion, imageObjectRef]);

  const applyRemoteOperation = useCallback(
    async (operation: CanvasOperation) => {
      if (operation.clientId === clientId) return;
      if (pageActivationInProgressRef.current) {
        deferredRemoteOperationsRef.current.push(operation);
        return;
      }
      if (!rememberOperation(operation.operationId)) return;
      const canvas = canvasRef.current;
      if (!canvas || operation.documentId !== documentIdRef.current) return;
      const incomingClock = {
        timestamp: operation.timestamp,
        clientId: operation.clientId,
      };
      const currentClock = objectClocksRef.current.get(operation.objectId);
      const tombstone = tombstonesRef.current.get(operation.objectId);
      const latestClock =
        tombstone &&
        (!currentClock || compareClock(tombstone, currentClock) > 0)
          ? tombstone
          : currentClock;
      if (latestClock && compareClock(incomingClock, latestClock) <= 0) return;

      const existing = canvas
        .getObjects()
        .find((object) => objectId(object) === operation.objectId);
      if (operation.action === "remove") {
        remoteDepthRef.current += 1;
        const wasSuppressed = suppressHistoryRef.current;
        suppressHistoryRef.current = true;
        try {
          if (existing) canvas.remove(existing);
          tombstonesRef.current.set(operation.objectId, incomingClock);
          objectClocksRef.current.set(operation.objectId, incomingClock);
          objectBaselineRef.current.delete(operation.objectId);
          canvas.requestRenderAll();
          syncObjects();
        } finally {
          suppressHistoryRef.current = wasSuppressed;
          remoteDepthRef.current -= 1;
        }
        return;
      }
      if (!operation.object || typeof operation.object.type !== "string")
        return;

      try {
        const FabricClass = classRegistry.getClass(operation.object.type) as {
          fromObject: (
            serialized: Record<string, unknown>,
          ) => Promise<FabricObject>;
        };
        const incomingObject = await FabricClass.fromObject(operation.object);
        if (incomingObject.get("collabId") !== operation.objectId)
          incomingObject.set("collabId", operation.objectId);
        incomingObject.set({
          collabUpdatedAt: operation.timestamp,
          collabUpdatedBy: operation.clientId,
        });
        if (pageActivationInProgressRef.current) {
          operationIdsRef.current.delete(operation.operationId);
          deferredRemoteOperationsRef.current.push(operation);
          return;
        }
        if (operation.documentId !== documentIdRef.current) return;
        const newestClock = objectClocksRef.current.get(operation.objectId);
        if (newestClock && compareClock(incomingClock, newestClock) <= 0)
          return;

        remoteDepthRef.current += 1;
        const wasSuppressed = suppressHistoryRef.current;
        suppressHistoryRef.current = true;
        try {
          const matchingObjects = canvas
            .getObjects()
            .map((object, index) => ({ object, index }))
            .filter(({ object }) => objectId(object) === operation.objectId);
          const currentIndex = matchingObjects[0]?.index ?? canvas.getObjects().length;
          const desiredIndex = operation.stackIndex ?? currentIndex;
          const removedBeforeIndex = matchingObjects.filter(({ index }) => index < desiredIndex).length;
          matchingObjects.forEach(({ object }) => canvas.remove(object));
          const index = Math.max(
            0,
            Math.min(desiredIndex - removedBeforeIndex, canvas.getObjects().length),
          );
          canvas.insertAt(Math.max(0, index), incomingObject);
          tombstonesRef.current.delete(operation.objectId);
          objectClocksRef.current.set(operation.objectId, incomingClock);
          objectBaselineRef.current.set(operation.objectId, {
            serialized: serializedObject(incomingObject),
            stackIndex: index,
          });
          canvas.requestRenderAll();
          syncObjects();
          void restartAnimatedStickers(canvas);
        } finally {
          suppressHistoryRef.current = wasSuppressed;
          remoteDepthRef.current -= 1;
        }
      } catch (error) {
        setNotice(
          error instanceof Error
            ? `A remote object could not be applied: ${error.message}`
            : "A remote object could not be applied.",
        );
      }
    },
    [
      canvasRef,
      clientId,
      rememberOperation,
      setNotice,
      suppressHistoryRef,
      syncObjects,
    ],
  );

  const setPageActivationInProgress = useCallback((inProgress: boolean) => {
    pageActivationInProgressRef.current = inProgress;
    if (inProgress) return;
    const activeDocumentId = documentIdRef.current;
    const deferred = deferredRemoteOperationsRef.current.splice(0);
    deferred.forEach((operation) => {
      if (operation.documentId === activeDocumentId) {
        void applyRemoteOperation(operation);
      }
    });
  }, [applyRemoteOperation]);

  const reconcileAfterReconnect = useCallback(
    async (expectedDocumentId: string) => {
      const result = await openCanvasDocument(expectedDocumentId);
      const remoteState = documentStateFromRecord(result.document);
      const state = dirtyRef.current
        ? mergeDocumentStates(remoteState, await serializeState())
        : remoteState;
      await applyScene(state, result.imageUrl);
      documentRef.current = result.document;
      versionRef.current = result.document.version;
      imageSourceRef.current = result.imageUrl;
      if (dirtyRef.current) scheduleSave(0);
      else setSaveStatus("saved");
    },
    [
      applyScene,
      documentStateFromRecord,
      imageSourceRef,
      scheduleSave,
      serializeState,
    ],
  );

  const refreshDocument = useCallback(async (targetDocumentId: string) => {
    const latest = await openCanvasDocument(targetDocumentId);
    if (documentIdRef.current !== targetDocumentId) return latest;

    const hadLocalEdits = dirtyRef.current;
    const remoteState = documentStateFromRecord(latest.document);
    const state = hadLocalEdits
      ? mergeDocumentStates(remoteState, await serializeState())
      : remoteState;
    if (documentIdRef.current !== targetDocumentId) return latest;

    await applyScene(state, latest.imageUrl);
    if (documentIdRef.current !== targetDocumentId) return latest;

    documentRef.current = latest.document;
    versionRef.current = latest.document.version;
    imageSourceRef.current = latest.imageUrl;
    originalImageUrlRef.current = latest.imageUrl;
    dirtyRef.current = hadLocalEdits;
    if (hadLocalEdits) {
      dirtyRevisionRef.current += 1;
      setSaveStatus("unsaved");
      scheduleSave(0);
    } else {
      setSaveStatus("saved");
    }
    return latest;
  }, [applyScene, documentStateFromRecord, imageSourceRef, scheduleSave, serializeState]);

  useEffect(() => {
    if (!fabricCanvas) return;
    const movementTimers = movementPublishTimersRef.current;

    const handleObjectChange = (
      action: CanvasOperation["action"],
      event: { target?: FabricObject },
    ) => {
      const documentId = documentIdRef.current;
      const target = event.target;
      if (
        !documentId ||
        !target ||
        pageActivationInProgressRef.current ||
        suppressHistoryRef.current ||
        remoteDepthRef.current > 0
      )
        return;
      const index = fabricCanvas.getObjects().indexOf(target);
      publishLocalOperation(
        action,
        target,
        undefined,
        index >= 0 ? index : undefined,
      );
    };

    const handleAdded = (event: { target?: FabricObject }) =>
      handleObjectChange("add", event);
    const handleMoving = (event: { target?: FabricObject }) => {
      const target = event.target;
      const id = target ? objectId(target) : undefined;
      if (
        !target ||
        !id ||
        pageActivationInProgressRef.current ||
        suppressHistoryRef.current ||
        remoteDepthRef.current > 0 ||
        movementTimers.has(id)
      ) return;
      const timer = setTimeout(() => {
        movementTimers.delete(id);
        if (!fabricCanvas.getObjects().includes(target)) return;
        const index = fabricCanvas.getObjects().indexOf(target);
        publishLocalOperation("update", target, undefined, index);
      }, 100);
      movementTimers.set(id, timer);
    };
    const handleModified = (event: { target?: FabricObject }) => {
      const id = event.target ? objectId(event.target) : undefined;
      if (id) {
        const timer = movementTimers.get(id);
        if (timer) clearTimeout(timer);
        movementTimers.delete(id);
      }
      handleObjectChange("update", event);
    };
    const handleRemoved = (event: { target?: FabricObject }) =>
      handleObjectChange("remove", event);
    const handleTextChanged = (event: { target?: FabricObject }) =>
      handleObjectChange("update", event);
    fabricCanvas.on("object:added", handleAdded);
    fabricCanvas.on("object:moving", handleMoving);
    fabricCanvas.on("object:modified", handleModified);
    fabricCanvas.on("object:removed", handleRemoved);
    fabricCanvas.on("text:changed", handleTextChanged);
    return () => {
      fabricCanvas.off("object:added", handleAdded);
      fabricCanvas.off("object:moving", handleMoving);
      fabricCanvas.off("object:modified", handleModified);
      fabricCanvas.off("object:removed", handleRemoved);
      fabricCanvas.off("text:changed", handleTextChanged);
      movementTimers.forEach((timer) => clearTimeout(timer));
      movementTimers.clear();
    };
  }, [fabricCanvas, publishLocalOperation, suppressHistoryRef]);

  useEffect(() => {
    if (processedHistoryVersionRef.current === historyVersion) return;
    processedHistoryVersionRef.current = historyVersion;
    syncCanvasDiff();
  }, [historyVersion, syncCanvasDiff]);

  useEffect(() => {
    if (processedPagesVersionRef.current === pagesVersion) return;
    processedPagesVersionRef.current = pagesVersion;
    if (!documentIdRef.current || storageOnlySessionRef.current) return;
    dirtyRef.current = true;
    dirtyRevisionRef.current += 1;
    setSaveStatus("unsaved");
    scheduleSaveRef.current();
  }, [pagesVersion]);

  useEffect(() => {
    const handleConnect = () => {
      setConnectionStatus("connected");
      const activeDocumentId = documentIdRef.current;
      const resumeRoom = () => {
        if (!socket.connected) return;
        if (activeDocumentId)
          joinDocumentRoom(socket, activeDocumentId, clientId);
        if (joinedWorkspaceIdRef.current)
          joinWorkspaceRoom(socket, joinedWorkspaceIdRef.current, clientId);
        for (const operation of pendingOperationsRef.current.splice(0))
          sendCanvasOperation(socket, operation);
        if (dirtyRef.current) scheduleSave(0);
      };
      if (activeDocumentId && !storageOnlySessionRef.current) {
        void reconcileAfterReconnect(activeDocumentId)
          .catch((error: unknown) => {
            setNotice(
              error instanceof Error
                ? `Reconnect refresh failed; local edits are retained. ${error.message}`
                : "Reconnect refresh failed; local edits are retained.",
            );
          })
          .finally(resumeRoom);
      } else {
        resumeRoom();
      }
    };
    const handleDisconnect = () => setConnectionStatus("disconnected");
    const handleConnectError = () => setConnectionStatus("disconnected");
    const handleUsers = (message: { documentId: string; users: string[] }) => {
      if (message.documentId === documentIdRef.current)
        setActiveUsers(message.users.length);
    };
    const handleOperation = (operation: CanvasOperation) =>
      void applyRemoteOperation(operation);
    const handleDocumentReplaced = (message: { documentId: string }) => {
      if (message.documentId !== documentIdRef.current) return;
      void (async () => {
        const documentId = message.documentId;
        const latest = await openCanvasDocument(documentId);
        if (documentIdRef.current !== documentId) return;
        const remoteState = documentStateFromRecord(latest.document);
        const hadLocalEdits = dirtyRef.current;
        let nextState = remoteState;
        if (hadLocalEdits) {
          const localState = await serializeState();
          const oldOriginalImageId = localState.originalImageObjectId;
          localState.scene = {
            ...localState.scene,
            objects: readSceneObjects(localState.scene).filter(
              (object) => object.collabId !== oldOriginalImageId,
            ),
          };
          localState.originalImageObjectId = remoteState.originalImageObjectId;
          nextState = mergeDocumentStates(remoteState, localState);
        }
        await applyScene(nextState, latest.imageUrl);
        if (documentIdRef.current !== documentId) return;
        documentRef.current = latest.document;
        versionRef.current = latest.document.version;
        originalImageUrlRef.current = latest.imageUrl;
        dirtyRef.current = hadLocalEdits;
        if (hadLocalEdits) {
          dirtyRevisionRef.current += 1;
          setSaveStatus("unsaved");
          scheduleSave(0);
        } else {
          setSaveStatus("saved");
        }
      })().catch((error: unknown) => {
        setNotice(
          error instanceof Error
            ? `Page replacement refresh failed. ${error.message}`
            : "Page replacement refresh failed.",
        );
      });
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("document:users", handleUsers);
    socket.on("canvas:operation", handleOperation);
    socket.on("document:replaced", handleDocumentReplaced);
    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("document:users", handleUsers);
      socket.off("canvas:operation", handleOperation);
      socket.off("document:replaced", handleDocumentReplaced);
    };
  }, [
    applyRemoteOperation,
    applyScene,
    clientId,
    documentStateFromRecord,
    reconcileAfterReconnect,
    scheduleSave,
    serializeState,
    setNotice,
    socket,
  ]);

  useEffect(
    () => () => {
      if (saveTimerRef.current !== null)
        window.clearTimeout(saveTimerRef.current);
      const activeDocumentId = documentIdRef.current;
      if (activeDocumentId && socket.connected)
        leaveDocumentRoom(socket, activeDocumentId, clientId);
      if (joinedWorkspaceIdRef.current && socket.connected)
        leaveWorkspaceRoom(socket, joinedWorkspaceIdRef.current, clientId);
    },
    [clientId, socket],
  );

  useEffect(() => {
    const flushOnPageHide = () => {
      if (dirtyRef.current) void persistDocumentRef.current();
    };
    window.addEventListener("pagehide", flushOnPageHide);
    return () => window.removeEventListener("pagehide", flushOnPageHide);
  }, []);

  useEffect(() => {
    const requestedDocumentId = new URLSearchParams(window.location.search).get(
      "document",
    );
    if (
      !fabricCanvas ||
      !requestedDocumentId ||
      autoOpenedDocumentIdRef.current === requestedDocumentId
    )
      return;
    const timer = window.setTimeout(() => {
      if (autoOpenedDocumentIdRef.current === requestedDocumentId) return;
      autoOpenedDocumentIdRef.current = requestedDocumentId;
      void openDocument(requestedDocumentId).catch(() => undefined);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fabricCanvas, openDocument]);

  return {
    documentId,
    connectionStatus,
    saveStatus,
    activeUsers,
    loading,
    openingDocumentId,
    workspaceOpen,
    storageOnlyActive,
    openWorkspace,
    closeWorkspace: () => setWorkspaceOpen(false),
    enabled: isSupabaseConfigured,
    openDocument,
    renameWorkspace,
    deleteDocument,
    createNewWorkspaceFromCanvas,
    createBlankWorkspace,
    createFromUpload,
    createPageDocument,
    createSharedCopy,
    persistWorkspacePageOrder,
    flushPendingSave,
    deletePageDocument,
    refreshDocument,
    prepareForImageUpload,
    prepareForImageReplacement,
    libraryItems,
    workspaceItems,
    libraryLoading,
    libraryError,
    refreshLibrary,
    resetCanvasDiffBaseline,
    setPageActivationInProgress,
  };
}
