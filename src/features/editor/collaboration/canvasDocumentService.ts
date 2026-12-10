import { StaticCanvas } from "fabric";
import type { Json } from "./types";
import {
  CANVAS_STORAGE_BUCKET,
  getCanvasAssetUrl,
  uploadOriginalImage,
  replaceOriginalImage,
} from "./canvasStorageService";
import { collectPageStoragePaths } from "./canvasStoragePaths";
import { getSupabaseClient } from "./supabaseClient";
import type { PersistedEditorPages } from "../model/types";

export type CanvasDocument = {
  // [x: string]: string;
  id: string;
  workspace_id: string;
  name: string;
  storage_path: string;
  storage_bucket: string;
  document: CanvasDocumentState;
  version: number;
  created_at: string;
  updated_at: string;
};

export type CanvasDocumentSaveResult = Pick<
  CanvasDocument,
  "id" | "name" | "version" | "updated_at"
>;

export type CanvasLibraryItem = Pick<
  CanvasDocument,
  "id" | "name" | "storage_path" | "storage_bucket" | "updated_at"
> & { workspace_id?: string; imageUrl: string; created_at?: string; pagePreviews?: string[]; pageDocumentIds?: string[]; pageCount?: number; storageOnly?: boolean };

export type CanvasWorkspaceLibraryItem = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  firstPageDocumentId: string;
  imageUrl: string;
  firstPageName: string;
  pageOrder: string[];
  storage_path?: string;
  pagePreviews?: string[];
  pageDocumentIds?: string[];
  storage_bucket?: string;
  storageOnly?: boolean;
  pages: Array<{
    id: string;
    name: string;
    imageUrl: string;
  }>;
   ownerUserId: string | null;
  isSharedWithMe: boolean;
};

type CanvasWorkspaceRow = {
  id: string;
  name: string;
  owner_user_id: string | null;
  created_at: string;
  updated_at: string;
  page_order: unknown;
};

type CanvasWorkspaceDocumentRow = Pick<
  CanvasDocument,
  "id" | "workspace_id" | "name" | "storage_path" | "storage_bucket" | "created_at" | "updated_at" | "document"
>;

async function mapCanvasWorkspaceRows(
  workspaces: CanvasWorkspaceRow[],
  documents: CanvasWorkspaceDocumentRow[],
   currentUserId: string,
): Promise<CanvasWorkspaceLibraryItem[]> {
  const documentsByWorkspace = new Map<string, CanvasWorkspaceDocumentRow[]>();
  for (const document of documents) {
    const workspaceDocuments = documentsByWorkspace.get(document.workspace_id) ?? [];
    workspaceDocuments.push(document);
    documentsByWorkspace.set(document.workspace_id, workspaceDocuments);
  }

  const mappedWorkspaces = await Promise.all(workspaces.map(async (workspace) => {
    const workspaceDocuments = documentsByWorkspace.get(workspace.id) ?? [];
    if (!workspaceDocuments.length) return null;
    const firstPage = workspaceDocuments[0];
    const pagePreviews = await Promise.all(workspaceDocuments.map(async (document) => {
      const scenePreview = await getScenePreviewUrl(document);
      return {
        document,
        imageUrl: scenePreview || (document.storage_path
          ? `${getCanvasAssetUrl(document.storage_path, document.storage_bucket)}?v=${encodeURIComponent(document.updated_at)}`
          : ""),
      };
    }));
    const firstPagePreview = pagePreviews.find((page) => page.document.id === firstPage.id);
    const latestDocumentUpdate = workspaceDocuments.reduce(
      (latest, document) => document.updated_at > latest ? document.updated_at : latest,
      workspace.updated_at,
    );
    return {
      id: workspace.id,
      name: workspace.name,
       ownerUserId: workspace.owner_user_id,
      isSharedWithMe: Boolean(
        workspace.owner_user_id && workspace.owner_user_id !== currentUserId,
      ),
      created_at: workspace.created_at,
      updated_at: latestDocumentUpdate,
      firstPageDocumentId: firstPage?.id ?? "",
      firstPageName: firstPage?.name ?? "First page",
      pageOrder: Array.isArray(workspace.page_order)
        ? workspace.page_order.filter((id): id is string => typeof id === "string")
        : workspaceDocuments.map((document) => document.id),
      imageUrl: firstPagePreview?.imageUrl ?? "",
      pages: pagePreviews.map(({ document, imageUrl }) => ({
        id: document.id,
        name: document.name,
        imageUrl,
      })),
    };
  }));
  return mappedWorkspaces
    .filter((workspace): workspace is CanvasWorkspaceLibraryItem => workspace !== null)
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at));
}

