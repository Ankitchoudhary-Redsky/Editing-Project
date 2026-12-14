import { removeBackground } from '@imgly/background-removal'

type WorkerRequest = { source: string }
type WorkerResponse =
  | { type: 'progress'; message: string }
  | { type: 'result'; result: ArrayBuffer }
  | { type: 'error'; message: string }

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void
}

workerScope.onmessage = async ({ data }) => {
  let lastPercent = 0

  try {
    const result = await removeBackground(data.source, {
      model: 'isnet_quint8',
      progress: (key, current, total) => {
        const ratio = total > 0 ? Math.min(1, current / total) : 0
        const stagePercent = key.toLowerCase().includes('compute')
          ? 20 + Math.round(ratio * 75)
          : Math.round(ratio * 20)
        lastPercent = Math.max(lastPercent, Math.min(95, stagePercent))
        workerScope.postMessage({
          type: 'progress',
          message: `${lastPercent}% — ${key.replaceAll(':', ' ')}`,
        })
      },
    })
    const buffer = await result.arrayBuffer()
    workerScope.postMessage({ type: 'progress', message: '98% — Preparing image' })
    workerScope.postMessage({ type: 'result', result: buffer }, [buffer])
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'Background removal failed. Please try again.',
    })
  }
}