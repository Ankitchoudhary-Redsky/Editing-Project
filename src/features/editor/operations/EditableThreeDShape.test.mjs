import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createThreeDRotationControl } from './EditableThreeDShape.ts'

function createRotationTarget(changed) {
  const events = []
  const target = {
    canvas: {
      fire(name, event) {
        events.push({ name, event })
      },
    },
    finishRotationDrag: () => changed,
  }
  return { target, events }
}

test('completed custom 3D rotation emits one Fabric object modification', () => {
  const control = createThreeDRotationControl(() => true)
  const { target, events } = createRotationTarget(true)

  control.mouseUpHandler?.({}, { target }, 0, 0)

  assert.equal(events.length, 1)
  assert.equal(events[0].name, 'object:modified')
  assert.equal(events[0].event.target, target)
})

test('custom 3D rotation without movement emits no modification', () => {
  const control = createThreeDRotationControl(() => true)
  const { target, events } = createRotationTarget(false)

  control.mouseUpHandler?.({}, { target }, 0, 0)

  assert.equal(events.length, 0)
})