function mapCanvasLibraryRows(
  documents: Array<Pick<CanvasDocument, "id" | "workspace_id" | "name" | "storage_path" | "storage_bucket" | "updated_at">>,
): CanvasLibraryItem[] {
  return [...documents]
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at))
    .slice(0, 10)
    .map((document) => ({
      ...document,
      imageUrl: getCanvasAssetUrl(document.storage_path, document.storage_bucket),
    }));
}

export type CanvasDocumentState = {
  width: number;
  height: number;
  scene: Record<string, unknown>;
  originalImageObjectId: string;
  tombstones: Array<{ objectId: string; timestamp: string; clientId: string }>;
  pages?: PersistedEditorPages;
};

const STORAGE_LIBRARY_CACHE_MS = 15_000;
let storageLibraryCache: { loadedAt: number; items: CanvasLibraryItem[] } | null = null;
let storageLibraryRequest: Promise<CanvasLibraryItem[]> | null = null;
let storageLibraryCacheVersion = 0;

function invalidateStorageLibraryCache() {
  storageLibraryCacheVersion += 1;
  storageLibraryCache = null;
}

export type NewCanvasDocument = {
  id: string;
  workspaceId?: string;
  file: File;
  name: string;
  scene: Record<string, unknown>;
  width: number;
  height: number;
  originalImageObjectId: string;
  originalImageIsModified: boolean;
};

async function getScenePreviewUrl(documentRecord: Pick<CanvasDocument, "document" | "storage_path" | "storage_bucket">) {
  const storedScene = documentRecord.document?.scene as Record<string, unknown> | undefined;
  const nestedScene = storedScene?.scene;
  const scene = Array.isArray(storedScene?.objects)
    ? storedScene
    : nestedScene && typeof nestedScene === "object"
      ? nestedScene as Record<string, unknown>
      : storedScene;
  const objects = Array.isArray(scene?.objects) ? scene.objects : [];
  if (!objects.length || !scene) return "";

  const width = Number(documentRecord.document.width) || 1200;
  const height = Number(documentRecord.document.height) || 800;
  const previewCanvas = new StaticCanvas(document.createElement("canvas"), {
    width,
    height,
    renderOnAddRemove: false,
  });
  try {
    await previewCanvas.loadFromJSON(scene);
    previewCanvas.renderAll();
    return previewCanvas.toDataURL({
      format: "png",
      multiplier: Math.min(1, 320 / width, 200 / height),
    });
  } catch {
    return "";
  } finally {
    await previewCanvas.dispose();
  }
}

export function getPagePreviewUrls(savedPages: PersistedEditorPages | undefined, fallbackPreview: string) {
  if (!savedPages) return [fallbackPreview];

  const pageItems = Array.isArray(savedPages.items) ? savedPages.items : [];
  const validIds = new Set<number | null>([null, ...pageItems.map((page) => page.id)]);
  const orderedIds = Array.isArray(savedPages.pageOrder)
    ? savedPages.pageOrder.filter((id): id is number | null => validIds.has(id))
    : [null, ...pageItems.map((page) => page.id)];
  if (!orderedIds.includes(null)) orderedIds.unshift(null);
  pageItems.forEach((page) => {
    if (!orderedIds.includes(page.id)) orderedIds.push(page.id);
  });

  const uniqueIds = orderedIds.filter((id, index) => orderedIds.indexOf(id) === index);
  return uniqueIds.map((id) => {
    if (id === null) return savedPages.pageOnePreview || (savedPages.activeId === null ? fallbackPreview : "");
    const page = pageItems.find((item) => item.id === id);
    return page?.preview || (savedPages.activeId === id ? fallbackPreview : "");
  });
}

