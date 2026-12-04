import { StaticCanvas } from "fabric";
import type { Json } from "./types";
import {
  CANVAS_STORAGE_BUCKET,
  getCanvasAssetUrl,
  uploadOriginalImage,
} from "./canvasStorageService";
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
> & {
  workspace_id?: string;
  created_at?: string;
  imageUrl: string;
  pagePreviews?: string[];
  pageDocumentIds?: string[];
  pageCount?: number;
  storageOnly?: boolean;
};

export type CanvasDocumentState = {
  width: number;
  height: number;
  scene: Record<string, unknown>;
  originalImageObjectId: string;
  tombstones: Array<{ objectId: string; timestamp: string; clientId: string }>;
  pages?: PersistedEditorPages;
};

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

async function getScenePreviewUrl(documentRecord: CanvasDocument) {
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
  console.log("createCanvasDocument asset:", asset);
  const imageUrl = getCanvasAssetUrl(asset.storagePath, asset.storageBucket);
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
    imageUrl: getCanvasAssetUrl(
      document.storage_path,
      document.storage_bucket || CANVAS_STORAGE_BUCKET,
    ),
  };
}

export async function listCanvasDocuments(): Promise<CanvasLibraryItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("canvas_documents")
    .select("id,workspace_id,name,storage_path,storage_bucket,created_at,updated_at,document")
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

  return groupCanvasDocumentsByWorkspace(documents);
}

export async function listOriginalImagesFromStorage(): Promise<
  CanvasLibraryItem[]
> {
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

  return originalLists
    .flat()
    .sort((left: any, right: any) => right.updated_at.localeCompare(left.updated_at));
}

async function listCanvasStoragePaths(bucket: string, directory: string): Promise<string[]> {
  const storage = getSupabaseClient().storage.from(bucket);
  const { data, error } = await storage.list(directory, { limit: 1000 });
  if (error) throw error;

  const nestedPaths = await Promise.all((data ?? []).map(async (entry) => {
    const path = `${directory}/${entry.name}`;
    return entry.id ? [path] : listCanvasStoragePaths(bucket, path);
  }));
  return nestedPaths.flat();
}

export async function deleteCanvasDocument(documentId: string, storageOnly = false) {
  const supabase = getSupabaseClient();
  let document: { workspace_id: string; storage_bucket: string } | null = null;

  if (!storageOnly) {
    const { data, error } = await supabase
      .from("canvas_documents")
      .select("workspace_id,storage_bucket")
      .eq("id", documentId)
      .maybeSingle();
    if (error) throw error;
    document = data;
  }

  const bucket = document?.storage_bucket || CANVAS_STORAGE_BUCKET;
  const storagePaths = await listCanvasStoragePaths(bucket, documentId);
  for (let index = 0; index < storagePaths.length; index += 100) {
    const { error } = await supabase.storage
      .from(bucket)
      .remove(storagePaths.slice(index, index + 100));
    if (error) throw error;
  }

  if (!document) return;

  const { error: deleteError } = await supabase
    .from("canvas_documents")
    .delete()
    .eq("id", documentId);
  if (deleteError) throw deleteError;

  const { count, error: countError } = await supabase
    .from("canvas_documents")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", document.workspace_id);
  if (countError) throw countError;

  if (count === 0) {
    const { error: workspaceError } = await supabase
      .from("canvas_workspaces")
      .delete()
      .eq("id", document.workspace_id);
    if (workspaceError) throw workspaceError;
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

export async function renameCanvasWorkspace(workspaceId: string, name: string) {
  const supabase = getSupabaseClient();
  const { error: documentsError } = await supabase
    .from("canvas_documents")
    .update({ name })
    .eq("workspace_id", workspaceId);
  if (documentsError) throw documentsError;

  const { error: workspaceError } = await supabase
    .from("canvas_workspaces")
    .update({ name, updated_at: new Date().toISOString() })
    .eq("id", workspaceId);
  if (workspaceError) throw workspaceError;
}
