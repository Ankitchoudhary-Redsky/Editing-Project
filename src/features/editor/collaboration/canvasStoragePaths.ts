export type StorageEntry = { name: string; id?: string | null };
export type StorageList = (
  path: string,
  offset: number,
) => Promise<{ data: StorageEntry[] | null; error: { message: string } | null }>;

export function getCanvasStoragePath(source: string, bucketName: string): string {
  try {
    const pathname = new URL(source).pathname;
    const marker = "/object/";
    const markerIndex = pathname.indexOf(marker);
    if (markerIndex < 0) return "";
    const segments = pathname.slice(markerIndex + marker.length).split("/");
    const bucketIndex = segments[0] === "public" || segments[0] === "sign" || segments[0] === "authenticated"
      ? 1
      : 0;
    if (decodeURIComponent(segments[bucketIndex] ?? "") !== bucketName) return "";
    return segments.slice(bucketIndex + 1).map(decodeURIComponent).join("/");
  } catch {
    return "";
  }
}

export async function collectPageStoragePaths(
  documentId: string | undefined,
  bucketName: string,
  rowStoragePath: string | null | undefined,
  sceneSources: string[],
  list: StorageList,
): Promise<string[]> {
  const ownedPrefix = documentId ? `${documentId}/` : "";
  const paths = new Set(documentId ? await collectDocumentStoragePaths(documentId, list) : []);
  if (rowStoragePath && ownedPrefix && rowStoragePath.startsWith(ownedPrefix)) {
    paths.add(rowStoragePath);
  }
  sceneSources.forEach((source) => {
    const path = getCanvasStoragePath(source, bucketName);
    if (path && ownedPrefix && path.startsWith(ownedPrefix)) paths.add(path);
  });
  return [...paths];
}

export async function collectDocumentStoragePaths(
  documentId: string,
  list: StorageList,
): Promise<string[]> {
  const paths: string[] = [];
  const visit = async (folder: string): Promise<void> => {
    let offset = 0;
    while (true) {
      const { data, error } = await list(folder, offset);
      if (error) throw new Error(error.message);
      const entries = data ?? [];
      for (const entry of entries) {
        const path = `${folder}/${entry.name}`;
        if (entry.id) paths.push(path);
        else await visit(path);
      }
      if (entries.length < 1000) break;
      offset += entries.length;
    }
  };

  await visit(documentId);
  return paths;
}