export function groupCanvasDocumentsByWorkspace(
  documents: CanvasLibraryItem[],
): CanvasLibraryItem[] {
  const workspaceGroups = new Map<string, CanvasLibraryItem[]>();
  for (const document of documents) {
    const workspaceId = document.workspace_id || document.id;
    const group = workspaceGroups.get(workspaceId) ?? [];
    group.push(document);
    workspaceGroups.set(workspaceId, group);
  }

  return [...workspaceGroups.values()].map((group) => {
    const latestDocument = group[0];
    const pages = group.flatMap((document) => {
      const previews = document.pagePreviews?.length
        ? document.pagePreviews
        : [document.imageUrl];
      const documentIds = document.pageDocumentIds?.length === previews.length
        ? document.pageDocumentIds
        : previews.map(() => document.id);
      return previews.map((previewUrl, index) => ({
        previewUrl,
        documentId: documentIds[index],
      }));
    });
    return {
      ...latestDocument,
      pagePreviews: pages.map((page) => page.previewUrl),
      pageDocumentIds: pages.map((page) => page.documentId),
      pageCount: pages.length,
    };
  });
}

export async function assertCanvasDocumentsAvailable() {
  const supabase = getSupabaseClient();

  const { error } = await supabase
    .from("canvas_documents")
    .select("id")
    .limit(1);

  if (error) throw error;
}

