import { FabricImage } from 'fabric'
import { useCallback, useEffect, useRef } from 'react'
import type { EditorTool, FilterId, UseEditorToolActionsOptions } from '../model/types'
import { applyImageAdjustments, defaultAdvancedImageAdjustments, type AdvancedImageAdjustments } from '../operations/imageAdjustments'
import { downloadEditorImage } from '../operations/editorExport'
import { exportAnimatedCanvas } from '../operations/animatedExport'
import { drawProjectWatermark } from '../operations/projectWatermark'

type ImageEditSettings = {
  brightness: number
  contrast: number
  saturation: number
  filterId: FilterId
  filterIntensity: number
  advanced: AdvancedImageAdjustments
}

const DEFAULT_IMAGE_SETTINGS: ImageEditSettings = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  filterId: 'original',
  filterIntensity: 100,
  advanced: defaultAdvancedImageAdjustments,
}

export function useEditorToolActions({
  canvasRef,
  imageObjectRef,
  selectedObject,
  selectedFilterRef,
  filterIntensityRef,
  activeTool,
  brightness,
  contrast,
  saturation,
  projectName,
  exportFormat,
  exportScale,
  exportWatermark,
  videoPreview,
  cancelCrop,
  setActiveTool,
  recordHistory,
  setBrightness,
  setContrast,
  setSaturation,
  setSelectedFilter,
  setFilterIntensity,
  setPreviewUrl,
  setPreviewMode,
  setPreviewOpen,
  setExportOpen,
  setExportBusy,
  setShareBusy,
  restartAnimations,
  setNotice,
}: UseEditorToolActionsOptions) {
  const adjustmentPreviewRef = useRef(false)
  const adjustmentFrameRef = useRef<number | null>(null)
  const previewObjectUrlRef = useRef<string | null>(null)
  const pendingAdjustmentsRef = useRef<[number, number, number] | null>(null)
  const getSelectedImage = useCallback(() => {
    if (selectedObject instanceof FabricImage && selectedObject.get('name') !== '__pixel_studio_background_image__') {
      return selectedObject
    }
    return null
  }, [selectedObject])

  const getImageSettings = useCallback((image: FabricImage): ImageEditSettings => {
    const saved = image.get('pixelStudioEditSettings')
      return {
        ...DEFAULT_IMAGE_SETTINGS,
        ...(saved && typeof saved === 'object' ? saved : {}),
      }
    }, [],
  )

  const saveImageSettings = useCallback(
    (image: FabricImage, settings: ImageEditSettings) => {
      image.set('pixelStudioEditSettings', { ...settings })
    },
    [],
  )

  useEffect(() => {
    const image = getSelectedImage()

    if (!image) {
      setBrightness(0)
      setContrast(0)
      setSaturation(0)
      setSelectedFilter('original')
      setFilterIntensity(100)
      selectedFilterRef.current = 'original'
      filterIntensityRef.current = 100
      return
    }

    const settings = getImageSettings(image)
    setBrightness(settings.brightness)
    setContrast(settings.contrast)
    setSaturation(settings.saturation)
    setSelectedFilter(settings.filterId)
    setFilterIntensity(settings.filterIntensity)
    selectedFilterRef.current = settings.filterId
    filterIntensityRef.current = settings.filterIntensity
  }, [selectedObject, getSelectedImage, getImageSettings, selectedFilterRef, filterIntensityRef, setBrightness, setContrast, setSaturation, setSelectedFilter, setFilterIntensity ])

  useEffect(() => () => {
    if (adjustmentFrameRef.current !== null) cancelAnimationFrame(adjustmentFrameRef.current)
    if (previewObjectUrlRef.current) URL.revokeObjectURL(previewObjectUrlRef.current)
  }, [])

  const setActiveEditorTool = useCallback((tool: EditorTool) => {
    if (activeTool === 'crop' && tool !== 'crop') {
      cancelCrop(tool)
      return
    }
    setActiveTool(tool)
  }, [activeTool, cancelCrop, setActiveTool])

  const applyAdjustments = (
    nextBrightness = brightness,
    nextContrast = contrast,
    nextSaturation = saturation,
  ) => {
    // const image = getSelectedImage()
     const canvas = canvasRef.current
    const activeObject = canvas?.getActiveObject()
    const image = activeObject
      ? activeObject instanceof FabricImage ? activeObject : null
      : imageObjectRef.current
    if (!image) return
    const current = getImageSettings(image)
    const nextSettings: ImageEditSettings = {
      ...current,
      brightness: nextBrightness,
      contrast: nextContrast,
      saturation: nextSaturation,
      filterId: selectedFilterRef.current,
      filterIntensity: filterIntensityRef.current,
      advanced: current.advanced,
    }
    saveImageSettings(image, nextSettings)
    applyImageAdjustments(
      image,
      nextSettings.brightness,
      nextSettings.contrast,
      nextSettings.saturation,
      nextSettings.filterId,
      nextSettings.filterIntensity,
      nextSettings.advanced,
    )
     canvas?.requestRenderAll()
    if (!adjustmentPreviewRef.current) recordHistory()
  }

  const beginAdjustmentPreview = () => {
    adjustmentPreviewRef.current = true
  }

  const scheduleAdjustmentPreview = (
    nextBrightness = brightness,
    nextContrast = contrast,
    nextSaturation = saturation,
  ) => {
    pendingAdjustmentsRef.current = [nextBrightness, nextContrast, nextSaturation]
    if (adjustmentFrameRef.current !== null) return
    adjustmentFrameRef.current = requestAnimationFrame(() => {
      adjustmentFrameRef.current = null
      const pending = pendingAdjustmentsRef.current
      pendingAdjustmentsRef.current = null
      if (pending) applyAdjustments(...pending)
    })
  }

  const finishAdjustmentPreview = (
    nextBrightness: number,
    nextContrast: number,
    nextSaturation: number,
  ) => {
    if (!adjustmentPreviewRef.current) return
    adjustmentPreviewRef.current = false
    if (adjustmentFrameRef.current !== null) cancelAnimationFrame(adjustmentFrameRef.current)
    adjustmentFrameRef.current = null
    const pending = pendingAdjustmentsRef.current ?? [nextBrightness, nextContrast, nextSaturation]
    pendingAdjustmentsRef.current = null
    setBrightness(pending[0])
    setContrast(pending[1])
    setSaturation(pending[2])
    applyAdjustments(...pending)
  }

  const changeFilter = (id: FilterId) => {
    const image = getSelectedImage()
    if (!image) return
    selectedFilterRef.current = id
    setSelectedFilter(id)
    applyAdjustments()
    recordHistory(true)
  }

  const changeFilterIntensity = (value: number) => {
    const image = getSelectedImage()
    if (!image) return
    const next = Math.max(0, Math.min(100, value))
    filterIntensityRef.current = next
    setFilterIntensity(next)
    applyAdjustments()
    recordHistory(true)
  }

  const resetFilter = () => {
    const image = getSelectedImage()
    if (!image) return
    selectedFilterRef.current = 'original'
    filterIntensityRef.current = 100
    setSelectedFilter('original')
    setFilterIntensity(100)
    applyAdjustments()
    recordHistory(true)
  }

  const resetAdjustments = () => {
    if (adjustmentFrameRef.current !== null) cancelAnimationFrame(adjustmentFrameRef.current)
    adjustmentFrameRef.current = null
    adjustmentPreviewRef.current = false
    pendingAdjustmentsRef.current = null
    setBrightness(0)
    setContrast(0)
    setSaturation(0)
    const image = getSelectedImage()
    if (!image) return
    const current = getImageSettings(image)
    const nextSettings = { ...current, brightness: 0, contrast: 0, saturation: 0, advanced: defaultAdvancedImageAdjustments }
    saveImageSettings(image, nextSettings)
    setBrightness(0)
    setContrast(0)
    setSaturation(0)
    applyImageAdjustments(image, 0, 0, 0, nextSettings.filterId, nextSettings.filterIntensity, nextSettings.advanced)
    canvasRef.current?.requestRenderAll()
    recordHistory()
  }

  const applyAdvancedAdjustment = (key: keyof AdvancedImageAdjustments, value: number) => {
    const image = getSelectedImage()
    if (!image) return
    const current = getImageSettings(image)
    const advanced = { ...current.advanced, [key]: value }
    const nextSettings = { ...current, advanced }
    saveImageSettings(image, nextSettings)
    applyImageAdjustments(image, current.brightness, current.contrast, current.saturation, current.filterId, current.filterIntensity, advanced)
    canvasRef.current?.requestRenderAll()
    if (!adjustmentPreviewRef.current) recordHistory(true)
  }

  const openPreview = async () => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current)
      previewObjectUrlRef.current = null
    }

    const immediateUrl = canvas.toCanvasElement(1).toDataURL('image/png')

    setPreviewUrl(immediateUrl)
    setPreviewMode(videoPreview?.audioUrl ? 'video' : 'image')
    setPreviewOpen(true)

    const hasAnimations = canvas.getObjects().some((object) => {
      const textAnimation = object.get('textAnimation')
      return (textAnimation && textAnimation !== 'none') || Boolean(object.get('stickerAnimationId'))
    })

    if (!hasAnimations) return

    restartAnimations()
    setPreviewMode('animated')
    setPreviewUrl(immediateUrl)
  }

  const downloadDesign = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    setExportBusy(true)
    try {
      if (exportFormat === 'gif' || exportFormat === 'mp4') {
        restartAnimations()
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        const blob = await exportAnimatedCanvas(canvas, exportFormat, exportScale, exportWatermark)
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        const safeName = projectName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pixel-studio-design'
        link.href = url
        link.download = `${safeName}.${exportFormat}`
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        setExportOpen(false)
        return
      }
      await downloadEditorImage(canvas, projectName, exportFormat, exportScale, exportWatermark)
      setExportOpen(false)
    } catch {
      setNotice('Export failed. Try a smaller output size or PNG format.')
    } finally {
      setExportBusy(false)
    }
  }

  const shareDesign = async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    setShareBusy(true)
    try {
      const output = canvas.toCanvasElement(exportScale)
      if (exportWatermark) await drawProjectWatermark(output)
      const blob = await new Promise<Blob>((resolve, reject) => {
        output.toBlob((result) => {
          if (result) resolve(result)
          else reject(new Error('Could not prepare the image for sharing.'))
        }, 'image/png')
      })
      const safeName = projectName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pixel-studio-design'
      const file = new File([blob], `${safeName}.png`, { type: 'image/png' })
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) !== false) {
        await navigator.share({ files: [file], title: projectName })
      } else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = file.name
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        setNotice('Image sharing is not available in this browser. The PNG was downloaded instead.')
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setNotice('Could not share the image. Please try exporting it instead.')
    } finally {
      setShareBusy(false)
    }
  }

  return {
    setActiveEditorTool,
    applyAdjustments,
    scheduleAdjustmentPreview,
    beginAdjustmentPreview,
    finishAdjustmentPreview,
    changeFilter,
    changeFilterIntensity,
    resetFilter,
    resetAdjustments,
    applyAdvancedAdjustment,
    openPreview,
    downloadDesign,
    shareDesign,
  }
}