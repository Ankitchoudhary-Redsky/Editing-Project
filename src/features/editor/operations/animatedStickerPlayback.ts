import { Canvas, FabricImage, FabricObject } from 'fabric'
import type { StickerAnimationAsset } from '../model/types'
import type { StickerPreset } from '../model/stickers'
import { createEmojiStickerFrames, decodeAnimatedSticker } from './animatedStickerFrames'
import { loadStickerAnimation, saveStickerAnimation } from './projectStorage'

const stickerAnimationProperty = 'stickerAnimationId'
const stickerAnimationUrlProperty = 'stickerAnimationUrl'
const stickerEmojiProperty = 'stickerEmoji'
const stickerMotionProperty = 'stickerMotion'
const stickerAnimations = new Map<
  string,
  { frames: HTMLCanvasElement[]; delays: number[] }
>()

FabricObject.customProperties = Array.from(
  new Set([
    ...FabricObject.customProperties,
    stickerAnimationProperty,
    stickerAnimationUrlProperty,
    stickerEmojiProperty,
    stickerMotionProperty,
  ]),
)

let nextStickerAnimationId = 1
const animationGeneration = new WeakMap<FabricImage, number>()

export async function addAnimatedStickerFrames(
  fabricCanvas: Canvas,
  frameCanvases: HTMLCanvasElement[],
  delays: number[],
  width: number,
  height: number,
  asset: StickerAnimationAsset,
): Promise<void> {
  const animationId = `sticker-animation-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${nextStickerAnimationId++}`}`
  stickerAnimations.set(animationId, { frames: frameCanvases, delays })

  const sticker = new FabricImage(frameCanvases[0], {
    left: Math.max(0, (fabricCanvas.getWidth() - width) / 2),
    top: Math.max(0, (fabricCanvas.getHeight() - height) / 2),
    scaleX: Math.min(1, 180 / width),
    scaleY: Math.min(1, 180 / height),
    selectable: true,
    evented: true,
  })
  sticker.set(stickerAnimationProperty, animationId)
  if (asset.kind === 'gif') {
    sticker.set(stickerAnimationUrlProperty, await blobToDataUrl(asset.source))
  } else {
    sticker.set({
      [stickerEmojiProperty]: asset.emoji,
      [stickerMotionProperty]: asset.motion,
    })
  }

  fabricCanvas.add(sticker)
  fabricCanvas.setActiveObject(sticker)
  fabricCanvas.requestRenderAll()
  startStickerAnimation(fabricCanvas, sticker, frameCanvases, delays)

  void saveStickerAnimation(animationId, asset).catch((error) => {
    console.warn('Could not persist sticker animation:', error)
  })
}

export async function restartAnimatedStickers(canvas: Canvas): Promise<void> {
  await Promise.all(canvas.getObjects().map(async (object) => {
    const animationId = object.get(stickerAnimationProperty)
    if (typeof animationId !== 'string' || !(object instanceof FabricImage)) return

    let animation = stickerAnimations.get(animationId)
    if (!animation) {
      try {
        const sharedUrl = object.get(stickerAnimationUrlProperty)
        let asset = await loadStickerAnimation(animationId)
        if (!asset && typeof sharedUrl === 'string') {
          const response = await fetch(sharedUrl)
          if (!response.ok) throw new Error('The shared sticker asset could not be loaded.')
          asset = { kind: 'gif', source: await response.blob() }
        }
        if (!asset) {
          const emoji = object.get(stickerEmojiProperty)
          const motion = object.get(stickerMotionProperty)
          if (typeof emoji === 'string' && ['bounce', 'pulse', 'spin', 'wiggle'].includes(String(motion))) {
            asset = { kind: 'emoji', emoji, motion: motion as StickerPreset['motion'] }
          }
        }
        if (!asset || !canvas.getObjects().includes(object)) return
        const decoded = asset.kind === 'gif'
          ? await decodeAnimatedSticker(asset.source)
          : createEmojiStickerFrames(asset.emoji, asset.motion)
        animation = { frames: decoded.frameCanvases, delays: decoded.delays }
        stickerAnimations.set(animationId, animation)
      } catch {
        return
      }
    }

    if (canvas.getObjects().includes(object)) {
      startStickerAnimation(canvas, object, animation.frames, animation.delays)
    }
  }))
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new Error('The sticker animation could not be prepared for sharing.'))
    reader.onerror = () => reject(reader.error ?? new Error('The sticker animation could not be prepared for sharing.'))
    reader.readAsDataURL(blob)
  })
}

function startStickerAnimation(
  canvas: Canvas,
  sticker: FabricImage,
  frameCanvases: HTMLCanvasElement[],
  delays: number[],
): void {
  const generation = (animationGeneration.get(sticker) ?? 0) + 1
  animationGeneration.set(sticker, generation)
  let frameIndex = 0
  let elapsed = 0
  let lastTime = performance.now()

  sticker.setElement(frameCanvases[0])
  sticker.set('dirty', true)
  canvas.requestRenderAll()

  const animate = (now: number) => {
    if (animationGeneration.get(sticker) !== generation) return
    if (!canvas.getObjects().includes(sticker)) {
      animationGeneration.set(sticker, generation + 1)
      return
    }

    elapsed += now - lastTime
    lastTime = now
    const delay = Math.max(20, delays[frameIndex] || 100)
    if (elapsed >= delay) {
      elapsed %= delay
      frameIndex = (frameIndex + 1) % frameCanvases.length
      sticker.setElement(frameCanvases[frameIndex])
      sticker.set('dirty', true)
      canvas.requestRenderAll()
    }
    requestAnimationFrame(animate)
  }

  requestAnimationFrame(animate)
}