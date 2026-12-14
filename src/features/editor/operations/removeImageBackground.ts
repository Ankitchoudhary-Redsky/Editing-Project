export async function removeImageBackground(
  source: string,
  onProgress?: (message: string) => void,
): Promise<string> {
  const worker = new Worker(new URL('./removeImageBackground.worker.ts', import.meta.url), { type: 'module' })

  return new Promise<string>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      worker.terminate()
      reject(new Error('Background removal timed out. Check your internet connection and try again.'))
    }, 180_000)

    const finish = () => {
      window.clearTimeout(timeoutId)
      worker.terminate()
    }

    worker.onmessage = (event: MessageEvent<RemoveBackgroundWorkerMessage>) => {
      const message = event.data
      if (message.type === 'progress') {
        onProgress?.(message.message)
        return
      }

      finish()
      if (message.type === 'error') {
        reject(new Error(message.message))
        return
      }

      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('Could not convert the result to an image.'))
      }
      reader.onerror = () => reject(new Error('Could not read the background-removal result.'))
      reader.readAsDataURL(new Blob([message.result], { type: 'image/png' }))
    }

    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message || 'Background removal failed. Please try again.'))
    }

    worker.onmessageerror = () => {
      finish()
      reject(new Error('Background removal returned an unreadable result.'))
    }

    worker.postMessage({ source })
  })
}

type RemoveBackgroundWorkerMessage =
  | { type: 'progress'; message: string }
  | { type: 'result'; result: ArrayBuffer }
  | { type: 'error'; message: string }

export async function hasTransparentPixels(
  source: string,
): Promise<boolean> {
  const image = new Image()
  image.src = source
  await image.decode()

  const sample = document.createElement('canvas')
  sample.width = 64
  sample.height = 64

  const context = sample.getContext('2d', {
    willReadFrequently: true,
  })

  if (!context) return false

  context.drawImage(image, 0, 0, 64, 64)

  const pixels = context.getImageData(0, 0, 64, 64).data

  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 250) return true
  }

  return false
}