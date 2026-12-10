import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  attachPageDocumentId,
  enqueuePageOperation,
  excludeDeletedPageDocuments,
  getPageDimensions,
  mapDocumentOrderToPageIds,
  mapPageIdsToDocumentOrder,
  movePageAfter,
  resolvePageDocumentId,
  resolvePageDragSource,
} from './pageWorkspaceState.ts'

test('duplicate placement inserts after its source using the current order', () => {
  assert.deepEqual(movePageAfter([null, 2, 3, 4], 4, 2), [null, 2, 4, 3])
})

test('moving an added page after Page 1 preserves Page 1 identity', () => {
  assert.deepEqual(movePageAfter([null, 2, 3], 3, null), [null, 3, 2])
})

test('page ordering is unchanged when either page is missing', () => {
  const order = [null, 2, 3]
  assert.equal(movePageAfter(order, 4, 2), order)
  assert.equal(movePageAfter(order, 3, 4), order)
})

test('active-page drag uses the current rendered canvas', () => {
  assert.equal(
    resolvePageDragSource(2, 2, 'current-canvas', 'saved-preview', 'old-image'),
    'current-canvas',
  )
})

test('inactive-page drag prefers the saved canvas preview to its old image source', () => {
  assert.equal(
    resolvePageDragSource(2, null, 'active-canvas', 'saved-preview', 'old-image'),
    'saved-preview',
  )
})

test('page switches wait until an in-flight paste finishes', async () => {
  const queue = { current: Promise.resolve() }
  const events = []
  let finishPaste
  const paste = enqueuePageOperation(queue, async () => {
    events.push('paste-start')
    await new Promise((resolve) => { finishPaste = resolve })
    events.push('paste-saved')
  })
  const switchPage = enqueuePageOperation(queue, async () => {
    events.push('switch-page')
  })

  await Promise.resolve()
  assert.deepEqual(events, ['paste-start'])
  finishPaste()
  await Promise.all([paste, switchPage])
  assert.deepEqual(events, ['paste-start', 'paste-saved', 'switch-page'])
})

test('rapid page selections are serialized instead of being dropped', async () => {
  const queue = { current: Promise.resolve() }
  const selected = []
  let finishFirst
  const first = enqueuePageOperation(queue, async () => {
    selected.push('page-a-start')
    await new Promise((resolve) => { finishFirst = resolve })
    selected.push('page-a-end')
  })
  const second = enqueuePageOperation(queue, async () => {
    selected.push('page-b')
  })

  await Promise.resolve()
  assert.deepEqual(selected, ['page-a-start'])
  finishFirst()
  await Promise.all([first, second])
  assert.deepEqual(selected, ['page-a-start', 'page-a-end', 'page-b'])
})

test('deleting a page waits for its pending Supabase document ID', async () => {
  let resolveDocument
  const pendingDocument = new Promise((resolve) => { resolveDocument = resolve })
  const deletedDocumentIds = []
  const deleting = resolvePageDocumentId(undefined, pendingDocument).then((documentId) => {
    if (documentId) deletedDocumentIds.push(documentId)
  })

  assert.deepEqual(deletedDocumentIds, [])
  resolveDocument('remote-page-id')
  await deleting
  assert.deepEqual(deletedDocumentIds, ['remote-page-id'])
})

test('stale browser drafts exclude remotely deleted page documents', () => {
  const pages = [
    { id: 2, documentId: 'deleted-page' },
    { id: 3, documentId: 'surviving-page' },
    { id: 4 },
  ]
  assert.deepEqual(
    excludeDeletedPageDocuments(pages, new Set(['deleted-page'])),
    [pages[1], pages[2]],
  )
})

test('restored pages keep dimensions from their serialized snapshots', () => {
  assert.deepEqual(getPageDimensions({
    width: 1200,
    height: 800,
    snapshot: JSON.stringify({ width: 640, height: 640 }),
  }), { width: 640, height: 640 })
  assert.deepEqual(getPageDimensions({ width: 900, height: 700 }), { width: 900, height: 700 })
})

test('duplicated page records its created Supabase document ID', () => {
  const pages = [
    { id: 2, fileName: 'Page 2' },
    { id: 3, fileName: 'Page 2 copy' },
  ]
  assert.deepEqual(attachPageDocumentId(pages, 3, 'remote-copy-id'), [
    pages[0],
    { ...pages[1], documentId: 'remote-copy-id' },
  ])
})

test('shared workspace order maps to local page IDs and back', () => {
  const pages = [
    { id: 8, documentId: 'document-b' },
    { id: 3, documentId: 'document-a' },
  ]
  const order = mapDocumentOrderToPageIds(
    ['document-a', 'document-root', 'document-b'],
    'document-root',
    pages,
  )
  assert.deepEqual(order, [3, null, 8])
  assert.deepEqual(mapPageIdsToDocumentOrder(order, 'document-root', pages), [
    'document-a', 'document-root', 'document-b',
  ])
})

test('shared order preserves new local pages omitted by a peer using stale state', () => {
  assert.deepEqual(
    mapDocumentOrderToPageIds(['document-root', 'document-a'], 'document-root', [
      { id: 2, documentId: 'document-a' },
      { id: 5, documentId: 'document-new' },
    ]),
    [null, 2, 5],
  )
})