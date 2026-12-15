import type { Canvas } from 'fabric'
import type { ExportFormat } from '../model/types'
import { drawProjectWatermark } from './projectWatermark'

export async function createEditorPreview(
  canvas: Canvas,
  includeWatermark: boolean,
) {
  const lassoPreviews = canvas.getObjects().filter(
    (object) => object.get('name') === '__pixel_studio_lasso_preview__',
  )
  const previousVisibility = lassoPreviews.map((object) => object.visible)

  lassoPreviews.forEach((object) => {
    object.visible = false
  })

  const output = (() => {
    try {
      return canvas.toCanvasElement(1)
    } finally {
      lassoPreviews.forEach((object, index) => {
        object.visible = previousVisibility[index]
      })
      canvas.requestRenderAll()
    }
  })()

  if (includeWatermark) await drawProjectWatermark(output)
  return output.toDataURL('image/png')
}

export async function createAnimatedCanvasPreview(
  canvas: Canvas,
  watermark: boolean,
): Promise<Blob> {
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    throw new Error('Animated preview is not supported in this browser.')
  }

  const width = Math.max(2, canvas.getWidth())
  const height = Math.max(2, canvas.getHeight())
  const outputCanvas = document.createElement('canvas')
  outputCanvas.width = width
  outputCanvas.height = height
  const context = outputCanvas.getContext('2d')
  if (!context) throw new Error('Could not prepare animated preview.')

  let watermarkCanvas: HTMLCanvasElement | null = null
  if (watermark) {
    watermarkCanvas = document.createElement('canvas')
    watermarkCanvas.width = width
    watermarkCanvas.height = height
    await drawProjectWatermark(watermarkCanvas)
  }

  const stream = outputCanvas.captureStream(24)
  const tracks = stream.getTracks()
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type))
  if (!mimeType) {
    tracks.forEach((track) => track.stop())
    throw new Error('Animated preview is not supported by this browser.')
  }

  const recorder = new MediaRecorder(stream, { mimeType })
  const chunks: BlobPart[] = []
  let animationFrame = 0
  let timeoutId = 0

  const recording = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data)
    }
    recorder.onerror = () => reject(new Error('Could not record animated preview.'))
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))

    const drawFrame = () => {
      context.clearRect(0, 0, width, height)
      context.drawImage(canvas.lowerCanvasEl, 0, 0, width, height)
      if (watermarkCanvas) context.drawImage(watermarkCanvas, 0, 0)
      animationFrame = requestAnimationFrame(drawFrame)
    }

    recorder.start(100)
    drawFrame()
    timeoutId = window.setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop()
    }, 2800)
  })

  try {
    return await recording
  } finally {
    window.clearTimeout(timeoutId)
    cancelAnimationFrame(animationFrame)
    tracks.forEach((track) => track.stop())
  }
}

export async function downloadEditorImage(
  canvas: Canvas,
  projectName: string,
  format: ExportFormat,
  scale: number,
  includeWatermark: boolean,
) {
  const output = canvas.toCanvasElement(scale)
  const context = output.getContext('2d')
  if (!context) throw new Error('Could not prepare the export image.')

  if (format === 'jpeg') {
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, output.width, output.height)
    context.globalCompositeOperation = 'source-over'
  }

  if (includeWatermark) await drawProjectWatermark(output)
  const data = output.toDataURL(
    format === 'jpeg' ? 'image/jpeg' : 'image/png',
    format === 'jpeg' ? 0.94 : 1,
  )
  const link = document.createElement('a')
  const safeName = projectName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pixel-studio-design'
  link.href = data
  link.download = `${safeName}.${format === 'jpeg' ? 'jpg' : 'png'}`
  link.click()
}