export async function createCanvasDocument(input: NewCanvasDocument) {
  const id = input.id;
  const asset = await uploadOriginalImage(id, input.file);
  invalidateStorageLibraryCache();
  const imageUrl = `${getCanvasAssetUrl(asset.storagePath, asset.storageBucket)}?v=${Date.now()}`;
  const scene = structuredClone(input.scene);
  const sceneObjects = scene.objects;
  const supabase = getSupabaseClient();
  console.log("createCanvasDocument scene:", supabase);
  if (Array.isArray(sceneObjects)) {
    for (const sceneObject of sceneObjects) {
      if (!sceneObject || typeof sceneObject !== "object") continue;
      const object = sceneObject as Record<string, unknown>;
      if (
        object.collabId === input.originalImageObjectId &&
        !input.originalImageIsModified
      ) {
        object.src = imageUrl;
        object.crossOrigin = "anonymous";
      }
    }
  }
  const initialDocument: CanvasDocumentState = {
    width: input.width,
    height: input.height,
    scene,
    originalImageObjectId: input.originalImageObjectId,
    tombstones: [],
  };
  let workspaceId = input.workspaceId;
  if (!workspaceId) {
    const { data: workspace, error: workspaceError } = await supabase
      .from("canvas_workspaces")
      .insert({ name: input.name })
      .select("id")
      .single();
    if (workspaceError) throw workspaceError;
    workspaceId = workspace.id;
  }
  const { data, error } = await supabase
    .from("canvas_documents")
    .insert({
      id,
      workspace_id: workspaceId,
      name: input.name,
      storage_path: asset.storagePath,
      storage_bucket: asset.storageBucket,
      document: initialDocument as unknown as Json,
      //   version: 1,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data as CanvasDocument;
}

export async function replaceCanvasDocument(input: NewCanvasDocument) {
  const supabase = getSupabaseClient();
  const { data: current, error: currentError } = await supabase
    .from("canvas_documents")
    .select("*")
    .eq("id", input.id)
    .single();
  if (currentError) throw currentError;

  const document = current as CanvasDocument;
  const storageBucket = document.storage_bucket || CANVAS_STORAGE_BUCKET;
  const asset = document.storage_path
    ? { storagePath: document.storage_path, storageBucket }
    : await uploadOriginalImage(input.id, input.file);
  if (document.storage_path) {
    await replaceOriginalImage(asset.storagePath, storageBucket, input.file);
    if (storageBucket === CANVAS_STORAGE_BUCKET) invalidateStorageLibraryCache();
  }

  const imageUrl = `${getCanvasAssetUrl(asset.storagePath, asset.storageBucket)}?v=${Date.now()}`;
  const scene = structuredClone(input.scene);
  const sceneObjects = scene.objects;
  if (Array.isArray(sceneObjects)) {
    for (const sceneObject of sceneObjects) {
      if (!sceneObject || typeof sceneObject !== "object") continue;
      const object = sceneObject as Record<string, unknown>;
      if (
        object.collabId === input.originalImageObjectId &&
        !input.originalImageIsModified
      ) {
        object.src = imageUrl;
        object.crossOrigin = "anonymous";
      }
    }
  }
  const nextDocument: CanvasDocumentState = {
    width: input.width,
    height: input.height,
    scene,
    originalImageObjectId: input.originalImageObjectId,
    tombstones: [],
  };
  let latestDocument = document;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await supabase
      .from("canvas_documents")
      .update({
        name: input.name,
        storage_path: asset.storagePath,
        storage_bucket: asset.storageBucket,
        document: nextDocument as unknown as Json,
        version: latestDocument.version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id)
      .eq("version", latestDocument.version)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (data) return data as CanvasDocument;

    const { data: refreshed, error: refreshError } = await supabase
      .from("canvas_documents")
      .select("*")
      .eq("id", input.id)
      .single();
    if (refreshError) throw refreshError;
    latestDocument = refreshed as CanvasDocument;
  }

  throw new Error("This page changed repeatedly while its image was replaced. Retry the upload.");
}

export async function createBlankCanvasDocument(input: {
  id: string;
  workspaceId?: string;
  name: string;
  width: number;
  height: number;
  document?: CanvasDocumentState;
}) {
  const supabase = getSupabaseClient();
  let workspaceId = input.workspaceId;
  if (!workspaceId) {
    const { data: workspace, error: workspaceError } = await supabase
      .from("canvas_workspaces")
      .insert({ name: input.name })
      .select("id")
      .single();
    if (workspaceError) throw workspaceError;
    workspaceId = workspace.id;
  }

  const { data, error } = await supabase
    .from("canvas_documents")
    .insert({
      id: input.id,
      workspace_id: workspaceId,
      name: input.name,
      storage_path: "",
      storage_bucket: CANVAS_STORAGE_BUCKET,
      document: input.document ?? {
        width: input.width,
        height: input.height,
        scene: { version: "6.9.0", objects: [] },
        originalImageObjectId: "",
        tombstones: [],
      } satisfies CanvasDocumentState as unknown as Json,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data as CanvasDocument;
}

export async function openCanvasDocument(documentId: string) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("canvas_documents")
    .select("*")
    .eq("id", documentId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("No shared document exists with that ID.");

  const document = data as CanvasDocument;
  return {
    document,
    imageUrl: document.storage_path
      ? `${getCanvasAssetUrl(
          document.storage_path,
          document.storage_bucket || CANVAS_STORAGE_BUCKET,
        )}?v=${encodeURIComponent(document.updated_at)}`
      : "",
  };
}
export type CanvasWorkspaceShare = {
  workspace_id: string;
  email: string;
  created_at: string;
};

export async function getCanvasWorkspaceName(workspaceId: string) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("canvas_workspaces")
    .select("name")
    .eq("id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data?.name ?? "";
}

export async function listCanvasWorkspaceShares(workspaceId: string) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("canvas_workspace_shares")
    .select("workspace_id,email,created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CanvasWorkspaceShare[];
}

export async function shareCanvasWorkspace(workspaceId: string, email: string) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("share_canvas_workspace_by_email", {
    p_workspace_id: workspaceId,
    p_email: email.trim(),
  });
  if (error) throw error;
  return data as string;
}

export async function unshareCanvasWorkspace(workspaceId: string, email: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("canvas_workspace_shares")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("email", email);
  if (error) throw error;
}
export async function renameCanvasWorkspace(workspaceId: string, name: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("canvas_workspaces")
    .update({ name, updated_at: new Date().toISOString() })
    .eq("id", workspaceId);
  if (error) throw error;
}

export async function saveCanvasWorkspacePageOrder(workspaceId: string, pageOrder: string[]) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("canvas_workspaces")
    .update({ page_order: pageOrder, updated_at: new Date().toISOString() })
    .eq("id", workspaceId);
  if (error) throw error;
}

export async function listCanvasDocuments(): Promise<CanvasLibraryItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("canvas_documents")
    .select("id,workspace_id,name,storage_path,storage_bucket,updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);
  console.log("listCanvasDocuments count:", data?.length ?? 0);
  if (error) {
    console.error("Canvas documents query failed:", {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
      error,
    });
    throw error;
  }
  const documents = await Promise.all((data ?? []).map(async (document: any) => {
    const item = document as CanvasDocument;
    const scenePreviewUrl = await getScenePreviewUrl(item);
    const pagePreviews = getPagePreviewUrls(item.document?.pages, scenePreviewUrl);
    return {
      id: item.id,
      workspace_id: item.workspace_id,
      name: item.name,
      storage_path: item.storage_path,
      storage_bucket: item.storage_bucket,
      created_at: item.created_at,
      updated_at: item.updated_at,
      imageUrl: scenePreviewUrl || (item.storage_path
        ? getCanvasAssetUrl(item.storage_path, item.storage_bucket)
        : ""),
      pagePreviews,
      pageCount: pagePreviews.length,
    };
  }));

  return documents;
}

export async function listCanvasLibrarySnapshot(): Promise<{
  items: CanvasLibraryItem[];
  workspaces: CanvasWorkspaceLibraryItem[];
}> {
  const supabase = getSupabaseClient();
  const [{ data: userData }, { data: workspaces, error: workspacesError }, { data: documents, error: documentsError }] =    await Promise.all([
    
       supabase.auth.getUser(),
       supabase
        .from("canvas_workspaces")
        .select("id,name,owner_user_id,created_at,updated_at,page_order")
        .order("updated_at", { ascending: false }),
      supabase
        .from("canvas_documents")
        .select("id,workspace_id,name,storage_path,storage_bucket,created_at,updated_at,document")
        .order("created_at", { ascending: true }),
    ]);

  if (workspacesError) throw workspacesError;
  if (documentsError) throw documentsError;

  const documentRows = documents ?? [];
  return {
    items: mapCanvasLibraryRows(documentRows),
    workspaces: await mapCanvasWorkspaceRows(
      workspaces ?? [],
      documentRows,
      userData.user?.id ?? "",
    ),
  };
}

export async function listCanvasWorkspaces(): Promise<CanvasWorkspaceLibraryItem[]> {
  const supabase = getSupabaseClient();
  const [{ data: userData }, { data: workspaces, error: workspacesError }, { data: documents, error: documentsError }] = await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("canvas_workspaces")
        .select("id,name,owner_user_id,created_at,updated_at,page_order")
        .order("updated_at", { ascending: false }),
      supabase
        .from("canvas_documents")
        .select("id,workspace_id,name,storage_path,storage_bucket,created_at,updated_at,document")
        .order("created_at", { ascending: true }),
    ]);

  if (workspacesError) throw workspacesError;
  if (documentsError) throw documentsError;

 return await mapCanvasWorkspaceRows(
    workspaces ?? [],
    documents ?? [],
    userData.user?.id ?? "",
  );}

