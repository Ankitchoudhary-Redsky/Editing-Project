import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  collectDocumentStoragePaths,
  collectPageStoragePaths,
  getCanvasStoragePath,
} from './canvasStoragePaths.ts'

test('storage cleanup enumerates only files inside the selected page folder', async () => {
  const entries = new Map([
    ['page-a', [
      { name: 'original', id: null },
      { name: 'assets', id: null },
    ]],
    ['page-a/original', [{ name: 'photo.png', id: 'file-original' }]],
    ['page-a/assets', [{ name: 'revision.png', id: 'file-asset' }]],
  ])
  const requestedFolders = []

  const paths = await collectDocumentStoragePaths('page-a', async (folder, offset) => {
    requestedFolders.push(folder)
    assert.equal(offset, 0)
    return { data: entries.get(folder) ?? [], error: null }
  })

  assert.deepEqual(paths.sort(), [
    'page-a/assets/revision.png',
    'page-a/original/photo.png',
  ])
  assert.deepEqual(requestedFolders.sort(), ['page-a', 'page-a/assets', 'page-a/original'])
  assert.equal(paths.some((path) => path.startsWith('page-b/')), false)
})

test('storage cleanup fails before deleting when listing the page folder fails', async () => {
  await assert.rejects(
    collectDocumentStoragePaths('page-a', async () => ({
      data: null,
      error: { message: 'permission denied' },
    })),
    /permission denied/,
  )
})

test('page cleanup includes only row path and scene assets owned by the page', async () => {
  const paths = await collectPageStoragePaths(
    'page-a',
    'canvas-originals',
    'page-a/original/photo.png',
    [
      'https://project.supabase.co/storage/v1/object/public/canvas-originals/page-a/assets/shape%20one.png',
      'https://project.supabase.co/storage/v1/object/sign/canvas-originals/page-a/original/photo.png?token=abc',
      'https://project.supabase.co/storage/v1/object/public/canvas-originals/page-b/original/shared.png',
      'https://project.supabase.co/storage/v1/object/public/other-bucket/page-b/image.png',
    ],
    async () => ({ data: [], error: null }),
  )

  assert.deepEqual(paths.sort(), [
    'page-a/assets/shape one.png',
    'page-a/original/photo.png',
  ])
})

test('page cleanup can remove a cached Storage URL when its row is missing', async () => {
  const paths = await collectPageStoragePaths(
    'deleted-page',
    'canvas-originals',
    undefined,
    [
      'https://project.supabase.co/storage/v1/object/public/canvas-originals/deleted-page/original/cached.png',
      'https://project.supabase.co/storage/v1/object/public/canvas-originals/page-one/original/shared.png',
    ],
    async () => ({ data: [], error: null }),
  )
  assert.deepEqual(paths, ['deleted-page/original/cached.png'])
})

test('a page with no remote ID cannot delete a referenced shared Storage URL', async () => {
  const paths = await collectPageStoragePaths(
    undefined,
    'canvas-originals',
    undefined,
    ['https://project.supabase.co/storage/v1/object/public/canvas-originals/page-one/original/photo.png'],
    async () => ({ data: [], error: null }),
  )
  assert.deepEqual(paths, [])
})

test('storage URL parser ignores URLs outside the configured bucket', () => {
  assert.equal(
    getCanvasStoragePath('https://project.supabase.co/storage/v1/object/public/canvas-originals/a%20b.png', 'canvas-originals'),
    'a b.png',
  )
  assert.equal(
    getCanvasStoragePath('https://project.supabase.co/storage/v1/object/public/other/a.png', 'canvas-originals'),
    '',
  )
})