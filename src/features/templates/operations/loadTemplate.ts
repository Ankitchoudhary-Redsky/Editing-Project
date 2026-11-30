import type { Canvas } from 'fabric'
import { DEFAULT_PAGE_HEIGHT, DEFAULT_PAGE_WIDTH } from '../../editor/model/constants'
import '../../editor/operations/EditableThreeDShape'
import '../../editor/operations/EditableThreeDEmoji'
import type { EditorTemplate } from '../model/template.types'
import { loadTemplateAsset } from '../services/templateStorage'
import { hydrateTemplateFabricData } from '../services/templateSerializer'

const loadGeneration = new WeakMap<Canvas, number>()
const loadQueue = new WeakMap<Canvas, Promise<void>>()

export async function loadTemplate(
  canvas: Canvas,
  template: EditorTemplate,
  options: { nativeSize?: boolean } = {},
): Promise<boolean> {
  const generation = (loadGeneration.get(canvas) ?? 0) + 1
  loadGeneration.set(canvas, generation)
  const previousLoad = loadQueue.get(canvas) ?? Promise.resolve()

  const operation = previousLoad.catch(() => {}).then(async () => {
    if (loadGeneration.get(canvas) !== generation) return false
    const fabricData = await hydrateTemplateFabricData(template, loadTemplateAsset)
    const scene = fabricData.scene
    if (!Array.isArray(scene.objects)) throw new Error('This template has no editable Fabric objects.')
    const previous = {
      width: canvas.getWidth(),
      height: canvas.getHeight(),
      scene: canvas.toObject([
        'name', 'textAnimation', 'shapeId', 'textParentId', 'textParentWidth',
        'textParentHeight', 'textParentFontSize', 'imageParentId', 'threeDType',
        'threeDShapeKind', 'threeDCharacter', 'threeDEmoji', 'threeDColor',
        'threeDRotationX', 'threeDRotationY', 'threeDRotationZ', 'emojiId',
        'emojiModelPath', 'emojiRotationX', 'emojiRotationY', 'emojiRotationZ',
      ]),
    }

    try {
      canvas.discardActiveObject()
      const targetWidth = options.nativeSize ? fabricData.width : DEFAULT_PAGE_WIDTH
      const targetHeight = options.nativeSize ? fabricData.height : DEFAULT_PAGE_HEIGHT
      canvas.setDimensions({ width: targetWidth, height: targetHeight })
      await canvas.loadFromJSON(scene as Parameters<Canvas['loadFromJSON']>[0])
      if (loadGeneration.get(canvas) !== generation) return false
      const scale = Math.min(
        targetWidth / fabricData.width,
        targetHeight / fabricData.height,
      )
      const offsetX = (targetWidth - fabricData.width * scale) / 2
      const offsetY = (targetHeight - fabricData.height * scale) / 2
      canvas.getObjects().forEach((object) => object.setCoords())
      canvas.getObjects().forEach((object) => {
        object.set({
          left: (object.left ?? 0) * scale + offsetX,
          top: (object.top ?? 0) * scale + offsetY,
          scaleX: (object.scaleX ?? 1) * scale,
          scaleY: (object.scaleY ?? 1) * scale,
        })
        object.setCoords()
      })
      canvas.requestRenderAll()
      return true
    } catch (error) {
      canvas.setDimensions({ width: previous.width, height: previous.height })
      try {
        await canvas.loadFromJSON(previous.scene as Parameters<Canvas['loadFromJSON']>[0])
        canvas.requestRenderAll()
      } catch {
        throw new Error('The template could not be loaded and the previous design could not be restored.')
      }
      throw new Error(error instanceof Error ? error.message : 'This template could not be loaded.', { cause: error })
    }
  })

  loadQueue.set(canvas, operation.then(() => undefined, () => undefined))
  return operation
}