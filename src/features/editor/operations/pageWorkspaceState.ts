export function movePageAfter(
  order: Array<number | null>,
  pageId: number | null,
  afterPageId: number | null,
): Array<number | null> {
  if (pageId === afterPageId) return order

  const pageIndex = order.indexOf(pageId)
  if (pageIndex === -1 || !order.includes(afterPageId)) return order

  const nextOrder = [...order]
  nextOrder.splice(pageIndex, 1)
  const anchorIndex = nextOrder.indexOf(afterPageId)
  nextOrder.splice(anchorIndex + 1, 0, pageId)
  return nextOrder
}

export function resolvePageDragSource(
  pageId: number | null,
  activePageId: number | null,
  activeCanvasSource: string,
  savedPreview: string,
  imageSource: string,
): string {
  if (pageId === activePageId && activeCanvasSource) return activeCanvasSource
  return savedPreview || imageSource
}

export function enqueuePageOperation<T>(
  queue: { current: Promise<unknown> },
  operation: () => Promise<T>,
): Promise<T> {
  const result = queue.current.then(operation)
  queue.current = result.then(() => undefined, () => undefined)
  return result
}

export async function resolvePageDocumentId(
  documentId: string | undefined,
  pendingDocument: Promise<string | undefined> | undefined,
): Promise<string | undefined> {
  return documentId || await pendingDocument
}

export function excludeDeletedPageDocuments<T extends { documentId?: string }>(
  pages: T[],
  deletedDocumentIds: Set<string>,
): T[] {
  return pages.filter((page) => !page.documentId || !deletedDocumentIds.has(page.documentId))
}

export function getPageDimensions<T extends { width?: number; height?: number; snapshot?: string }>(page: T) {
  if (page.snapshot) {
    try {
      const snapshot = JSON.parse(page.snapshot) as { width?: unknown; height?: unknown }
      if (
        typeof snapshot.width === 'number' && Number.isFinite(snapshot.width) && snapshot.width > 0 &&
        typeof snapshot.height === 'number' && Number.isFinite(snapshot.height) && snapshot.height > 0
      ) return { width: snapshot.width, height: snapshot.height }
    } catch {
      // Older drafts may not contain a valid page snapshot.
    }
  }
  return {
    width: typeof page.width === 'number' && page.width > 0 ? page.width : 1200,
    height: typeof page.height === 'number' && page.height > 0 ? page.height : 800,
  }
}

export function attachPageDocumentId<T extends { id: number; documentId?: string }>(
  pages: T[],
  pageId: number,
  documentId: string,
): T[] {
  return pages.map((page) => page.id === pageId ? { ...page, documentId } : page)
}

export function mapDocumentOrderToPageIds(
  documentIds: string[],
  firstPageDocumentId: string,
  pages: Array<{ id: number; documentId?: string }>,
): Array<number | null> {
  const pageIdByDocumentId = new Map(
    pages.flatMap((page) => page.documentId ? [[page.documentId, page.id] as const] : []),
  )
  const order: Array<number | null> = []
  for (const documentId of documentIds) {
    const pageId = documentId === firstPageDocumentId
      ? null
      : pageIdByDocumentId.get(documentId)
    if ((pageId !== undefined || documentId === firstPageDocumentId) && !order.includes(pageId ?? null)) {
      order.push(pageId ?? null)
    }
  }
  if (!order.includes(null)) order.unshift(null)
  pages.forEach((page) => {
    if (!order.includes(page.id)) order.push(page.id)
  })
  return order
}

export function mapPageIdsToDocumentOrder(
  pageIds: Array<number | null>,
  firstPageDocumentId: string,
  pages: Array<{ id: number; documentId?: string }>,
): string[] | null {
  const documentIdByPageId = new Map(
    pages.flatMap((page) => page.documentId ? [[page.id, page.documentId] as const] : []),
  )
  const order: string[] = []
  for (const pageId of pageIds) {
    const documentId = pageId === null ? firstPageDocumentId : documentIdByPageId.get(pageId)
    if (!documentId) return null
    if (!order.includes(documentId)) order.push(documentId)
  }
  return order
}