export async function listOriginalImagesFromStorage(): Promise<
  CanvasLibraryItem[]
> {
  if (
    storageLibraryCache &&
    Date.now() - storageLibraryCache.loadedAt < STORAGE_LIBRARY_CACHE_MS
  ) {
    return storageLibraryCache.items;
  }
  if (storageLibraryRequest) return storageLibraryRequest;

  const cacheVersion = storageLibraryCacheVersion;
  const request = (async () => {
  const supabase = getSupabaseClient();
  const storage = supabase.storage.from(CANVAS_STORAGE_BUCKET);
  const { data: folders, error: foldersError } = await storage.list("", {
    limit: 100,
    sortBy: { column: "name", order: "asc" },
  });
  if (foldersError) throw foldersError;

  const documentFolders = (folders ?? [])
    .filter((entry: any) => !entry.id && /^[0-9a-f-]{36}$/i.test(entry.name))
    .slice(0, 100);
  const originalLists = await Promise.all(
    documentFolders.map(async (folder: any) => {
      const { data, error } = await storage.list(`${folder.name}/original`, {
        limit: 100,
      });
      if (error) return [];
      return (data ?? [])
        .filter((file: any) => Boolean(file.id))
        .map((file: any) => {
          const storagePath = `${folder.name}/original/${file.name}`;
          return {
            id: folder.name,
            name: file.name.replace(/\.[^.]+$/, "") || "Untitled image",
            storage_path: storagePath,
            storage_bucket: CANVAS_STORAGE_BUCKET,
            updated_at:
              file.updated_at || file.created_at || new Date().toISOString(),
            imageUrl: getCanvasAssetUrl(storagePath),
            storageOnly: true,
          } satisfies CanvasLibraryItem;
        });
    }),
  );

  const items = originalLists
    .flat()
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at));
  if (cacheVersion === storageLibraryCacheVersion) {
    storageLibraryCache = { loadedAt: Date.now(), items };
  }
  return items;
  })();
  storageLibraryRequest = request;
  try {
    return await request;
  } finally {
    if (storageLibraryRequest === request) storageLibraryRequest = null;
  }
}

