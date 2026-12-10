import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preparePageDocumentScene } from './pageDocumentState.ts'

test('duplicate page scene preserves object properties and creates fresh IDs', () => {
  const source = {
    version: '6.9.0',
    objects: [
      {
        type: 'Image',
        isBaseImage: true,
        collabId: 'source-image',
        collabUpdatedAt: 'old-clock',
        angle: 28,
        src: 'source-image-url',
      },
      {
        type: 'rect',
        collabId: 'source-shape',
        collabUpdatedBy: 'source-client',
        left: 140,
        top: 80,
      },
    ],
  }
  let nextId = 0

  const duplicate = preparePageDocumentScene(source, 'duplicate-image', () => `duplicate-object-${++nextId}`)

  assert.deepEqual(duplicate.objects, [
    {
      type: 'Image',
      isBaseImage: true,
      collabId: 'duplicate-image',
      angle: 28,
      src: 'source-image-url',
    },
    {
      type: 'rect',
      collabId: 'duplicate-object-1',
      left: 140,
      top: 80,
    },
  ])
  assert.equal(source.objects[0].collabId, 'source-image')
})