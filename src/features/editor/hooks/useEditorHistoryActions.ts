import { useCallback, useRef } from 'react'
import type { EditorSnapshot, UseEditorHistoryActionsOptions } from '../model/types'
import { DEFAULT_PAGE_HEIGHT, DEFAULT_PAGE_WIDTH, hasCanvasDocument } from '../model/constants'
import { fitBaseImageInsideCanvas } from '../operations/loadLocalImage'
import { restartAnimatedStickers } from '../operations/animatedStickerPlayback'

export function useEditorHistoryActions({
  canvasRef,
  imageObjectRef,
  suppressHistoryRef,
  historyRef,
  historyIndexRef,
  historyTimerRef,
  backgroundRemovedRef,
  backgroundColorRef,
  selectedFilterRef,
  filterIntensityRef,
  restoreScene,
  restoreTables,
  recordHistory,
  resizeDisplay,
  syncObjects,
  syncHistoryControls,
  touchHistory,
  setDimensions,
  setBackgroundRemoved,
  setBackgroundColor,
  setSelectedFilter,
  setFilterIntensity,
  setImageThumbnail,
  setHasDocument,
}: UseEditorHistoryActionsOptions) {
  const restoreQueueRef = useRef(Promise.resolve())

  const restoreSnapshotAtIndex = useCallback(async (index: number) => {
    const canvas = canvasRef.current
    const serializedSnapshot = historyRef.current[index]
    if (!canvas || !serializedSnapshot) return

    const restore = restoreQueueRef.current.then(async () => {
      if (canvasRef.current !== canvas) return
      suppressHistoryRef.current = true
      try {
        const activeObject = canvas.getActiveObject()
        const activeObjectIndex = activeObject ? canvas.getObjects().indexOf(activeObject) : -1
        const activeObjectName = activeObject?.get('name')
        const snapshot = JSON.parse(serializedSnapshot) as EditorSnapshot
        const width = Number(snapshot.width) || DEFAULT_PAGE_WIDTH
        const height = Number(snapshot.height) || DEFAULT_PAGE_HEIGHT
        const needsLegacyImageFit = width !== DEFAULT_PAGE_WIDTH || height !== DEFAULT_PAGE_HEIGHT
        canvas.setDimensions({ width, height })
        await canvas.loadFromJSON(restoreScene(snapshot))
        if (canvasRef.current !== canvas) return
        if (needsLegacyImageFit)
          fitBaseImageInsideCanvas(canvas, width, height)
        restoreTables(canvas)
        void restartAnimatedStickers(canvas)

        const restoredObjects = canvas.getObjects()
        const restoredSelection = (activeObjectName
          ? restoredObjects.find((object) => object.get('name') === activeObjectName)
          : null)
          ?? (activeObjectIndex >= 0 ? restoredObjects[activeObjectIndex] : null)
        if (restoredSelection) {
          canvas.setActiveObject(restoredSelection)
        } else {
          canvas.discardActiveObject()
        }
        canvas.requestRenderAll()

        setDimensions({ width, height })
        const restoredBackgroundRemoved = snapshot.editor?.backgroundRemoved ?? false
        const restoredBackgroundColor = snapshot.editor?.backgroundColor ?? '#ffffff'
        backgroundRemovedRef.current = restoredBackgroundRemoved
        backgroundColorRef.current = restoredBackgroundColor
        setBackgroundRemoved(restoredBackgroundRemoved)
        setBackgroundColor(restoredBackgroundColor)

        const restoredFilter = snapshot.editor?.filterId ?? 'original'
        const restoredIntensity = snapshot.editor?.filterIntensity ?? 100
        selectedFilterRef.current = restoredFilter
        filterIntensityRef.current = restoredIntensity
        setSelectedFilter(restoredFilter)
        setFilterIntensity(restoredIntensity)

        resizeDisplay()
        syncObjects()
        setImageThumbnail(imageObjectRef.current
          ? canvas.toDataURL({ format: 'png', multiplier: 0.12 })
          : '')
        setHasDocument(hasCanvasDocument(canvas))
        syncHistoryControls()
        touchHistory()
      } finally {
        suppressHistoryRef.current = false
      }
    })
    restoreQueueRef.current = restore.catch(() => {})
    await restore
  }, [
    backgroundColorRef,
    backgroundRemovedRef,
    canvasRef,
    filterIntensityRef,
    historyRef,
    imageObjectRef,
    resizeDisplay,
    restoreScene,
    restoreTables,
    selectedFilterRef,
    setBackgroundColor,
    setBackgroundRemoved,
    setDimensions,
    setFilterIntensity,
    setHasDocument,
    setImageThumbnail,
    setSelectedFilter,
    suppressHistoryRef,
    syncHistoryControls,
    syncObjects,
    touchHistory,
  ])

  const undo = useCallback(async () => {
    if (historyTimerRef.current) recordHistory(true)
    if (historyIndexRef.current <= 0) return
    historyIndexRef.current -= 1
    await restoreSnapshotAtIndex(historyIndexRef.current)
  }, [historyIndexRef, historyTimerRef, recordHistory, restoreSnapshotAtIndex])

  const redo = useCallback(async () => {
    if (historyTimerRef.current) recordHistory(true)
    if (historyIndexRef.current >= historyRef.current.length - 1) return
    historyIndexRef.current += 1
    await restoreSnapshotAtIndex(historyIndexRef.current)
  }, [historyIndexRef, historyRef, historyTimerRef, recordHistory, restoreSnapshotAtIndex])

  return { undo, redo }
}