export async function saveCanvasDocument(
  documentId: string,
  document: CanvasDocumentState,
  expectedVersion: number,
): Promise<CanvasDocumentSaveResult> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .rpc("save_canvas_document", {
      p_id: documentId,
      p_document: document as unknown as Json,
      p_expected_version: expectedVersion,
    })
    .select("id,name,version,updated_at");

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row)
    throw new Error("The document version changed before this save completed.");
  return row as unknown as CanvasDocumentSaveResult;
}

export async function deleteCanvasDocument(
  documentId: string | undefined,
  fallbackSources: string[] = [],
  onDeleted?: () => void,
) {
  const supabase = getSupabaseClient();
  let document: {
    id: string;
    storage_path: string;
    storage_bucket: string;
    document: CanvasDocumentState;
  } | null = null;
  if (documentId) {
    const { data, error } = await supabase
      .from("canvas_documents")
      .select("id,storage_path,storage_bucket,document")
      .eq("id", documentId)
      .maybeSingle();
    if (error) throw error;
    document = data;
  }

  const bucketName = document?.storage_bucket || CANVAS_STORAGE_BUCKET;
  const bucket = supabase.storage.from(bucketName);
  const scene = (document?.document as CanvasDocumentState | undefined)?.scene;
  const objects = scene?.objects;
  const sceneSources = Array.isArray(objects)
    ? objects.flatMap((value) => {
        if (!value || typeof value !== "object") return [];
        const source = (value as Record<string, unknown>).src;
        return typeof source === "string" ? [source] : [];
      })
    : [];
  if (document && documentId) {
    const { error: deleteError } = await supabase
      .from("canvas_documents")
      .delete()
      .eq("id", documentId);
    if (deleteError) throw deleteError;
  }

  const deleted = Boolean(document) || Boolean(documentId) || fallbackSources.length > 0;
  if (deleted) onDeleted?.();

  let storageCleanupError: string | undefined;
  try {
    const storagePaths = await collectPageStoragePaths(
      documentId,
      bucketName,
      document?.storage_path,
      [...sceneSources, ...fallbackSources],
      async (path, offset) => {
        const { data, error } = await bucket.list(path, { limit: 1000, offset });
        return { data, error };
      },
    );

    if (storagePaths.length) {
      const { error } = await bucket.remove(storagePaths);
      if (error) storageCleanupError = error.message;
      else if (bucketName === CANVAS_STORAGE_BUCKET) invalidateStorageLibraryCache();
    }
  } catch (error) {
    storageCleanupError = error instanceof Error ? error.message : "Storage cleanup failed.";
  }

  return { deleted, storageCleanupError };
}

export async function deleteCanvasWorkspace(workspaceId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { data: documents, error: documentsError } = await supabase
    .from("canvas_documents")
    .select("id")
    .eq("workspace_id", workspaceId);
  if (documentsError) throw documentsError;

  for (const document of documents ?? []) {
    await deleteCanvasDocument(document.id);
  }

  const { error: workspaceError } = await supabase
    .from("canvas_workspaces")
    .delete()
    .eq("id", workspaceId);
  if (workspaceError) throw workspaceError;
}
