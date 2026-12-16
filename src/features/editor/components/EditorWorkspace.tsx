import { 
  Eraser,
  Blend,
  GripVertical,
  Fullscreen,
  LockKeyhole,
  Minimize2,
  Highlighter,
  Brush,
  MoveHorizontal,
  MoveVertical,
  Paintbrush,
  Pencil, Trash2,
  UnlockKeyhole,
  Upload,
  Copy, CopyPlus, Rotate3D, RotateCcw, RotateCw,
   Ellipsis, AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline, Strikethrough, Minus, Plus, Download, Link2, LoaderCircle, Search, Camera, MessageCircle, CirclePlay, AtSign, UsersRound, BriefcaseBusiness, ChevronLeft,
  ExternalLink, MessageSquare, Layers3, ChevronRight, ChevronDown, Clipboard, ClipboardPaste,
  Paintbrush as PaintbrushIcon, BookmarkPlus, Crop, FlipHorizontal2,
  FlipVertical2, SlidersHorizontal, ChartNoAxesColumnIncreasing, Replace, Sparkles, Palette,
} from "lucide-react";
import { createPortal } from 'react-dom'
import type { DragEvent, PointerEvent as ReactPointerEvent, ReactNode, Ref } from 'react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { controlsUtils, FabricImage, StaticCanvas, Point, util, type FabricObject, type Transform } from 'fabric'
import { UploadLanding } from "./UploadLanding";
import { useEditor } from '../EditorContext'
import { useTemplateFeature } from '../../templates/components/TemplateFeatureContext'
import { BACKGROUND_IMAGE_NAME, BASE_IMAGE_PROPERTY, DEFAULT_PAGE_HEIGHT, DEFAULT_PAGE_WIDTH, isDrawingLayerName, resolveImageSourceToken, shapeNames, textFontFamilies } from '../model/constants'
import { objectName } from '../model/objectName'
import { SOCIAL_CANVAS_PRESETS, SOCIAL_PLATFORMS, type SocialPlatformId } from '../model/socialCanvasPresets'
import type { CanvasSurfaceProps, DrawingMode, EditorTool, ShapeKind } from '../model/types'
import { buildShapeObject } from '../operations/shapeObjects'
import { getThreeDRotation, isThreeDRotatable, updateThreeDRotation } from '../operations/threeDShapes'
import { attachPageDocumentId, enqueuePageOperation, mapDocumentOrderToPageIds, mapPageIdsToDocumentOrder, resolvePageDocumentId, resolvePageDragSource } from '../operations/pageWorkspaceState'
import { markPageDocumentDeleted, unmarkPageDocumentDeleted } from '../operations/projectStorage'
import { listCanvasWorkspaces } from '../collaboration/canvasDocumentService'
import { getGuestClientId, getSocketClient } from '../collaboration/socketClient'
import type { ThreeDRotation } from '../operations/threeDShapes'
import ImageMusicVideoExport from './ImageMusicVideoExport'
import { LayersRail } from "./ToolRail";


type EditorWorkspaceProps = {
  setCanvasElement: (element: HTMLCanvasElement | null) => void
  setStageElement: (element: HTMLDivElement | null) => void
  registerWorkspaceOpener: (opener: (workspaceId: string) => Promise<void>) => void
  activateToolPanel: (tool: EditorTool) => void
  onEditImage: () => void
  onOpenColour: () => void
  onOpenBackground: () => void
}

type WorkspaceCanvasSurfaceProps = CanvasSurfaceProps & {
  surfaceRef?: Ref<HTMLDivElement>
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void
  onDrop?: (event: DragEvent<HTMLDivElement>) => void
  children?: ReactNode
  width: number
  height: number
}

type ObjectComment = {
  id: string
  text: string
  author: string
  createdAt: string
  updatedAt?: string
}

type RotationHandleSide = 'top' | 'right' | 'bottom' | 'left'

function readObjectComments(object: FabricObject): ObjectComment[] {
  const savedComments = object.get('comments')
  if (Array.isArray(savedComments)) {
    return savedComments.filter((comment): comment is ObjectComment =>
      Boolean(comment) &&
      typeof comment === 'object' &&
      typeof comment.id === 'string' &&
      typeof comment.text === 'string' &&
      typeof comment.createdAt === 'string',
    ).map((comment) => ({
      ...comment,
      author: typeof comment.author === 'string' ? comment.author : 'You',
    }))
  }

  const legacyComment = String(object.get('comment') ?? '').trim()
  return legacyComment
    ? [{ id: 'legacy-comment', text: legacyComment, author: 'You', createdAt: new Date(0).toISOString() }]
    : []
}

function CanvasSurface({
  scale,
  width,
  height,
  setCanvasElement,
  showDrawingCursor,
  brushSize,
  cursorIcon: CursorIcon,
  isResizeCursor,
  surfaceRef,
  onDragOver,
  onDrop,
  children,
}: WorkspaceCanvasSurfaceProps) {
  const cursorElementRef = useRef<HTMLDivElement | null>(null);
  const cursorPositionRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const cursor = cursorElementRef.current;
    const position = cursorPositionRef.current;
    if (!cursor || !showDrawingCursor || !position) return;

    cursor.style.left = `${position.x}px`;
    cursor.style.top = `${position.y}px`;
    cursor.style.visibility = "visible";
  }, [showDrawingCursor, CursorIcon]);

  return (
    <div
      className="canvas-surface"
      ref={surfaceRef}
      data-drawing-cursor={showDrawingCursor}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(-50%, calc(-50% + 16px)) scale(${scale})`,
        transformOrigin: "center center",
      }}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onPointerMoveCapture={(event) => {
        if (!showDrawingCursor) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const pointerScale =
          bounds.width / event.currentTarget.offsetWidth || 1;
        const position = {
          x: (event.clientX - bounds.left) / pointerScale,
          y: (event.clientY - bounds.top) / pointerScale,
        };
        cursorPositionRef.current = position;
        const cursor = cursorElementRef.current;
        if (cursor) {
          cursor.style.left = `${position.x}px`;
          cursor.style.top = `${position.y}px`;
          cursor.style.visibility = "visible";
        }
      }}
      onPointerLeave={() => {
        cursorPositionRef.current = null;
        if (cursorElementRef.current)
          cursorElementRef.current.style.visibility = "hidden";
      }}
    >
      <canvas ref={setCanvasElement} />
      {children}
      {showDrawingCursor && CursorIcon && (
        <div
          ref={cursorElementRef}
          className="drawing-cursor"
          style={{ visibility: "hidden" }}
          aria-hidden="true"
        >
          {!isResizeCursor && (
            <span
              className="drawing-cursor-brush"
              style={{ width: brushSize, height: brushSize }}
            />
          )}
          <span
            className={
              isResizeCursor
                ? "drawing-cursor-icon table-resize-cursor"
                : "drawing-cursor-icon"
            }
          >
            <CursorIcon size={17} strokeWidth={2.2} />
          </span>
        </div>
      )}
    </div>
  );
}

type DraggedPageImage = {
  imageUrl: string
  fileName?: string
  width: number
  height: number
}

async function createWorkspacePagePreview(
  scene: Record<string, unknown>,
  width: number,
  height: number,
  imageUrl: string,
  originalImageObjectId: string,
) {
  const previewScene = structuredClone(scene)
  const objects = previewScene.objects
  if (Array.isArray(objects)) {
    for (const sceneObject of objects) {
      if (!sceneObject || typeof sceneObject !== 'object') continue
      const object = sceneObject as Record<string, unknown>
      if (object.collabId === originalImageObjectId && imageUrl) {
        object.src = imageUrl
        object.crossOrigin = 'anonymous'
      }
    }
  }

  const previewCanvas = new StaticCanvas(document.createElement('canvas'), {
    width,
    height,
    enableRetinaScaling: false,
  })
  try {
    await previewCanvas.loadFromJSON(previewScene)
    previewCanvas.renderAll()
    return previewCanvas.toDataURL({
      format: 'png',
      multiplier: Math.min(0.2, 240 / Math.max(width, height)),
    })
  } finally {
    await previewCanvas.dispose()
  }
}

export function EditorWorkspace({
  historyVersion,
  setCanvasElement,
  setStageElement,
  registerWorkspaceOpener,
  activateToolPanel,
  onEditImage,
  onOpenColour,
  onOpenBackground,
}: EditorWorkspaceProps & { historyVersion: number }) {
  const { setSaveDialogOpen } = useTemplateFeature()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const {
    canvas,
    fabricCanvas,
    tools,
    crop,
    background,
    editorMode,
    videoClip,
    drawing,
    text,
    draggingFile,
    table,
    shapes,
    handleDrop,
    collaboration,
    pages: {
      items: addedPages,
      setItems: setAddedPages,
      activeId: activePageId,
      setActiveId: setActivePageId,
      switching: pagesSwitching,
      pageOnePreview,
      select: selectPage,
      getSnapshot: getPageSnapshot,
      getPersistedState: getPersistedPageState,
      saveActivePage,
      registerActions: registerPageActions,
      order: pageOrder,
      reorder: reorderPages,
      moveAfter: movePageAfterSource,
      setOrder: setPageOrder,
    },
  } = useEditor()
  const {
    documentId: collaborationDocumentId,
    openDocument: openCollaborationDocument,
    createPageDocument,
    createBlankWorkspace,
    flushPendingSave,
    deletePageDocument,
    refreshDocument,
    resetCanvasDiffBaseline,
    setPageActivationInProgress,
    workspaceItems,
    persistWorkspacePageOrder,
  } = collaboration
  const safeWorkspaceItems = Array.isArray(workspaceItems) ? workspaceItems : []

  const viewportRef = useRef<HTMLDivElement>(null);
  const [showFullScreen, setShowFullScreen] = useState(false);
  const [pageSizeMenu, setPageSizeMenu] = useState<{ left: number; top: number; maxHeight: number } | null>(null)
  const [pageSizeSearch, setPageSizeSearch] = useState('')
  const [pageSizePlatformId, setPageSizePlatformId] = useState<SocialPlatformId | null>(null)
  const pageSizeMenuRef = useRef<HTMLDivElement | null>(null)
  const pageSizeTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [flipMenuPosition, setFlipMenuPosition] = useState<{ left: number; top: number } | null>(null)
  const flipButtonRef = useRef<HTMLButtonElement | null>(null)
  const flipMenuRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!flipMenuPosition) return
    const dismissOnOutsideClick = (event: PointerEvent) => {
      if (
        !flipButtonRef.current?.contains(event.target as Node) &&
        !flipMenuRef.current?.contains(event.target as Node)
      ) setFlipMenuPosition(null)
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFlipMenuPosition(null)
    }
    document.addEventListener('pointerdown', dismissOnOutsideClick)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOnOutsideClick)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [flipMenuPosition])
  const [uploadingInitialImage, setUploadingInitialImage] = useState(false);
  const [dropTargetPageId, setDropTargetPageId] = useState<number | 'first' | null>(null)
  const [objectMenuOpen, setObjectMenuOpen] = useState(false)
  const [objectAlignMenuOpen, setObjectAlignMenuOpen] = useState(false)
  const [objectLayerMenuOpen, setObjectLayerMenuOpen] = useState(false)
  const [commentDialogOpen, setCommentDialogOpen] = useState(false)
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)
  const [commentDraft, setCommentDraft] = useState('')
  const [comments, setComments] = useState<ObjectComment[]>([])
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [linkDraft, setLinkDraft] = useState('https://')
  const [copiedObjectAvailable, setCopiedObjectAvailable] = useState(false)
  const [copiedStyleAvailable, setCopiedStyleAvailable] = useState(false)
  const copiedObjectRef = useRef<FabricObject | null>(null)
  const pasteCountRef = useRef(0)
  const copiedStyleRef = useRef<Record<string, unknown> | null>(null)
  const floatingToolbarRef = useRef<HTMLDivElement | null>(null)
  const selectedImageActionToolbarRef = useRef<HTMLDivElement | null>(null)
  const selectedTextFormatToolbarRef = useRef<HTMLDivElement | null>(null)
  const selectedTextActionToolbarRef = useRef<HTMLDivElement | null>(null)
  const resizeDragRef = useRef<{
    pointerId: number
    handle: string
    selected: FabricObject
    center: Point
    angle: number
    scaleX: number
    scaleY: number
  } | null>(null)
  const selectionRotationDragRef = useRef<{
    pointerId: number
    selected: FabricObject
    transform: Transform
  } | null>(null)
  const [rotationHandlePlacement, setRotationHandlePlacement] = useState<{
    selected: FabricObject
    side: RotationHandleSide
  } | null>(null)
  const [hoveredObject, setHoveredObject] = useState<FabricObject | null>(null)
  const objectMenuRef = useRef<HTMLDivElement | null>(null)
  const objectMenuTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [objectMenuPosition, setObjectMenuPosition] = useState<{
    left: number
    top: number
    maxHeight: number
    submenuOpensLeft: boolean
  } | null>(null)
  const [rootPageDocumentId, setRootPageDocumentId] = useState('')
  const [deletingPageId, setDeletingPageId] = useState<number | 'first' | null>(null)
  const nextPageIdRef = useRef(2)
  const deletingPageRef = useRef(false)
  const pageUploadInputsRef = useRef(new Map<number, HTMLInputElement>())
  const firstPageUploadInputRef = useRef<HTMLInputElement | null>(null)
  const thumbnailElementsRef = useRef(new Map<number | null, HTMLElement>())

  const pageUploadVersionsRef = useRef(new Map<number, number>())
  const pageObjectUrlsRef = useRef(new Set<string>())
  const stageScrollRef = useRef<HTMLDivElement | null>(null)
  const thumbnailStripRef = useRef<HTMLDivElement | null>(null)
  const pageWheelNavigationRef = useRef(false)
  const pageWheelDeltaRef = useRef(0)
  const pageWheelIdleTimeoutRef = useRef<number | null>(null)
  const canvasSurfaceRef = useRef<HTMLDivElement | null>(null)
  const pendingPageScrollRef = useRef<number | null>(null)
  const pendingPageSelectRef = useRef<number | null>(null)
  const lastWorkspaceOrderRef = useRef('')
  const previousWorkspaceConnectionRef = useRef(collaboration.connectionStatus)
  const rootPageDocumentIdRef = useRef("")
  const pageDocumentPromisesRef = useRef(new Map<number, Promise<string>>())
  const pageRefreshVersionsRef = useRef(new Map<string, number>())
  const deletedRemotePageIdsRef = useRef(new Set<string>())
  const pageActivationQueueRef = useRef(Promise.resolve())
  const rotationDragRef = useRef<{
    pointerId: number
    x: number
    y: number
    centerX: number
    centerY: number
    lastZAngle: number
    accumulatedZDelta: number
    rotation: ThreeDRotation
    pendingRotation: ThreeDRotation
    frameId: number | null
    object: FabricImage
  } | null>(null)
  const drawingCursorIcons: Partial<Record<DrawingMode, typeof Pencil>> = {
    pencil: Pencil,
    eraser: Eraser,
    sketch: Pencil,
    marker: Brush,
    highlighter: Highlighter,
    "magic-remover": Paintbrush,
  };

  const DrawingCursorIcon = drawingCursorIcons[drawing.activeMode];
  const showDrawingCursor =
    tools.active === "draw-remove" && Boolean(DrawingCursorIcon);
  const resizeCursor =
    table.resizeHover === "column"
      ? MoveHorizontal
      : table.resizeHover === "row"
        ? MoveVertical
        : undefined;

  const CursorIcon = resizeCursor ?? DrawingCursorIcon;
  const currentZoom = canvas.zoom;
  const setZoom = canvas.setZoom;

  const ensurePageDocument = useCallback(async (pageId: number, name: string, width?: number, height?: number) => {
    const existingPage = addedPages.find((page) => page.id === pageId)
    if (existingPage?.documentId) return existingPage.documentId
    let pending = pageDocumentPromisesRef.current.get(pageId)
    if (!pending) {
      if (!collaboration.enabled) return undefined
  pending = createPageDocument(
        name,
        width ?? existingPage?.width ?? DEFAULT_PAGE_WIDTH,
        height ?? existingPage?.height ?? DEFAULT_PAGE_HEIGHT,
      )
       .then((document) => document.id)
      pageDocumentPromisesRef.current.set(pageId, pending)
      void pending.then((documentId) => {
        setAddedPages((pages) => pages.map((page) => page.id === pageId
          ? { ...page, documentId }
          : page))
      }).catch((error) => {
        pageDocumentPromisesRef.current.delete(pageId)
        tools.setNotice(error instanceof Error
          ? `Page is local, but cloud page creation failed: ${error.message}`
          : 'Page is local, but cloud page creation failed.')
      })
    }
    const documentId = await pending
    if (documentId) {
      setAddedPages((pages) => attachPageDocumentId(pages, pageId, documentId))
    }
    return documentId
  }, [addedPages, collaboration.enabled, createPageDocument, setAddedPages, tools])

  const loadWorkspacePagePreview = useCallback(async (documentId: string) => {
    const { document, imageUrl } = await refreshDocument(documentId)
    const state = document.document as {
      width: number
      height: number
      scene: Record<string, unknown>
      originalImageObjectId: string
    }
    const preview = await createWorkspacePagePreview(
      state.scene,
      state.width,
      state.height,
      imageUrl,
      state.originalImageObjectId,
    )
    setAddedPages((pages) => pages.map((page) => page.documentId === documentId
      ? { ...page, preview, imageUrl: imageUrl || page.imageUrl }
      : page))
  }, [refreshDocument, setAddedPages])

  const openWorkspaceDocument = useCallback(async (documentId: string, workspaceId?: string) => {
    const workspace = safeWorkspaceItems.find((item) => item.id === workspaceId) ??
      safeWorkspaceItems.find((item) => item.firstPageDocumentId === documentId)
    const rootDocumentId = workspace?.firstPageDocumentId ?? documentId
    await openCollaborationDocument(rootDocumentId)
    rootPageDocumentIdRef.current = rootDocumentId
    setRootPageDocumentId(rootDocumentId)
    if (!workspace) return

    const nextPages = workspace.pages
      .filter((page) => page.id !== rootDocumentId)
      .map((page, index) => ({
        id: index + 2,
        documentId: page.id,
        fileName: page.name,
        imageUrl: page.imageUrl || undefined,
        width: DEFAULT_PAGE_WIDTH,
        height: DEFAULT_PAGE_HEIGHT,
      }))
    const selectedPageId = nextPages.find((page) => page.documentId === documentId)?.id ?? null
    pendingPageSelectRef.current = selectedPageId
    setAddedPages(nextPages)
    setPageOrder(mapDocumentOrderToPageIds(workspace.pageOrder, rootDocumentId, nextPages))
    setActivePageId(null)
    lastWorkspaceOrderRef.current = JSON.stringify(workspace.pageOrder)
    for (const page of nextPages) {
      if (page.documentId) {
        void loadWorkspacePagePreview(page.documentId).catch(() => undefined)
      }
    }
  }, [loadWorkspacePagePreview, openCollaborationDocument, safeWorkspaceItems, setAddedPages, setActivePageId, setPageOrder])

  useEffect(() => {
    registerWorkspaceOpener(async (workspaceId) => {
      const workspace = safeWorkspaceItems.find((item) => item.id === workspaceId)
      if (!workspace) return
      await openWorkspaceDocument(workspace.firstPageDocumentId, workspace.id)
    })
  }, [openWorkspaceDocument, registerWorkspaceOpener, safeWorkspaceItems])

  const createWorkspaceCanvas = useCallback(async (width: number, height: number) => {
    const created = await createBlankWorkspace(width, height)
    if (created?.id) {
      rootPageDocumentIdRef.current = created.id
      setRootPageDocumentId(created.id)
      setActivePageId(null)
      setAddedPages([])
      setPageOrder([null])
    }
    return created
  }, [createBlankWorkspace, setAddedPages, setActivePageId, setPageOrder])

  const activatePage = useCallback((
    pageId: number | null,
    afterActivation?: () => Promise<void>,
    restorePages = pageId === null,
  ) => {
    const activation = enqueuePageOperation(pageActivationQueueRef, async () => {
      const previousPageId = activePageId
      const previousDocumentId = collaborationDocumentId
      let selectedPage = false
      setPageActivationInProgress(true)
      try {
        await flushPendingSave()
        saveActivePage()
        const targetDocumentId = pageId === null
          ? rootPageDocumentIdRef.current
          : await ensurePageDocument(pageId, `Page ${pageId}`)
        const selected = await selectPage(pageId, false)
        if (!selected) return
        selectedPage = true
        if (targetDocumentId) {
          await openCollaborationDocument(targetDocumentId, false, restorePages)
        }
        resetCanvasDiffBaseline()
      } catch (error) {
        if (selectedPage) {
          try {
            await selectPage(previousPageId, false)
            if (previousDocumentId) {
              await openCollaborationDocument(previousDocumentId, false)
            }
            resetCanvasDiffBaseline()
          } catch {
            // Preserve the activation error; the rollback is best-effort.
          }
        }
        throw error
      } finally {
        setPageActivationInProgress(false)
      }
      await afterActivation?.()
    })
    return activation
  }, [activePageId, collaborationDocumentId, ensurePageDocument, flushPendingSave, openCollaborationDocument, resetCanvasDiffBaseline, saveActivePage, selectPage, setPageActivationInProgress])

  const scrollToPage = useCallback((pageId: number | null) => {
    const pageElement = thumbnailElementsRef.current.get(pageId)
    const stripElement = thumbnailStripRef.current
    if (!pageElement || !stripElement) return

    const stripBounds = stripElement.getBoundingClientRect()
    const pageBounds = pageElement.getBoundingClientRect()
    const pageLeft = stripElement.scrollLeft + pageBounds.left - stripBounds.left
    const pageRight = pageLeft + pageBounds.width
    const targetScrollLeft = pageLeft < stripElement.scrollLeft
      ? pageLeft - 12
      : pageRight > stripElement.scrollLeft + stripElement.clientWidth
        ? pageRight - stripElement.clientWidth + 12
        : stripElement.scrollLeft
    stripElement.scrollTo({ left: Math.max(0, targetScrollLeft), behavior: 'smooth' })
  }, [])

  const refreshWorkspacePage = useCallback(async (documentId: string) => {
    if (deletedRemotePageIdsRef.current.has(documentId)) return
    const requestVersion = (pageRefreshVersionsRef.current.get(documentId) ?? 0) + 1
    pageRefreshVersionsRef.current.set(documentId, requestVersion)
    try {
      const { document, imageUrl } = await refreshDocument(documentId)
      if (
        pageRefreshVersionsRef.current.get(documentId) !== requestVersion ||
        deletedRemotePageIdsRef.current.has(documentId)
      ) return
      const state = document.document as { width: number; height: number; scene: Record<string, unknown> }
      const snapshot = JSON.stringify({
        width: state.width,
        height: state.height,
        scene: state.scene,
        editor: { filterId: 'original', filterIntensity: 100 },
      })
      setAddedPages((pages) => pages.map((page) => page.documentId === documentId
        ? {
            ...page,
            snapshot,
            width: state.width,
            height: state.height,
            imageSource: imageUrl,
            imageUrl: imageUrl || page.imageUrl,
            fileName: document.name,
          }
        : page))
    } catch (error) {
      if (pageRefreshVersionsRef.current.get(documentId) !== requestVersion) return
      tools.setNotice(error instanceof Error
        ? `A changed page could not be refreshed: ${error.message}`
        : 'A changed page could not be refreshed.')
    }
  }, [refreshDocument, setAddedPages, tools])

  useEffect(() => () => {
    pageObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => {
    if (activePageId === null && collaborationDocumentId && !rootPageDocumentIdRef.current) {
      rootPageDocumentIdRef.current = collaborationDocumentId
    }
  }, [activePageId, collaborationDocumentId])

  useEffect(() => {
    nextPageIdRef.current = Math.max(
      nextPageIdRef.current,
      ...addedPages.map((page) => page.id + 1),
    )
    const scrollPageId = pendingPageScrollRef.current
    if (scrollPageId !== null) {
      scrollToPage(scrollPageId)
      pendingPageScrollRef.current = null
    }
    const selectPageId = pendingPageSelectRef.current
    if (selectPageId !== null) {
      const pageExists = addedPages.some((page) => page.id === selectPageId)
      if (!pageExists) {
        pendingPageSelectRef.current = null
      } else if (!pagesSwitching) {
        pendingPageSelectRef.current = null
        void activatePage(selectPageId)
      }
    }
  }, [addedPages, activatePage, pagesSwitching, scrollToPage])

  useEffect(() => {
    if (editorMode.active === 'image' && !pagesSwitching) saveActivePage()
  }, [editorMode.active, historyVersion, pagesSwitching, saveActivePage])

  useEffect(() => {
    scrollToPage(activePageId)
  }, [activePageId, scrollToPage])

  const activeWorkspace = safeWorkspaceItems.find((workspace) =>
    workspace.firstPageDocumentId === rootPageDocumentId ||
    workspace.pages.some((page) => page.id === rootPageDocumentId),
  )

  useEffect(() => {
    if (!activeWorkspace || !rootPageDocumentId) return
    const documentIds = mapPageIdsToDocumentOrder(pageOrder, rootPageDocumentId, addedPages)
    if (!documentIds || documentIds.length !== addedPages.length + 1) return
    const signature = JSON.stringify(documentIds)
    const reconnected = collaboration.connectionStatus === 'connected' &&
      previousWorkspaceConnectionRef.current !== 'connected'
    previousWorkspaceConnectionRef.current = collaboration.connectionStatus
    if (signature === lastWorkspaceOrderRef.current && !reconnected) return
    lastWorkspaceOrderRef.current = signature
    void persistWorkspacePageOrder(documentIds).catch((error) => {
      lastWorkspaceOrderRef.current = ''
      tools.setNotice(error instanceof Error
        ? `Page order could not be saved: ${error.message}`
        : 'Page order could not be saved.')
    })
  }, [activeWorkspace, addedPages, collaboration.connectionStatus, pageOrder, persistWorkspacePageOrder, rootPageDocumentId, tools])

  useEffect(() => {
    if (!activeWorkspace || !rootPageDocumentId) return
    const socket = getSocketClient()
    const clientId = getGuestClientId()
    const workspaceId = activeWorkspace.id

    const handlePageOrder = (message: {
      workspaceId: string
      documentIds: string[]
      clientId: string
    }) => {
      if (message.workspaceId !== workspaceId || message.clientId === clientId) return
      const nextOrder = mapDocumentOrderToPageIds(
        message.documentIds,
        rootPageDocumentId,
        addedPages,
      )
      const resolved = mapPageIdsToDocumentOrder(nextOrder, rootPageDocumentId, addedPages)
      if (!resolved || resolved.length !== message.documentIds.length) {
        void listCanvasWorkspaces().then((workspaces) => {
          const current = workspaces.find((item) => item.id === workspaceId)
          if (!current) return
          const previousByDocumentId = new Map(addedPages.map((page) => [page.documentId, page]))
          const nextPages = current.pages
            .filter((page) => page.id !== rootPageDocumentId && !deletedRemotePageIdsRef.current.has(page.id))
            .map((page) => previousByDocumentId.get(page.id) ?? {
              id: nextPageIdRef.current++,
              documentId: page.id,
              fileName: page.name,
              imageUrl: page.imageUrl || undefined,
              width: DEFAULT_PAGE_WIDTH,
              height: DEFAULT_PAGE_HEIGHT,
            })
          const pendingLocalPages = addedPages.filter((page) =>
            !page.documentId,
          )
          const reconciledPages = [...nextPages, ...pendingLocalPages]
          lastWorkspaceOrderRef.current = JSON.stringify(message.documentIds)
          setAddedPages(reconciledPages)
          setPageOrder(mapDocumentOrderToPageIds(message.documentIds, rootPageDocumentId, reconciledPages))
        }).catch((error: unknown) => {
          tools.setNotice(error instanceof Error
            ? `Workspace order could not be refreshed: ${error.message}`
            : 'Workspace order could not be refreshed.')
        })
        return
      }
      lastWorkspaceOrderRef.current = JSON.stringify(message.documentIds)
      setPageOrder(nextOrder)
    }

    const handlePageAdded = (message: {
      workspaceId: string
      documentId: string
      name: string
      imageUrl: string
      clientId: string
    }) => {
      if (
        message.workspaceId !== workspaceId ||
        message.clientId === clientId ||
        deletedRemotePageIdsRef.current.has(message.documentId) ||
        addedPages.some((page) => page.documentId === message.documentId)
      ) return
      const localId = nextPageIdRef.current++
      setAddedPages((pages) => pages.some((page) => page.documentId === message.documentId)
        ? pages
        : [...pages, {
            id: localId,
            documentId: message.documentId,
            fileName: message.name,
            imageUrl: message.imageUrl || undefined,
            width: DEFAULT_PAGE_WIDTH,
            height: DEFAULT_PAGE_HEIGHT,
          }])
      void refreshWorkspacePage(message.documentId)
    }

    const handlePageChanged = (message: {
      workspaceId: string
      documentId: string
      clientId: string
    }) => {
      if (
        message.workspaceId !== workspaceId ||
        message.clientId === clientId ||
        deletedRemotePageIdsRef.current.has(message.documentId)
      ) return
      void refreshWorkspacePage(message.documentId)
    }

    const handlePageDeleted = (message: {
      workspaceId: string
      documentId: string
      clientId: string
    }) => {
      if (message.workspaceId !== workspaceId || message.clientId === clientId) return
      deletedRemotePageIdsRef.current.add(message.documentId)
      markPageDocumentDeleted(message.documentId)
      pageRefreshVersionsRef.current.set(
        message.documentId,
        (pageRefreshVersionsRef.current.get(message.documentId) ?? 0) + 1,
      )
      if (message.documentId === rootPageDocumentId) {
        void (async () => {
          const workspaces = await listCanvasWorkspaces()
          const current = workspaces.find((item) => item.id === workspaceId)
          if (!current) return

          const activeDocumentId = activePageId === null
            ? undefined
            : addedPages.find((page) => page.id === activePageId)?.documentId
          if (activePageId !== null) saveActivePage()
          setActivePageId(null)
          const previousByDocumentId = new Map(addedPages.map((page) => [page.documentId, page]))
          const nextPages = current.pages
            .filter((page) => page.id !== current.firstPageDocumentId && !deletedRemotePageIdsRef.current.has(page.id))
            .map((page) => previousByDocumentId.get(page.id) ?? {
              id: nextPageIdRef.current++,
              documentId: page.id,
              fileName: page.name,
              imageUrl: page.imageUrl || undefined,
              width: DEFAULT_PAGE_WIDTH,
              height: DEFAULT_PAGE_HEIGHT,
            })

          if (current.firstPageDocumentId) {
            await openCollaborationDocument(current.firstPageDocumentId, false)
            rootPageDocumentIdRef.current = current.firstPageDocumentId
            setRootPageDocumentId(current.firstPageDocumentId)
          } else {
            rootPageDocumentIdRef.current = ''
            setRootPageDocumentId('')
          }

          setAddedPages(nextPages)
          setPageOrder(mapDocumentOrderToPageIds(
            current.pageOrder.filter((documentId) => documentId !== message.documentId),
            current.firstPageDocumentId,
            nextPages,
          ))
          const nextActivePage = activeDocumentId
            ? nextPages.find((page) => page.documentId === activeDocumentId)
            : undefined
          if (nextActivePage) await activatePage(nextActivePage.id)
        })().catch((error: unknown) => {
          tools.setNotice(error instanceof Error
            ? `The workspace could not adopt its remaining pages: ${error.message}`
            : 'The workspace could not adopt its remaining pages.')
        })
        return
      }
      const deletedPage = addedPages.find((page) => page.documentId === message.documentId)
      if (!deletedPage) return
      if (activePageId === deletedPage.id) {
        const nextPageId = addedPages.find((page) => page.id !== deletedPage.id)?.id ?? null
        void activatePage(nextPageId)
      }
      setAddedPages((pages) => pages.filter((page) => page.documentId !== message.documentId))
    }

    socket.on('workspace:page-order', handlePageOrder)
    socket.on('workspace:page-added', handlePageAdded)
    socket.on('workspace:page-changed', handlePageChanged)
    socket.on('workspace:page-deleted', handlePageDeleted)
    return () => {
      socket.off('workspace:page-order', handlePageOrder)
      socket.off('workspace:page-added', handlePageAdded)
      socket.off('workspace:page-changed', handlePageChanged)
      socket.off('workspace:page-deleted', handlePageDeleted)
    }
  }, [
    activeWorkspace,
    addedPages,
    activePageId,
    activatePage,
    collaborationDocumentId,
    openCollaborationDocument,
    rootPageDocumentId,
    refreshWorkspacePage,
    saveActivePage,
    setActivePageId,
    setAddedPages,
    setPageOrder,
    tools,
  ])

  useEffect(() => {
    if (activePageId === null) return
    const activePage = addedPages.find((page) => page.id === activePageId)
    if (!activePage || (
      activePage.width === canvas.dimensions.width && activePage.height === canvas.dimensions.height
    )) return

    setAddedPages((pages) => pages.map((page) => ({
      ...page,
      ...(page.id === activePageId
        ? { width: canvas.dimensions.width, height: canvas.dimensions.height }
        : {}),
    })))
  }, [activePageId, addedPages, canvas.dimensions.height, canvas.dimensions.width, setAddedPages])

  const setStageRef = useCallback((element: HTMLDivElement | null) => {
    stageScrollRef.current = element
    setStageElement(element)
  }, [setStageElement])
  // useEffect(() => {
  //   const surface = canvasSurfaceRef.current
  //   if (!surface) return

  //   const updateCanvasSurfaceSize = () => {
  //     const bounds = surface.getBoundingClientRect()
  //     setCanvasSurfaceSize({ width: bounds.width, height: bounds.height })
  //   }
  //   const observer = new ResizeObserver(updateCanvasSurfaceSize)
  //   updateCanvasSurfaceSize()
  //   observer.observe(surface)
  //   return () => observer.disconnect()
  // }, [canvas.dimensions.height, canvas.dimensions.width, canvas.fitScale, canvas.zoom]) 

  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  useEffect(() => {
    if (!canvas.hasImage || !fabricCanvas || tools.active !== "music") return;

    const frame = window.requestAnimationFrame(() => {
      setImagePreviewUrl(
        fabricCanvas.toDataURL({ format: "png", multiplier: 1 }),
      );
    });
    return () => window.cancelAnimationFrame(frame);
  }, [canvas.hasImage, fabricCanvas, historyVersion, tools.active]);

  const selectedThreeDObject = canvas.selected instanceof FabricImage && isThreeDRotatable(canvas.selected)
    ? canvas.selected
    : null
  const selectedObjectIsText = Boolean(canvas.selected && text.selected === canvas.selected)
  const selectedObjectIsChart = Boolean(
    canvas.selected?.get('chartType') || canvas.selected?.get('chartConfigJson'),
  )
  const selectedObjectCanEditShape = Boolean(
    canvas.selected &&
    !canvas.selectedIsImage &&
    !selectedObjectIsText &&
    !selectedObjectIsChart,
  )
  const selectedThreeDBounds = selectedThreeDObject?.getBoundingRect()
  const selectedBounds = canvas.selected?.getBoundingRect()
  const backgroundImage = fabricCanvas?.getObjects().find((object) => object.get(BASE_IMAGE_PROPERTY) === true)
    ?? (canvas.selected instanceof FabricImage ? canvas.selected : null)
  const backgroundImageBounds = backgroundImage?.getBoundingRect()
  const selectedTextAnchorBounds = text.selected && canvas.selected === text.selected
    ? (() => {
        const baseImage = fabricCanvas?.getObjects().find((object) => object.get(BASE_IMAGE_PROPERTY) === true)
        return baseImage?.getBoundingRect() ?? selectedBounds
      })()
    : selectedBounds
  const currentRotationSide = rotationHandlePlacement?.selected === canvas.selected
    ? rotationHandlePlacement.side
    : 'bottom'
  const toolbarScale = Math.max(0.001, canvas.fitScale * canvas.zoom)
  const rotationHandleOffset = 26 / toolbarScale
  const selectedRotationHandle = canvas.selected ? (() => {
    const selected = canvas.selected!
    const center = selected.getCenterPoint()
    const angle = ((selected.angle ?? 0) * Math.PI) / 180
    const halfWidth = selected.getScaledWidth() / 2 + rotationHandleOffset
    const halfHeight = selected.getScaledHeight() / 2 + rotationHandleOffset
    const sine = Math.sin(angle)
    const cosine = Math.cos(angle)
    const offsets: Record<RotationHandleSide, { x: number; y: number }> = {
      top: { x: sine * halfHeight, y: -cosine * halfHeight },
      right: { x: cosine * halfWidth, y: sine * halfWidth },
      bottom: { x: -sine * halfHeight, y: cosine * halfHeight },
      left: { x: -cosine * halfWidth, y: -sine * halfWidth },
    }
    const offset = offsets[currentRotationSide]
    return {
      left: center.x + offset.x,
      top: center.y + offset.y,
    }
  })() : null
  const [selectionTransformVersion, setSelectionTransformVersion] = useState(0)
  const resizeRenderFrameRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    const toolbar = selectedTextFormatToolbarRef.current
    const stage = stageScrollRef.current
    const surface = canvasSurfaceRef.current
    if (!selectedObjectIsText || !selectedBounds || !toolbar || !stage || !surface) return

    const positionToolbar = () => {
      const stageBounds = stage.getBoundingClientRect()
      const surfaceBounds = surface.getBoundingClientRect()
      if (!surfaceBounds.width || !surfaceBounds.height || !canvas.dimensions.width || !canvas.dimensions.height) return

      const scaleX = surfaceBounds.width / canvas.dimensions.width
      const scaleY = surfaceBounds.height / canvas.dimensions.height
      const visibleLeft = Math.max(stageBounds.left, 0) + 8
      const visibleRight = Math.min(stageBounds.right, window.innerWidth) - 8
      const visibleWidth = Math.max(0, visibleRight - visibleLeft)
      if (!visibleWidth) return

      toolbar.style.maxWidth = `${visibleWidth}px`
      const toolbarBounds = toolbar.getBoundingClientRect()
      if (!toolbarBounds.width || !toolbarBounds.height) return

      const centerX = Math.max(
        visibleLeft + toolbarBounds.width / 2,
        Math.min(surfaceBounds.left + surfaceBounds.width / 2, visibleRight - toolbarBounds.width / 2),
      )
      const targetTop = surfaceBounds.width < 320 && surfaceBounds.height < 320
        ? stageBounds.top + 8
        : Math.max(stageBounds.top + 8, surfaceBounds.top - toolbarBounds.height - 8)
      toolbar.style.left = `${(centerX - surfaceBounds.left) / scaleX}px`
      toolbar.style.top = '0px'
      toolbar.style.transform = `translate(-50%, 0) scale(${1 / toolbarScale})`

      const actualBounds = toolbar.getBoundingClientRect()
      toolbar.style.left = `${(centerX + (centerX - (actualBounds.left + actualBounds.width / 2)) - surfaceBounds.left) / scaleX}px`
      toolbar.style.top = `${(targetTop - actualBounds.top) / scaleY}px`
    }

    positionToolbar()
    const stageResizeObserver = new ResizeObserver(positionToolbar)
    stageResizeObserver.observe(stage)
    stageResizeObserver.observe(surface)
    stage.addEventListener('scroll', positionToolbar, { passive: true })
    window.addEventListener('resize', positionToolbar)
    return () => {
      stageResizeObserver.disconnect()
      stage.removeEventListener('scroll', positionToolbar)
      window.removeEventListener('resize', positionToolbar)
    }
  }, [
    canvas.dimensions.height,
    canvas.dimensions.width,
    canvas.selected,
    selectedObjectIsText,
    selectedBounds,
    selectionTransformVersion,
    toolbarScale,
  ])

  useLayoutEffect(() => {
    const selected = canvas.selected
    const stage = stageScrollRef.current
    const surface = canvasSurfaceRef.current
    const toolbar = floatingToolbarRef.current
    if (!selected || !selectedBounds || !stage || !surface || !toolbar) return

    const positionToolbar = () => {
      const stageBounds = stage.getBoundingClientRect()
      const surfaceBounds = surface.getBoundingClientRect()
      if (!surfaceBounds.width || !surfaceBounds.height) return

      const scaleX = surfaceBounds.width / canvas.dimensions.width
      const scaleY = surfaceBounds.height / canvas.dimensions.height
      const margin = 8
      const toolbarGap = 10
      const visibleLeft = Math.max(stageBounds.left, 0) + margin
      const visibleRight = Math.min(stageBounds.right, window.innerWidth) - margin
      const visibleTop = Math.max(stageBounds.top, 0)
      const visibleWidth = Math.max(0, visibleRight - visibleLeft)
      const preferredWidth = canvas.selectedIsImage ? 740 : 520
      toolbar.style.width = `${Math.min(preferredWidth, visibleWidth)}px`
      toolbar.style.maxWidth = `${visibleWidth}px`

      const toolbarBounds = toolbar.getBoundingClientRect()
      if (!toolbarBounds.width || !toolbarBounds.height) return

      const shapeContextToolbar = !canvas.selectedIsImage && selectedObjectCanEditShape
      const actionToolbar = canvas.selectedIsImage || shapeContextToolbar
        ? selectedImageActionToolbarRef.current
        : null
      actionToolbar?.style.setProperty('max-width', `${visibleWidth}px`)
      const actionToolbarBounds = actionToolbar?.getBoundingClientRect()
      const toolbarCenterX = visibleLeft + visibleWidth / 2
      const actionToolbarCenterX = surfaceBounds.left + (selectedBounds.left + selectedBounds.width / 2) * scaleX
      const left = Math.max(
        visibleLeft,
        Math.min(toolbarCenterX - toolbarBounds.width / 2, visibleRight - toolbarBounds.width),
      )
      const selectedTop = surfaceBounds.top + selectedBounds.top * scaleY
      const actionHeight = actionToolbarBounds?.height ?? 0
      const imageGap = actionHeight > 0 ? toolbarGap : 0
      const shapeToolbarTop = selectedTop - actionHeight - 8 - toolbarGap - toolbarBounds.height
      const selectedStackTop = Math.max(
        visibleTop,
        shapeContextToolbar
          ? shapeToolbarTop
          : selectedTop - imageGap - actionHeight - toolbarGap - toolbarBounds.height,
      )
      const isSmallSelection = selectedBounds.width * scaleX < 320 &&
        selectedBounds.height * scaleY < 320
      const isSmallImage = canvas.selectedIsImage && isSmallSelection
      const mainTop = isSmallImage ? visibleTop + 8 : visibleTop
      const imageActionOffset = canvas.selectedIsImage ? (isSmallImage ? 8 : 14) : 8
      const actionLeft = Math.max(
        visibleLeft,
        Math.min(
          actionToolbarCenterX - (actionToolbarBounds?.width ?? 0) / 2,
          visibleRight - (actionToolbarBounds?.width ?? 0),
        ),
      )

      toolbar.style.left = `${(left + toolbarBounds.width / 2 - surfaceBounds.left) / scaleX}px`
      toolbar.style.top = `${(mainTop + toolbarBounds.height - surfaceBounds.top) / scaleY}px`
      if (actionToolbar && actionToolbarBounds?.width && actionToolbarBounds.height) {
        const actionTop = shapeContextToolbar
          ? selectedTop - actionToolbarBounds.height - (isSmallSelection ? 24 : 8)
          : selectedStackTop + toolbarBounds.height + toolbarGap + imageActionOffset
        actionToolbar.style.left = `${(actionLeft + actionToolbarBounds.width / 2 - surfaceBounds.left) / scaleX}px`
        actionToolbar.style.top = `${(actionTop + actionToolbarBounds.height - surfaceBounds.top) / scaleY}px`
      }
    }

    positionToolbar()
    const stageResizeObserver = new ResizeObserver(positionToolbar)
    stageResizeObserver.observe(stage)
    stage.addEventListener('scroll', positionToolbar, { passive: true })
    window.addEventListener('resize', positionToolbar)
    return () => {
      stageResizeObserver.disconnect()
      stage.removeEventListener('scroll', positionToolbar)
      window.removeEventListener('resize', positionToolbar)
    }
  }, [
    canvas.dimensions.height,
    canvas.dimensions.width,
    canvas.selected,
    canvas.fitScale,
    canvas.zoom,
    canvas.selectedIsImage,
    selectedObjectCanEditShape,
    fabricCanvas,
    selectionTransformVersion,
    toolbarScale,
    selectedBounds,
  ])

  useLayoutEffect(() => {
    const toolbar = selectedTextActionToolbarRef.current
    const stage = stageScrollRef.current
    const surface = canvasSurfaceRef.current
    if (!selectedObjectIsText || !selectedBounds || !toolbar || !stage || !surface) return

    const positionToolbar = () => {
      const stageBounds = stage.getBoundingClientRect()
      const surfaceBounds = surface.getBoundingClientRect()
      if (!surfaceBounds.height || !canvas.dimensions.height) return

      const scaleX = surfaceBounds.width / canvas.dimensions.width
      const scaleY = surfaceBounds.height / canvas.dimensions.height
      const selectedTop = surfaceBounds.top + selectedBounds.top * scaleY
      const toolbarHeight = toolbar.getBoundingClientRect().height
      if (!toolbarHeight) return

      const visibleLeft = Math.max(stageBounds.left, 0) + 8
      const visibleRight = Math.min(stageBounds.right, window.innerWidth) - 8
      const visibleWidth = Math.max(0, visibleRight - visibleLeft)
      if (!visibleWidth) return

      toolbar.style.maxWidth = `${visibleWidth * toolbarScale}px`
      const toolbarBounds = toolbar.getBoundingClientRect()
      const centerX = Math.max(
        visibleLeft + toolbarBounds.width / 2,
        Math.min(
          surfaceBounds.left + (selectedBounds.left + selectedBounds.width / 2) * scaleX,
          visibleRight - toolbarBounds.width / 2,
        ),
      )
      const targetTop = Math.max(stageBounds.top + 8, selectedTop - toolbarHeight - 8)
      toolbar.style.left = `${(centerX - surfaceBounds.left) / scaleX}px`
      toolbar.style.top = '0px'
      toolbar.style.transform = `translate(-50%, -100%) scale(${1 / toolbarScale})`

      const actualBounds = toolbar.getBoundingClientRect()
      toolbar.style.left = `${(centerX + (centerX - (actualBounds.left + actualBounds.width / 2)) - surfaceBounds.left) / scaleX}px`
      toolbar.style.top = `${(targetTop - actualBounds.top) / scaleY}px`
    }

    positionToolbar()
    stage.addEventListener('scroll', positionToolbar, { passive: true })
    window.addEventListener('resize', positionToolbar)
    return () => {
      stage.removeEventListener('scroll', positionToolbar)
      window.removeEventListener('resize', positionToolbar)
    }
  }, [
    canvas.dimensions.height,
    canvas.dimensions.width,
    canvas.selected,
    selectedBounds,
    selectedObjectIsText,
    selectionTransformVersion,
    toolbarScale,
  ])

  useEffect(() => {
    if (!fabricCanvas) return
    let frame = 0
    const refreshSelectionTransform = () => {
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        setSelectionTransformVersion((version) => version + 1)
      })
    }
    fabricCanvas.on('object:moving', refreshSelectionTransform)
    fabricCanvas.on('object:scaling', refreshSelectionTransform)
    fabricCanvas.on('object:rotating', refreshSelectionTransform)
    fabricCanvas.on('object:modified', refreshSelectionTransform)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      fabricCanvas.off('object:moving', refreshSelectionTransform)
      fabricCanvas.off('object:scaling', refreshSelectionTransform)
      fabricCanvas.off('object:rotating', refreshSelectionTransform)
      fabricCanvas.off('object:modified', refreshSelectionTransform)
    }
  }, [fabricCanvas])
  useEffect(() => {
    if (!fabricCanvas) return
    const updateHoveredObject = (event: { target?: FabricObject }) => {
      const target = event.target ?? null
      setHoveredObject((current) => current === target ? current : target)
    }
    const clearHoveredObject = () => setHoveredObject(null)
    fabricCanvas.on('mouse:move', updateHoveredObject)
    fabricCanvas.on('mouse:out', clearHoveredObject)
    return () => {
      fabricCanvas.off('mouse:move', updateHoveredObject)
      fabricCanvas.off('mouse:out', clearHoveredObject)
    }
  }, [fabricCanvas])
  useEffect(() => {
    const selected = canvas.selected
    const stage = stageScrollRef.current
    const surface = canvasSurfaceRef.current
    if (!selected || !stage || !surface) return

    let frame: number | null = null
    const updatePlacement = () => {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = null
        const stageBounds = stage.getBoundingClientRect()
        const surfaceBounds = surface.getBoundingClientRect()
        if (!surfaceBounds.width || !surfaceBounds.height) return

        const center = selected.getCenterPoint()
        const angle = ((selected.angle ?? 0) * Math.PI) / 180
        const sine = Math.sin(angle)
        const cosine = Math.cos(angle)
        const halfWidth = selected.getScaledWidth() / 2 + rotationHandleOffset
        const halfHeight = selected.getScaledHeight() / 2 + rotationHandleOffset
        const points: Record<RotationHandleSide, { x: number; y: number }> = {
          top: { x: center.x + sine * halfHeight, y: center.y - cosine * halfHeight },
          right: { x: center.x + cosine * halfWidth, y: center.y + sine * halfWidth },
          bottom: { x: center.x - sine * halfHeight, y: center.y + cosine * halfHeight },
          left: { x: center.x - cosine * halfWidth, y: center.y - sine * halfWidth },
        }
        const scaleX = surfaceBounds.width / canvas.dimensions.width
        const scaleY = surfaceBounds.height / canvas.dimensions.height
        const toolbarBounds = [
          floatingToolbarRef.current,
          selectedTextActionToolbarRef.current,
          surface.querySelector<HTMLElement>('.selected-text-tools')?.parentElement ?? null,
        ]
          .filter((toolbar): toolbar is HTMLElement => toolbar !== null)
          .map((toolbar) => toolbar.getBoundingClientRect())
        const preferredSide = rotationHandlePlacement?.selected === selected
          ? rotationHandlePlacement.side
          : 'bottom'
        const isTextSelection = text.selected === selected
        const orderedSides: RotationHandleSide[] = [
          preferredSide,
          ...(['top', 'right', 'bottom', 'left'] as const).filter((side) => side !== preferredSide),
        ]
        const visibleLeft = Math.max(0, stageBounds.left)
        const visibleRight = Math.min(window.innerWidth, stageBounds.right)
        const visibleTop = Math.max(0, stageBounds.top)
        const visibleBottom = Math.min(window.innerHeight, stageBounds.bottom)
        const scoreSide = (side: RotationHandleSide) => {
          const point = points[side]
          const clientX = surfaceBounds.left + point.x * scaleX
          const clientY = surfaceBounds.top + point.y * scaleY
          const visibleSpace = Math.min(
            clientX - visibleLeft - 12,
            visibleRight - clientX - 12,
            clientY - visibleTop - 12,
            visibleBottom - clientY - 12,
          )
          const overlapsToolbar = toolbarBounds.some((bounds) =>
            clientX + 12 > bounds.left - 6 &&
            clientX - 12 < bounds.right + 6 &&
            clientY + 12 > bounds.top - 6 &&
            clientY - 12 < bounds.bottom + 6,
          )
          return visibleSpace - (overlapsToolbar ? 10000 : 0)
        }
        const preferredSides = isTextSelection
          ? (['left', 'right'] as const)
          : orderedSides
        let bestSide = preferredSide
        let bestScore = Number.NEGATIVE_INFINITY

        for (const side of preferredSides) {
          const score = scoreSide(side)
          if (score > bestScore) {
            bestScore = score
            bestSide = side
          }
        }

        if (isTextSelection && bestScore < 0) {
          for (const side of ['top', 'bottom'] as const) {
            const score = scoreSide(side)
            if (score > bestScore) {
              bestScore = score
              bestSide = side
            }
          }
        }

        setRotationHandlePlacement((current) =>
          current?.selected === selected && current.side === bestSide
            ? current
            : { selected, side: bestSide },
        )
      })
    }

    updatePlacement()
    stage.addEventListener('scroll', updatePlacement, { passive: true })
    window.addEventListener('resize', updatePlacement)
    return () => {
      if (frame !== null) cancelAnimationFrame(frame)
      stage.removeEventListener('scroll', updatePlacement)
      window.removeEventListener('resize', updatePlacement)
    }
  }, [canvas.dimensions.height, canvas.dimensions.width, canvas.fitScale, canvas.selected, canvas.zoom, rotationHandleOffset, rotationHandlePlacement, selectionTransformVersion])
  const beginSelectionRotation = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const selected = canvas.selected
    if (event.button !== 0 || !event.isPrimary || !selected || !fabricCanvas || selected.get('layerLocked') === true) return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const scenePointer = fabricCanvas.getScenePoint(event.nativeEvent)
    const pointer = selected.group
      ? util.sendPointToPlane(scenePointer, undefined, selected.group.calcTransformMatrix())
      : scenePointer
    const originX = 'center'
    const originY = 'center'
    selectionRotationDragRef.current = {
      pointerId: event.pointerId,
      selected,
      transform: {
        target: selected,
        action: 'rotate',
        actionHandler: controlsUtils.rotationWithSnapping,
        actionPerformed: false,
        corner: 'mtr',
        scaleX: selected.scaleX,
        scaleY: selected.scaleY,
        skewX: selected.skewX,
        skewY: selected.skewY,
        offsetX: pointer.x - selected.left,
        offsetY: pointer.y - selected.top,
        originX,
        originY,
        ex: pointer.x,
        ey: pointer.y,
        lastX: pointer.x,
        lastY: pointer.y,
        theta: ((selected.angle ?? 0) * Math.PI) / 180,
        width: selected.width,
        height: selected.height,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        original: {
          scaleX: selected.scaleX,
          scaleY: selected.scaleY,
          skewX: selected.skewX,
          skewY: selected.skewY,
          angle: selected.angle,
          left: selected.left,
          flipX: selected.flipX,
          flipY: selected.flipY,
          top: selected.top,
          originX,
          originY,
        },
      },
    }
  }
  const moveSelectionRotation = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = selectionRotationDragRef.current
    if (
      !drag ||
      drag.pointerId !== event.pointerId ||
      !fabricCanvas ||
      !event.currentTarget.hasPointerCapture(event.pointerId)
    ) return
    event.preventDefault()
    const scenePointer = fabricCanvas.getScenePoint(event.nativeEvent)
    const pointer = drag.selected.group
      ? util.sendPointToPlane(scenePointer, undefined, drag.selected.group.calcTransformMatrix())
      : scenePointer
    drag.transform.shiftKey = event.shiftKey
    drag.transform.altKey = event.altKey
    const actionPerformed = drag.transform.actionHandler?.(
      event.nativeEvent,
      drag.transform,
      pointer.x,
      pointer.y,
    )
    if (actionPerformed) {
      drag.transform.actionPerformed = true
      drag.selected.setCoords()
      fabricCanvas.requestRenderAll()
      setSelectionTransformVersion((version) => version + 1)
    }
  }
  const endSelectionRotation = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = selectionRotationDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    selectionRotationDragRef.current = null
    fabricCanvas?.requestRenderAll()
    setSelectionTransformVersion((version) => version + 1)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (drag.transform.actionPerformed) {
      fabricCanvas?.fire('object:modified', { target: drag.selected })
    }
  }
  const beginSelectionResize = (event: ReactPointerEvent<SVGCircleElement>, handle: string) => {
    const selected = canvas.selected
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.target !== event.currentTarget ||
      resizeDragRef.current ||
      !selected ||
      selected.get('layerLocked') === true
    ) return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const center = selected.getCenterPoint()
    resizeDragRef.current = {
      pointerId: event.pointerId,
      handle,
      selected,
      center: new Point(center.x, center.y),
      angle: ((selected.angle ?? 0) * Math.PI) / 180,
      scaleX: selected.scaleX ?? 1,
      scaleY: selected.scaleY ?? 1,
    }
  }

  const moveSelectionResize = (event: ReactPointerEvent<SVGCircleElement>) => {
    const drag = resizeDragRef.current
    if (!drag || drag.pointerId !== event.pointerId || !fabricCanvas) return
    event.preventDefault()

    const pointer = fabricCanvas.getScenePoint(event.nativeEvent)

    const angle = drag.angle
    const cosine = Math.cos(angle)
    const sine = Math.sin(angle)
    const toLocal = (point: Point) => {
      const dx = point.x - drag.center.x
      const dy = point.y - drag.center.y
      return new Point(dx * cosine + dy * sine, -dx * sine + dy * cosine)
    }

    const width = drag.selected.width ?? 1
    const height = drag.selected.height ?? 1
    const localPointer = toLocal(pointer)
    let scaleX = drag.scaleX
    let scaleY = drag.scaleY

    if (drag.handle.includes('r')) {
      scaleX = Math.max(0.05, (localPointer.x + (drag.scaleX * width) / 2) / width)
    } else if (drag.handle.includes('l')) {
      scaleX = Math.max(0.05, ((drag.scaleX * width) / 2 - localPointer.x) / width)
    }
    if (drag.handle.includes('b')) {
      scaleY = Math.max(0.05, (localPointer.y + (drag.scaleY * height) / 2) / height)
    } else if (drag.handle.includes('t')) {
      scaleY = Math.max(0.05, ((drag.scaleY * height) / 2 - localPointer.y) / height)
    }

    if (drag.handle.length === 1) {
      if (drag.handle === 'r' || drag.handle === 'l') scaleY = drag.scaleY
      if (drag.handle === 't' || drag.handle === 'b') scaleX = drag.scaleX
    }

    const signX = drag.handle.includes('r') ? 1 : drag.handle.includes('l') ? -1 : 0
    const signY = drag.handle.includes('b') ? 1 : drag.handle.includes('t') ? -1 : 0
    let centerX = drag.center.x
    let centerY = drag.center.y

    if (signX !== 0) {
      const oldEdge = signX * (width * drag.scaleX) / 2
      const newEdge = signX * (width * scaleX) / 2
      centerX += (newEdge - oldEdge) * cosine
      centerY += (newEdge - oldEdge) * sine
    }
    if (signY !== 0) {
      const oldEdge = signY * (height * drag.scaleY) / 2
      const newEdge = signY * (height * scaleY) / 2
      centerX += (newEdge - oldEdge) * -sine
      centerY += (newEdge - oldEdge) * cosine
    }

    drag.selected.set({ scaleX, scaleY })
    drag.selected.setPositionByOrigin(new Point(centerX, centerY), 'center', 'center')
    drag.selected.setCoords()

    if (resizeRenderFrameRef.current !== null) {
      cancelAnimationFrame(resizeRenderFrameRef.current)
    }
    resizeRenderFrameRef.current = requestAnimationFrame(() => {
      resizeRenderFrameRef.current = null
      fabricCanvas.requestRenderAll()
      setSelectionTransformVersion((version) => version + 1)
    })
  }

  const endSelectionResize = (event: ReactPointerEvent<SVGCircleElement>) => {
    const drag = resizeDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    resizeDragRef.current = null
    if (resizeRenderFrameRef.current !== null) {
      cancelAnimationFrame(resizeRenderFrameRef.current)
      resizeRenderFrameRef.current = null
    }
    fabricCanvas?.requestRenderAll()
    setSelectionTransformVersion((version) => version + 1)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    fabricCanvas?.fire('object:modified', { target: drag.selected })
  }

  useEffect(() => {
    queueMicrotask(() => {
    setObjectMenuOpen(false)
    setObjectAlignMenuOpen(false)
    setObjectLayerMenuOpen(false)
    setCommentDialogOpen(false)
    setLinkDialogOpen(false)
  })
  }, [canvas.selected])

  useEffect(() => {
    if (!objectMenuOpen) return
    const closeMenu = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setObjectMenuOpen(false)
        setObjectAlignMenuOpen(false)
        setObjectLayerMenuOpen(false)
      }
    }
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest('.floating-object-toolbar, .object-context-menu')) {
        setObjectMenuOpen(false)
        setObjectAlignMenuOpen(false)
        setObjectLayerMenuOpen(false)
      }
    }
    window.addEventListener('keydown', closeMenu)
    window.addEventListener('pointerdown', closeOutside)
    return () => {
      window.removeEventListener('keydown', closeMenu)
      window.removeEventListener('pointerdown', closeOutside)
    }
  }, [objectMenuOpen])

  useLayoutEffect(() => {
    if (!objectMenuOpen) return
    const updatePosition = () => {
      const trigger = objectMenuTriggerRef.current
      const menu = objectMenuRef.current
      if (!trigger || !menu) return
      const triggerBounds = trigger.getBoundingClientRect()
      const menuBounds = menu.getBoundingClientRect()
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      const margin = 8
      const gap = 6
      const menuWidth = menuBounds.width || 220
      const menuHeight = menu.scrollHeight
      const anchorRight = triggerBounds.right
      const availableAbove = triggerBounds.top - gap - margin
      const availableBelow = viewportHeight - triggerBounds.bottom - gap - margin
      const opensAbove = availableAbove >= menuHeight || availableAbove >= availableBelow
      const availableSpace = opensAbove ? availableAbove : availableBelow
      const availableHeight = Math.min(menuHeight, Math.max(80, availableSpace))
      let top = opensAbove
        ? triggerBounds.top - menuHeight - gap
        : triggerBounds.bottom + gap
      top = Math.max(margin, Math.min(top, viewportHeight - availableHeight - margin))
      const preferredLeft = anchorRight - menuWidth
      const opensLeft = preferredLeft < margin
      let left = opensLeft ? triggerBounds.left - menuWidth - gap : preferredLeft
      left = Math.max(margin, Math.min(left, viewportWidth - menuWidth - margin))
      const remainingRight = viewportWidth - (left + menuWidth) - margin
      const remainingLeft = left - margin
      const submenuOpensLeft = remainingRight < 190 && remainingLeft > remainingRight
      setObjectMenuPosition({
        left,
        top,
        maxHeight: availableHeight,
        submenuOpensLeft,
      })
    }

    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [objectMenuOpen, copiedStyleAvailable, objectLayerMenuOpen, objectAlignMenuOpen])

  const alignSelected = (position: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    const selected = canvas.selected
    if (!selected || !fabricCanvas) return
    const bounds = selected.getBoundingRect()
    let deltaX = 0
    let deltaY = 0
    if (position === 'left') deltaX = -bounds.left
    if (position === 'center') deltaX = canvas.dimensions.width / 2 - (bounds.left + bounds.width / 2)
    if (position === 'right') deltaX = canvas.dimensions.width - (bounds.left + bounds.width)
    if (position === 'top') deltaY = -bounds.top
    if (position === 'middle') deltaY = canvas.dimensions.height / 2 - (bounds.top + bounds.height / 2)
    if (position === 'bottom') deltaY = canvas.dimensions.height - (bounds.top + bounds.height)
    selected.set({ left: (selected.left ?? 0) + deltaX, top: (selected.top ?? 0) + deltaY })
    selected.setCoords()
    fabricCanvas.requestRenderAll()
  }

  const copySelectedObject = useCallback(async () => {
    const selected = canvas.selected
    if (!selected) return
    const copiedObject = await selected.clone(['chartConfigJson', 'chartType', 'chartConfig', 'comment', 'comments', 'link'])
    copiedObject.set({
      comment: selected.get('comment') ?? '',
      comments: readObjectComments(selected).map((comment) => ({ ...comment })),
      link: selected.get('link') ?? '',
    })
    copiedObjectRef.current = copiedObject
    pasteCountRef.current = 0
    setCopiedObjectAvailable(true)
    tools.setNotice('Selection copied.')
  }, [canvas.selected, tools])

  const pasteCopiedObject = useCallback(async () => {
    if (!copiedObjectRef.current || !fabricCanvas) return
    const copiedObject = copiedObjectRef.current
    const clone = await copiedObject.clone(['chartConfigJson', 'chartType', 'chartConfig', 'comment', 'comments', 'link'])
    clone.set({
      comment: copiedObject.get('comment') ?? '',
      comments: readObjectComments(copiedObject).map((comment) => ({ ...comment })),
      link: copiedObject.get('link') ?? '',
    })
    const pasteNumber = ++pasteCountRef.current
    const pasteOffset = 24 * pasteNumber
    clone.set({
      left: (clone.left ?? 0) + pasteOffset,
      top: (clone.top ?? 0) + pasteOffset,
      name: `${objectName(clone, 0)} copy${pasteNumber > 1 ? ` ${pasteNumber}` : ''}`,
    })
    fabricCanvas.add(clone)
    fabricCanvas.setActiveObject(clone)
    fabricCanvas.requestRenderAll()
  }, [fabricCanvas])

  useEffect(() => {
    const handleObjectShortcuts = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.matches('input, textarea, [contenteditable="true"]')) return
      const command = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (command && key === 'v' && copiedObjectRef.current) {
        event.preventDefault()
        void pasteCopiedObject()
        return
      }
      if (!canvas.selected) return
      if (command && key === 'c') {
        event.preventDefault()
        void copySelectedObject()
      } else if (command && key === 'd') {
        event.preventDefault()
        void shapes.duplicate()
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        shapes.delete()
      }
    }
    window.addEventListener('keydown', handleObjectShortcuts)
    return () => window.removeEventListener('keydown', handleObjectShortcuts)
  }, [canvas.selected, copySelectedObject, pasteCopiedObject, shapes])

  const copySelectedStyle = () => {
    if (!canvas.selected) return
    copiedStyleRef.current = canvas.selected.toObject([
      'fill', 'stroke', 'strokeWidth', 'strokeDashArray', 'strokeDashOffset', 'strokeLineCap',
      'strokeLineJoin', 'strokeMiterLimit', 'strokeUniform', 'opacity', 'fillRule', 'paintFirst',
      'shadow', 'backgroundColor', 'textAlign', 'fontFamily', 'fontSize', 'fontWeight',
      'fontStyle', 'underline', 'overline', 'linethrough', 'charSpacing', 'lineHeight',
      'textBackgroundColor',
    ])
    setCopiedStyleAvailable(true)
    tools.setNotice('Object style copied.')
  }

  const pasteSelectedStyle = () => {
    const selected = canvas.selected
    if (!selected || !copiedStyleRef.current || !fabricCanvas) return
    selected.set(copiedStyleRef.current)
    selected.setCoords()
    fabricCanvas?.requestRenderAll()
    fabricCanvas.fire('object:modified', { target: selected })
    tools.setNotice('Object style pasted.')
  }

  const downloadSelectedObject = () => {
    const selected = canvas.selected
    if (!fabricCanvas || !selected || !selectedBounds) return
    const dataUrl = fabricCanvas.toDataURL({
      format: 'png',
      multiplier: 2,
      left: selectedBounds.left,
      top: selectedBounds.top,
      width: selectedBounds.width,
      height: selectedBounds.height,
    })
    const link = document.createElement('a')
    link.href = dataUrl
    link.download = `${objectName(selected, 0).replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.png`
    link.click()
  }

  const openCommentDialog = () => {
    if (!canvas.selected) return
    setComments(readObjectComments(canvas.selected))
    setCommentDraft('')
    setEditingCommentId(null)
    setObjectMenuOpen(false)
    setCommentDialogOpen(true)
  }

  const saveSelectedComment = () => {
    const selected = canvas.selected
    const text = commentDraft.trim()
    if (!selected || !text) return

    const timestamp = new Date().toISOString()
    const nextComments = editingCommentId
      ? comments.map((comment) => comment.id === editingCommentId
        ? { ...comment, text, updatedAt: timestamp }
        : comment)
      : [...comments, { id: crypto.randomUUID(), text, author: 'You', createdAt: timestamp }]

    selected.set({ comments: nextComments, comment: nextComments.at(-1)?.text ?? '' })
    fabricCanvas?.requestRenderAll()
    fabricCanvas?.fire('object:modified', { target: selected })
    setComments(nextComments)
    setCommentDraft('')
    setEditingCommentId(null)
    tools.setNotice(editingCommentId ? 'Comment updated.' : 'Comment added.')
  }

  const editComment = (comment: ObjectComment) => {
    setEditingCommentId(comment.id)
    setCommentDraft(comment.text)
  }

  const deleteComment = (commentId: string) => {
    const selected = canvas.selected
    if (!selected) return
    const nextComments = comments.filter((comment) => comment.id !== commentId)
    selected.set({ comments: nextComments, comment: nextComments.at(-1)?.text ?? '' })
    fabricCanvas?.requestRenderAll()
    fabricCanvas?.fire('object:modified', { target: selected })
    setComments(nextComments)
    if (editingCommentId === commentId) {
      setEditingCommentId(null)
      setCommentDraft('')
    }
    tools.setNotice('Comment deleted.')
  }

  const openLinkDialog = () => {
    if (!canvas.selected) return
    setLinkDraft(String(canvas.selected.get('link') ?? 'https://'))
    setObjectMenuOpen(false)
    setLinkDialogOpen(true)
  }

  const visitLink = (value: string) => {
    try {
      const url = new URL(value)
      if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return
      window.open(url.href, '_blank', 'noopener,noreferrer')
    } catch {
      tools.setNotice('Enter a valid website address.')
    }
  }

  const openSelectedLink = () => {
    const value = String(canvas.selected?.get('link') ?? '').trim()
    if (value) visitLink(value)
  }

  const removeSelectedLink = () => {
    const selected = canvas.selected
    if (!selected) return
    selected.set('link', '')
    fabricCanvas?.requestRenderAll()
    fabricCanvas?.fire('object:modified', { target: selected })
    setLinkDraft('https://')
    setLinkDialogOpen(false)
    tools.setNotice('Link removed.')
  }

  const saveSelectedLink = () => {
    if (!canvas.selected) return
    const value = linkDraft.trim()
    if (!value || value === 'https://') {
      canvas.selected.set('link', '')
      tools.setNotice('Link removed.')
    } else {
      try {
        const url = new URL(value)
        if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) throw new Error('Unsupported protocol')
        canvas.selected.set('link', url.href)
        void navigator.clipboard?.writeText(url.href).catch(() => undefined)
        fabricCanvas?.fire('object:modified', { target: canvas.selected })
        tools.setNotice('Link saved.')
      } catch {
        tools.setNotice('Enter a valid website address.')
        return
      }
    }
    setLinkDialogOpen(false)
    fabricCanvas?.requestRenderAll()
  }

  const beginThreeDRotation = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!selectedThreeDObject) return
    const rotation = getThreeDRotation(selectedThreeDObject)
    if (!rotation) return
    const surface = event.currentTarget.closest('.canvas-surface')
    if (!surface) return
    const surfaceBounds = surface.getBoundingClientRect()
    const surfaceScale = surfaceBounds.width / canvas.dimensions.width
    const objectBounds = selectedThreeDObject.getBoundingRect()
    const centerX = surfaceBounds.left + (objectBounds.left + objectBounds.width / 2) * surfaceScale
    const centerY = surfaceBounds.top + (objectBounds.top + objectBounds.height / 2) * surfaceScale
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    rotationDragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      centerX,
      centerY,
      lastZAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX),
      accumulatedZDelta: 0,
      rotation,
      pendingRotation: rotation,
      frameId: null,
      object: selectedThreeDObject,
    }
  }

  const moveThreeDRotation = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = rotationDragRef.current
    if (!drag || drag.pointerId !== event.pointerId || !fabricCanvas) return
    event.preventDefault()
    event.stopPropagation()
    const normalize = (value: number) => (value % 360 + 360) % 360
    const pointerAngle = Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX)
    const rollStep = Math.atan2(
      Math.sin(pointerAngle - drag.lastZAngle),
      Math.cos(pointerAngle - drag.lastZAngle),
    )
    drag.lastZAngle = pointerAngle
    drag.accumulatedZDelta += rollStep * 180 / Math.PI
    drag.pendingRotation = {
      x: normalize(drag.rotation.x + (event.clientY - drag.y) * 0.7),
      y: normalize(drag.rotation.y + (event.clientX - drag.x) * 0.7),
      z: normalize(drag.rotation.z + drag.accumulatedZDelta),
    }
    if (drag.frameId !== null) return
    drag.frameId = requestAnimationFrame(() => {
      drag.frameId = null
      if (rotationDragRef.current === drag) {
        void updateThreeDRotation(fabricCanvas, drag.object, drag.pendingRotation, false)
      }
    })
  }

  const endThreeDRotation = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (rotationDragRef.current?.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    const drag = rotationDragRef.current
    if (drag.frameId !== null) {
      cancelAnimationFrame(drag.frameId)
    }
    if (fabricCanvas) void updateThreeDRotation(fabricCanvas, drag.object, drag.pendingRotation)
    rotationDragRef.current = null
  }

  const autoScrollStage = (event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.types.includes('application/x-estudio-page-image')) return
    const stage = stageScrollRef.current
    if (!stage) return

    const bounds = stage.getBoundingClientRect()
    const edgeSize = Math.min(96, bounds.height * 0.18)
    const distanceFromTop = event.clientY - bounds.top
    const distanceFromBottom = bounds.bottom - event.clientY
    const scrollDelta = distanceFromTop < edgeSize
      ? -Math.ceil((edgeSize - distanceFromTop) / edgeSize * 24)
      : distanceFromBottom < edgeSize
        ? Math.ceil((edgeSize - distanceFromBottom) / edgeSize * 24)
        : 0
    const maxScrollTop = stage.scrollHeight - stage.clientHeight
    stage.scrollTop = Math.max(0, Math.min(maxScrollTop, stage.scrollTop + scrollDelta))
  }
  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {

    event.preventDefault();
    const dragTypes = event.dataTransfer.types
    const isPageImage = dragTypes.includes('application/x-estudio-page-image')

    const isPageOrder = dragTypes.includes('application/x-estudio-page-order')
    if (isPageImage || isPageOrder) {
      tools.setDraggingFile(false)
     if (isPageImage) autoScrollStage(event)
      return
    }
    if (dragTypes.includes('Files')) tools.setDraggingFile(true);
  };

  useEffect(() => {
    if (!showFullScreen) return;

    fabricCanvas?.discardActiveObject();
    fabricCanvas?.requestRenderAll();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowFullScreen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fabricCanvas, showFullScreen]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: globalThis.WheelEvent) => {
      // Only intercept pinch-to-zoom / modified wheel gestures.
      if (!event.ctrlKey && !event.metaKey) return;

      if (event.cancelable) {
        event.preventDefault();
      }

      const zoomFactor = Math.exp(-event.deltaY * 0.01);
      const nextZoom = Math.min(3, Math.max(0.1, currentZoom * zoomFactor));

      setZoom(nextZoom);
    };

    viewport.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => {
      viewport.removeEventListener("wheel", handleWheel);
    };
  }, [currentZoom, setZoom]);

  const handlePageImageDragStart = (event: DragEvent<HTMLElement>, pageId: number | null) => {
    if ( !event.dataTransfer) {
      event.preventDefault()
      return
    }

    const page = pageId === null ? undefined : addedPages.find((item) => item.id === pageId)
    const isActivePage = activePageId === pageId
    event.dataTransfer.effectAllowed = 'copy'
    if(!fabricCanvas || !pageHasImage(pageId)) {
      event.preventDefault()
      return
    }
    const savedState = pageId === null ? getPersistedPageState() : undefined
    const preview = pageId === null ? savedState?.pageOnePreview || pageOnePreview : page?.preview || ''
    const imageSource = pageId === null
      ? savedState?.pageOneImageSource || ''
      : page?.imageSource || page?.imageUrl || ''
    const imageUrl = resolvePageDragSource(
      pageId,
      activePageId,
      isActivePage ? fabricCanvas.toDataURL({ format: 'png', multiplier: 1 }) : '',
      preview,
      imageSource,
    )
    if (!imageUrl) {
      event.preventDefault()
      return
    }

    const snapshot = getPageSnapshot(pageId)
    const snapshotData = snapshot ? JSON.parse(snapshot) as { width?: number; height?: number } : null
    event.dataTransfer.setData('application/x-estudio-page-image', JSON.stringify({
      imageUrl,
      fileName: page?.fileName ?? `Page ${pageOrder.indexOf(pageId) + 1}`,
      width: snapshotData?.width ?? page?.width ?? canvas.dimensions.width,
      height: snapshotData?.height ?? page?.height ?? canvas.dimensions.height,
    } satisfies DraggedPageImage))
  }
  const handlePageReorderDragStart = (event: DragEvent<HTMLButtonElement>, pageId: number | null) => {
    if (!event.dataTransfer) {
      event.preventDefault()
      return
    }
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-estudio-page-order', JSON.stringify(pageId))
  }
 

  const pageHasImage = (pageId: number | null) => {
    if (pageId === activePageId) return canvas.hasImage
    const page = pageId === null ? undefined : addedPages.find((item) => item.id === pageId)
    if (page?.imageUrl) return true
    const snapshot = getPageSnapshot(pageId)
    if (!snapshot) return false
    try {
      const parsed = JSON.parse(snapshot) as { scene?: { objects?: Array<Record<string, unknown> & { type?: string; name?: string }> } }
      return Boolean(parsed.scene?.objects?.some((object) =>
        object.type?.toLowerCase() === 'image' &&
        (object[BASE_IMAGE_PROPERTY] === true || (
          !object.stickerAnimationId && !object.threeDType && !object.emojiId &&
          typeof object.src === 'string'
        )) &&
        object.name !== BACKGROUND_IMAGE_NAME &&
        !isDrawingLayerName(object.name),
      ))
    } catch {
      return false
    }
  }

  const addPage = () => {
    if (pagesSwitching || pendingPageSelectRef.current !== null) return
    const pageId = nextPageIdRef.current
    nextPageIdRef.current += 1
    pendingPageScrollRef.current = pageId
    pendingPageSelectRef.current = pageId
     const activePage = activePageId === null
      ? undefined
      : addedPages.find((page) => page.id === activePageId)
    const width = canvas.dimensions.width || activePage?.width || DEFAULT_PAGE_WIDTH
    const height = canvas.dimensions.height || activePage?.height || DEFAULT_PAGE_HEIGHT
    setAddedPages((pages) => [...pages, {
      id: pageId,
      width,
      height,
    }])
    void ensurePageDocument(pageId, `Page ${pageId}`, width, height)
  }

  const createBlankPage = useCallback(async (width: number, height: number, name: string) => {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return false
    saveActivePage()
    const sourceSnapshot = getPageSnapshot(activePageId)
    if (!sourceSnapshot) return false

    const blankSnapshot = JSON.parse(sourceSnapshot) as {
      width: number
      height: number
      scene: Record<string, unknown> & { objects?: unknown[] }
      editor?: Record<string, unknown>
    }
    blankSnapshot.width = width
    blankSnapshot.height = height
    blankSnapshot.scene.objects = []
    delete blankSnapshot.scene.backgroundImage
    delete blankSnapshot.scene.backgroundColor
    blankSnapshot.scene.background = '#ffffff'
    blankSnapshot.editor = {
      filterId: 'original',
      filterIntensity: 100,
      backgroundRemoved: false,
      backgroundColor: '#ffffff',
    }

    const pageId = nextPageIdRef.current
    nextPageIdRef.current += 1
    const snapshot = JSON.stringify(blankSnapshot)
    pendingPageScrollRef.current = pageId
    pendingPageSelectRef.current = pageId
    setAddedPages((pages) => [...pages, {
      id: pageId,
      fileName: name,
      width,
      height,
      snapshot,
    }])

    if (collaboration.enabled) {
      const pendingDocument = createPageDocument(name, width, height, {
        scene: structuredClone(blankSnapshot.scene),
      }).then((document) => {
        setAddedPages((pages) => attachPageDocumentId(pages, pageId, document.id))
        return document.id
      })
      pageDocumentPromisesRef.current.set(pageId, pendingDocument)
      void pendingDocument.catch((error) => {
        pageDocumentPromisesRef.current.delete(pageId)
        tools.setNotice(error instanceof Error
          ? `Blank page is local, but cloud page creation failed: ${error.message}`
          : 'Blank page is local, but cloud page creation failed.')
      })
    }
    return true
  }, [activePageId, collaboration.enabled, createPageDocument, getPageSnapshot, saveActivePage, setAddedPages, tools])

  const openPageSizeMenu = () => {
    const trigger = pageSizeTriggerRef.current
    if (!trigger) return
    if (pageSizeMenu) {
      setPageSizeMenu(null)
      return
    }
    setPageSizePlatformId(null)
    setPageSizeSearch('')
    const bounds = trigger.getBoundingClientRect()
    const width = Math.min(320, window.innerWidth - 24)
    const maxHeight = Math.min(360, Math.max(160, bounds.top - 24))
    setPageSizeMenu({
      left: Math.max(12, Math.min(window.innerWidth - width - 12, bounds.right - width)),
      top: Math.max(12, bounds.top - maxHeight - 8),
      maxHeight,
    })
  }

  const createPresetPage = (preset: typeof SOCIAL_CANVAS_PRESETS[number]) => {
    setPageSizeMenu(null)
    const platformName = SOCIAL_PLATFORMS.find((platform) => platform.id === preset.platformId)?.name ?? preset.platformId
    const presetName = preset.name.toLowerCase().startsWith(`${platformName.toLowerCase()} `)
      ? preset.name.slice(platformName.length).trim()
      : preset.name
    void createBlankPage(preset.width, preset.height, `${platformName} ${presetName}`).then((created) => {
      if (!created) tools.setNotice(`The ${platformName} page could not be created.`)
    })
  }

  const pageSizePlatformIcons = {
    message: MessageCircle,
    camera: Camera,
    play: CirclePlay,
    at: AtSign,
    users: UsersRound,
    briefcase: BriefcaseBusiness,
  }
  const selectedPageSizePlatform = SOCIAL_PLATFORMS.find((platform) => platform.id === pageSizePlatformId)
  const matchingPageSizePresets = SOCIAL_CANVAS_PRESETS.filter((preset) =>
    preset.platformId === pageSizePlatformId &&
    `${preset.name} ${preset.category} ${preset.width} ${preset.height}`
      .toLowerCase()
      .includes(pageSizeSearch.trim().toLowerCase()),
  )

  useEffect(() => {
    if (!pageSizeMenu) return
    const dismissMenu = (event: PointerEvent) => {
      const target = event.target as Node
      if (!pageSizeMenuRef.current?.contains(target) && !pageSizeTriggerRef.current?.contains(target)) {
        setPageSizeMenu(null)
      }
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPageSizeMenu(null)
    }
    document.addEventListener('pointerdown', dismissMenu)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissMenu)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [pageSizeMenu])


  const duplicatePage = (sourcePageId: number |null=activePageId) => {
    if (activePageId === sourcePageId ) saveActivePage()
    const sourcePage = sourcePageId === null  
      ? undefined
      : addedPages.find((page) => page.id === sourcePageId)
    const pageSnapshot = getPageSnapshot(sourcePageId)
    const imageUrl = sourcePage?.imageUrl ?? (
      sourcePageId === activePageId && canvas.hasImage && fabricCanvas
        ? fabricCanvas.toDataURL({ format: 'png', multiplier: 1 })
        : undefined
    )
    if (!imageUrl && !pageSnapshot) return

    const pageId = nextPageIdRef.current
    nextPageIdRef.current += 1
    const copiedSnapshot = pageSnapshot
      ? JSON.stringify({ ...JSON.parse(pageSnapshot), pageId })
      : undefined
    pendingPageScrollRef.current = pageId
    pendingPageSelectRef.current = pageId
    setAddedPages((pages) => {
      const sourceIndex = sourcePageId === null
        ? -1
        : pages.findIndex((page) => page.id === sourcePageId)
      const insertIndex = sourceIndex < 0 ? 0 : sourceIndex + 1
      const duplicate = {
        id: pageId,
        imageUrl,
        snapshot: copiedSnapshot,
        fileName: `${sourcePage?.fileName ?? 'Page 1'} copy`,
        width: DEFAULT_PAGE_WIDTH,
        height: DEFAULT_PAGE_HEIGHT,
      }
      return [...pages.slice(0, insertIndex), duplicate, ...pages.slice(insertIndex)]
    })
    if (collaboration.enabled && copiedSnapshot) {
      const createDuplicateDocument = async () => {
        const snapshot = JSON.parse(copiedSnapshot) as {
          width?: number
          height?: number
          scene?: Record<string, unknown> & { objects?: Array<Record<string, unknown>> }
        }
        const scene = structuredClone(snapshot.scene)
        if (!scene) throw new Error('The copied page scene is unavailable.')
        scene.objects?.forEach((object) => {
          if (typeof object.src === 'string') {
            object.src = resolveImageSourceToken(object.src) ?? object.src
          }
        })
        const baseImage = scene.objects?.find(
          (object) => object[BASE_IMAGE_PROPERTY] === true,
        )
        let file: File | undefined
        if (baseImage && typeof baseImage.src === 'string') {
          const source = resolveImageSourceToken(baseImage.src) ?? baseImage.src
          const response = await fetch(source)
          if (!response.ok) throw new Error('The copied page image could not be loaded.')
          const blob = await response.blob()
          file = new File(
            [blob],
            sourcePage?.fileName ?? `Page ${pageId} image`,
            { type: blob.type || 'image/png' },
          )
        }
        return createPageDocument(
          `Page ${pageId}`,
          snapshot.width ?? DEFAULT_PAGE_WIDTH,
          snapshot.height ?? DEFAULT_PAGE_HEIGHT,
          {
            scene,
            file,
            originalImageObjectId: file ? crypto.randomUUID() : undefined,
          },
        )
      }
      const pendingDocument = createDuplicateDocument().then((document) => {
        setAddedPages((pages) => attachPageDocumentId(pages, pageId, document.id))
        return document.id
      })
      pageDocumentPromisesRef.current.set(pageId, pendingDocument)
      void pendingDocument.catch((error) => {
        pageDocumentPromisesRef.current.delete(pageId)
        tools.setNotice(error instanceof Error
          ? `Duplicate is local, but cloud page creation failed: ${error.message}`
          : 'Duplicate is local, but cloud page creation failed.')
      })
    } else {
      void ensurePageDocument(pageId, `Page ${pageId}`)
    }
    movePageAfterSource(pageId, sourcePageId)
  }

  const uploadPageImage = (pageId: number, file?: File) => {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      tools.setNotice('Choose a PNG, JPG, or WebP image.')
      return
    }
    if (file.size > 30 * 1024 * 1024) {
      tools.setNotice('Images must be smaller than 30 MB.')
      return
    }

    const uploadVersion = (pageUploadVersionsRef.current.get(pageId) ?? 0) + 1
    pageUploadVersionsRef.current.set(pageId, uploadVersion)
    const reader = new FileReader()
    reader.onload = () => {
      if (pageUploadVersionsRef.current.get(pageId) !== uploadVersion) return
      if (typeof reader.result !== 'string') {
        tools.setNotice('This image could not be opened. Please choose another file.')
        return
      }

      const imageUrl = reader.result
      const image = new Image()
      image.onload = () => {
        if (pageUploadVersionsRef.current.get(pageId) !== uploadVersion) return
        setAddedPages((pages) => pages.map((page) => page.id === pageId
          ? {
              ...page,
              imageUrl,
              fileName: file.name,
              width: page.width ?? canvas.dimensions.width,
              height: page.height ?? canvas.dimensions.height,
            }
          : page))
        void (async () => {
          try {
            await activatePage(pageId)
            const pageDocumentId = await ensurePageDocument(pageId, `Page ${pageId}`)
            await tools.uploadFile(
              file,
              undefined,
              { replaceExisting: pageHasImage(pageId) },
              pageDocumentId,
            )
            await new Promise<void>((resolve) => {
              requestAnimationFrame(() => resolve())
            })

            if (fabricCanvas) {
              fabricCanvas.requestRenderAll()

              const preview = fabricCanvas.toDataURL({
                format: 'png',
                multiplier: 0.2,
              })

              setAddedPages((pages) =>
                pages.map((page) =>
                  page.id === pageId
                    ? { ...page, preview }
                    : page,
                ),
              )
            }
          } catch (error) {
            console.error('Page image upload failed:', error)
            tools.setNotice('Could not upload the image to this page.')
          }
        })()
      }
      image.onerror = () => {
        if (pageUploadVersionsRef.current.get(pageId) === uploadVersion) {
          tools.setNotice('This image could not be opened. Please choose another file.')
        }
      }
      image.src = imageUrl
    }
    reader.onerror = () => {
      if (pageUploadVersionsRef.current.get(pageId) === uploadVersion) {
        tools.setNotice('This image could not be opened. Please choose another file.')
      }
    }
    reader.readAsDataURL(file)
  }

    const handlePageDragOver = (event: DragEvent<HTMLElement>, pageId: number | null) => {
    if (event.dataTransfer.types.includes('application/x-estudio-page-order')) {
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'move'
      setDropTargetPageId(pageId === null ? 'first' : pageId)
      return
    }
    const isPageImage = event.dataTransfer.types.includes('application/x-estudio-page-image')
    const isFile = event.dataTransfer.types.includes('Files')
    if (!isPageImage && !isFile) return
    event.preventDefault()
    event.stopPropagation()
    if (isPageImage) autoScrollStage(event)
    event.dataTransfer.dropEffect = 'copy'
    setDropTargetPageId(pageId)
  }

  const handleFirstPageDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes('application/x-estudio-page-image')) return
    event.preventDefault()
    event.stopPropagation()
    autoScrollStage(event)
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleFirstPageDrop = async (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes('application/x-estudio-page-image')) return
    event.preventDefault()
    event.stopPropagation()

    try {
      const draggedImage = JSON.parse(
        event.dataTransfer.getData('application/x-estudio-page-image'),
      ) as Partial<DraggedPageImage>
      if (
        typeof draggedImage.imageUrl !== 'string' ||
        typeof draggedImage.width !== 'number' ||
        typeof draggedImage.height !== 'number' ||
        (!draggedImage.imageUrl.startsWith('data:image/') && !draggedImage.imageUrl.startsWith('blob:'))
      ) {
        throw new Error('Invalid image data.')
      }

      const response = await fetch(draggedImage.imageUrl)
      const imageBlob = await response.blob()
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(imageBlob.type)) {
        throw new Error('Unsupported image type.')
      }

      const file = new File(
        [imageBlob],
        draggedImage.fileName ?? 'Page image',
        { type: imageBlob.type },
      )
      await activatePage(null, async () => {
        await tools.uploadFile(file)
        saveActivePage()
      })
    } catch {
      tools.setNotice('Could not place that image on Page 1.')
    }
  }

  const handlePageDrop = async (event: DragEvent<HTMLElement>, pageId: number) => {
    event.preventDefault()
    event.stopPropagation()
    setDropTargetPageId(null)
    const targetPage = addedPages.find((page) => page.id === pageId)

    const data = event.dataTransfer.getData('application/x-estudio-page-image')
    if (!data) {
      const file = event.dataTransfer.files[0]
      if (!file) return
      uploadPageImage(pageId, file)
      return
    }

    try {
      const draggedImage = JSON.parse(data) as Partial<DraggedPageImage>
      if (
        typeof draggedImage.imageUrl !== 'string' ||
        typeof draggedImage.width !== 'number' ||
        typeof draggedImage.height !== 'number'
      ) return

      setAddedPages((pages) => pages.map((page) => page.id === pageId
        ? {
            ...page,
            imageUrl: draggedImage.imageUrl,
            fileName: draggedImage.fileName ?? 'Dropped image',
            width: targetPage?.width ?? canvas.dimensions.width,
            height: targetPage?.height ?? canvas.dimensions.height,
          }
        : page))
      const response = await fetch(draggedImage.imageUrl)
      const imageBlob = await response.blob()
      await activatePage(pageId, async () => {
        const pageDocumentId = await ensurePageDocument(pageId, `Page ${pageId}`)
        await tools.uploadFile(new File(
          [imageBlob],
          draggedImage.fileName ?? 'Dropped image',
          { type: imageBlob.type || 'image/png' },
        ), undefined, undefined, pageDocumentId ?? targetPage?.documentId)
        saveActivePage()
      })
    } catch {
      tools.setNotice('Could not place that image on this page.')
    }
  }

  const handlePageThumbnailDrop = (event: DragEvent<HTMLDivElement>, pageId: number | null) => {
    if (event.dataTransfer.types.includes('application/x-estudio-page-order')) {
      event.preventDefault()
      event.stopPropagation()
      setDropTargetPageId(null)
      try {
        const fromId = JSON.parse(event.dataTransfer.getData('application/x-estudio-page-order')) as unknown
        if (fromId === null || Number.isInteger(fromId)) reorderPages(fromId as number | null, pageId)
      } catch {
        return
      }
      return
    }
 
    if (pageId === null) void handleFirstPageDrop(event)
    else void handlePageDrop(event, pageId)
  }
 

  const handleWorkspaceDrop = (event: DragEvent<HTMLDivElement>) => {
    handleDrop(event)
  }

  const deletePage = useCallback((pageId: number) => {
    if (deletingPageRef.current) return
    const page = addedPages.find((item) => item.id === pageId)
    if (!page) return
    deletingPageRef.current = true
    setDeletingPageId(pageId)
    const pendingDocument = pageDocumentPromisesRef.current.get(pageId)
    const pageSources = [page.imageUrl, page.imageSource]
      .filter((source): source is string => Boolean(source))
    if (page.documentId) {
      deletedRemotePageIdsRef.current.add(page.documentId)
      pageRefreshVersionsRef.current.set(
        page.documentId,
        (pageRefreshVersionsRef.current.get(page.documentId) ?? 0) + 1,
      )
    }
    const nextPageId = addedPages.find((item) => item.id !== pageId)?.id ?? null
    const activation = activePageId === pageId ? activatePage(nextPageId, undefined, false) : Promise.resolve()

    setPageOrder(pageOrder.filter((orderedPageId) => orderedPageId !== pageId))
    pageUploadInputsRef.current.delete(pageId)
    thumbnailElementsRef.current.delete(pageId)
    pageUploadVersionsRef.current.delete(pageId)
    lastWorkspaceOrderRef.current = ''
    if (addedPages.length === 1) {
      stageScrollRef.current?.style.removeProperty('--page-scroll-tail')
    }

    return (async () => {
      try {
        await activation
        const documentId = await resolvePageDocumentId(page.documentId, pendingDocument)
        pageDocumentPromisesRef.current.delete(pageId)
        if (documentId && documentId !== page.documentId) {
          deletedRemotePageIdsRef.current.add(documentId)
          pageRefreshVersionsRef.current.set(
            documentId,
            (pageRefreshVersionsRef.current.get(documentId) ?? 0) + 1,
          )
        }
        if (documentId || pageSources.length) {
          const result = await deletePageDocument(documentId, pageSources)
          if (result.storageCleanupError) {
            tools.setNotice(`Page deleted, but some stored assets could not be removed: ${result.storageCleanupError}`)
          }
        }
        setAddedPages((pages) => pages.filter((item) => item.id !== pageId))
      } catch (error) {
        if (page.documentId) {
          deletedRemotePageIdsRef.current.delete(page.documentId)
          unmarkPageDocumentDeleted(page.documentId)
        }
        const resolvedDocumentId = await pendingDocument?.catch(() => undefined)
        if (resolvedDocumentId) {
          deletedRemotePageIdsRef.current.delete(resolvedDocumentId)
          unmarkPageDocumentDeleted(resolvedDocumentId)
        }
        setAddedPages((pages) => pages.some((item) => item.id === pageId)
          ? pages
          : [...pages, page])
        setPageOrder(pageOrder)
        tools.setNotice(error instanceof Error
          ? `Page could not be deleted from cloud storage: ${error.message}`
          : 'Page could not be deleted from cloud storage.')
      } finally {
        deletingPageRef.current = false
        setDeletingPageId(null)
        if (page.imageUrl) {
          const usedByAnotherPage = addedPages.some(
            (item) => item.id !== pageId && item.imageUrl === page.imageUrl,
          )
          if (!usedByAnotherPage) {
            URL.revokeObjectURL(page.imageUrl)
            pageObjectUrlsRef.current.delete(page.imageUrl)
          }
        }
      }
    })()
  }, [activePageId, addedPages, activatePage, deletePageDocument, pageOrder, setAddedPages, setPageOrder, tools])
  const removeFirstPage = async () => {
    if (activePageId !== null) {
      await flushPendingSave()
      saveActivePage()
    }
    return true
  }

  const handleDeleteFirstPage = async () => {
    if (deletingPageRef.current) return
    deletingPageRef.current = true
    setDeletingPageId('first')
    const firstPageDocumentId = rootPageDocumentIdRef.current
    const firstPageImageSource = getPersistedPageState().pageOneImageSource
    const firstPageSources = firstPageImageSource ? [firstPageImageSource] : []
    try {
      await removeFirstPage()
      if (!firstPageDocumentId) {
        tools.deleteImage()
        rootPageDocumentIdRef.current = ''
        setRootPageDocumentId('')
        setPageOrder([null, ...pageOrder.filter((pageId) => pageId !== null)])
        return
      }
      try {
        const result = await deletePageDocument(firstPageDocumentId, firstPageSources)
        if (result.deleted) markPageDocumentDeleted(firstPageDocumentId)
        const promotedPageId = pageOrder.find((pageId) =>
          pageId !== null && addedPages.some((page) => page.id === pageId && page.documentId),
        )
        const promotedPage = addedPages.find((page) => page.id === promotedPageId && page.documentId) ??
          addedPages.find((page) => Boolean(page.documentId))
        if (promotedPage?.documentId) {
          await openCollaborationDocument(promotedPage.documentId, false)
          rootPageDocumentIdRef.current = promotedPage.documentId
          setRootPageDocumentId(promotedPage.documentId)
          setActivePageId(null)
          const remainingPages = addedPages.filter((page) => page.id !== promotedPage.id)
          setAddedPages(remainingPages)
          setPageOrder([
            null,
            ...pageOrder.filter((pageId) => pageId !== null && pageId !== promotedPage.id),
            ...remainingPages
              .map((page) => page.id)
              .filter((pageId) => !pageOrder.includes(pageId)),
          ])
          lastWorkspaceOrderRef.current = ''
        } else {
          tools.deleteImage()
          rootPageDocumentIdRef.current = ''
          setRootPageDocumentId('')
          setPageOrder([null, ...pageOrder.filter((pageId) => pageId !== null)])
        }
        if (result.storageCleanupError) {
          tools.setNotice(`Page deleted, but some stored assets could not be removed: ${result.storageCleanupError}`)
        }
      } catch (error) {
        tools.setNotice(error instanceof Error
          ? `Page could not be deleted from cloud storage: ${error.message}`
          : 'Page could not be deleted from cloud storage.')
      }
    } catch (error) {
      tools.setNotice(error instanceof Error
        ? `Page could not be deleted: ${error.message}`
        : 'Page could not be deleted.')
    } finally {
      deletingPageRef.current = false
      setDeletingPageId(null)
    }
  }

  const replaceActivePageImage = () => {
    if (activePageId === null) {
      firstPageUploadInputRef.current?.click()
      return
    }
    pageUploadInputsRef.current.get(activePageId)?.click()
  }

  const deleteActivePage = () => {
    if (activePageId === null) {
      void handleDeleteFirstPage()
      return
    }
    void deletePage(activePageId)
  }

  const canDeleteActivePage = activePageId === null || addedPages.length > 0
 
  const orderedPageIds = [
    ...pageOrder.filter((pageId) => pageId === null || addedPages.some((page) => page.id === pageId)),
    ...addedPages.map((page) => page.id).filter((pageId) => !pageOrder.includes(pageId)),
  ]
  if (!orderedPageIds.includes(null)) orderedPageIds.unshift(null)

      useEffect(() => {
    const stage = stageScrollRef.current
    if (!stage) return

    const handlePageWheelNavigation = (event: WheelEvent) => {
      if (
        editorMode.active !== 'image' ||
        event.ctrlKey ||
        event.metaKey ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX)
      ) return

      const target = event.target
      if (target instanceof Element && target.closest('button, input, textarea, select, [contenteditable="true"], [role="dialog"]')) return

      const deltaY = event.deltaMode === 1
        ? event.deltaY * 16
        : event.deltaMode === 2
          ? event.deltaY * stage.clientHeight
          : event.deltaY
      if (!deltaY) return

      const currentIndex = orderedPageIds.indexOf(activePageId)
      const nextIndex = currentIndex + (deltaY > 0 ? 1 : -1)
      if (currentIndex < 0 || nextIndex < 0 || nextIndex >= orderedPageIds.length) return

      event.preventDefault()
      if (pageWheelIdleTimeoutRef.current !== null) {
        window.clearTimeout(pageWheelIdleTimeoutRef.current)
      }
      pageWheelIdleTimeoutRef.current = window.setTimeout(() => {
        pageWheelDeltaRef.current = 0
        pageWheelIdleTimeoutRef.current = null
      }, 180)

      if (pageWheelNavigationRef.current || pagesSwitching) return
      pageWheelDeltaRef.current += deltaY
      if (Math.abs(pageWheelDeltaRef.current) < 40) return

      pageWheelNavigationRef.current = true
      pageWheelDeltaRef.current = 0
      void activatePage(orderedPageIds[nextIndex])
        .catch((error: unknown) => {
          tools.setNotice(error instanceof Error ? error.message : 'The page could not be opened.')
        })
        .finally(() => {
          window.setTimeout(() => {
            pageWheelNavigationRef.current = false
          }, 300)
        })
    }

    stage.addEventListener('wheel', handlePageWheelNavigation, { passive: false })
    return () => stage.removeEventListener('wheel', handlePageWheelNavigation)
  }, [activePageId, activatePage, editorMode.active, orderedPageIds, pagesSwitching, tools])

  useEffect(() => () => {
    if (pageWheelIdleTimeoutRef.current !== null) {
      window.clearTimeout(pageWheelIdleTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    registerPageActions({
      replace: (pageId) => pageUploadInputsRef.current.get(pageId)?. click(),
      delete: deletePage,
      select: activatePage,
      createBlank: createBlankPage,
    })
    return () => registerPageActions(null)
  }, [activatePage, createBlankPage, deletePage, registerPageActions])
  
  const activateSelectedObjectTool = (tool: EditorTool) => {
    const selectedObject = canvas.selected
    activateToolPanel(tool)
    if (!selectedObject || !fabricCanvas?.getObjects().includes(selectedObject)) return
    fabricCanvas.setActiveObject(selectedObject)
    fabricCanvas.requestRenderAll()
  }
  const replaceSelectedShape = (kind: ShapeKind) => {
    const selected = canvas.selected
    if (!selected || !fabricCanvas || selected.get('layerLocked') === true) return
    const objectIndex = fabricCanvas.getObjects().indexOf(selected)
    if (objectIndex < 0) return

    const currentFill = typeof selected.fill === 'string' ? selected.fill : shapes.fill
    const replacement = buildShapeObject({
      kind,
      fill: currentFill,
      transparentFill: currentFill === 'rgba(0,0,0,0)',
      stroke: typeof selected.stroke === 'string' ? selected.stroke : shapes.stroke,
      strokeWidth: selected.strokeWidth ?? shapes.strokeWidth,
      opacity: (selected.opacity ?? 1) * 100,
      name: String(selected.get('name') ?? shapeNames[kind]),
    }, {
      left: selected.left ?? 0,
      top: selected.top ?? 0,
      width: Math.max(1, selected.getScaledWidth()),
      height: Math.max(1, selected.getScaledHeight()),
    })
    replacement.set({
      angle: selected.angle ?? 0,
      flipX: selected.flipX,
      flipY: selected.flipY,
      comments: selected.get('comments'),
      link: selected.get('link'),
    })
    replacement.setPositionByOrigin(selected.getCenterPoint(), 'center', 'center')
    fabricCanvas.remove(selected)
    fabricCanvas.insertAt(objectIndex, replacement)
    fabricCanvas.setActiveObject(replacement)
    fabricCanvas.fire('object:modified', { target: replacement })
    fabricCanvas.requestRenderAll()
  }
  const activateSelectedImageTool = activateSelectedObjectTool

  return (
    <section
      className={`workspace ${editorMode.active === "video" ? "video-mode" : ""} ${tools.active === "music" ? " music-mode" : ""}${showFullScreen ? " focus-mode" : ""}`}
    >
      {editorMode.active === "image" && tools.active !== "layers" && canvas.objects.length !== 0 && <LayersRail />}
      <div
        className="stage"
        ref={(element) => {
          stageRef.current = element
          setStageRef(element)
        }}
        onDragOver={handleDragOver}
        onDragLeave={() => tools.setDraggingFile(false)}
        onDrop={handleWorkspaceDrop}
      >
        <div
          className="stage-page-main active-page"
          aria-label={`Page ${Math.max(1, pageOrder.indexOf(activePageId) + 1)}`}
          aria-current="page"
        >
          <div className="canvas-holder">
            <CanvasSurface
              scale={canvas.fitScale * canvas.zoom}
              width={canvas.dimensions.width}
              height={canvas.dimensions.height}
              setCanvasElement={setCanvasElement}
              showDrawingCursor={showDrawingCursor}
              brushSize={drawing.brushSize * (drawing.activeMode === 'highlighter' ? 3 : 1)}
              cursorIcon={CursorIcon}
              isResizeCursor={Boolean(resizeCursor)}
              surfaceRef={canvasSurfaceRef}
              onDragOver={handleFirstPageDragOver}
              onDrop={(event) => activePageId === null
                ? void handleFirstPageDrop(event)
                : void handlePageDrop(event, activePageId)}
            >
              {background.isRemoving && backgroundImageBounds && (
                <div
                  className="background-image-processing-overlay"
                  style={{
                    left: backgroundImageBounds.left,
                    top: backgroundImageBounds.top,
                    width: backgroundImageBounds.width,
                    height: backgroundImageBounds.height,
                  }}
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle className="background-spinner" size={22} aria-hidden="true" />
                  <span>{background.progress || 'Removing background…'}</span>
                  <span
                    className="background-image-progress-track"
                    role="progressbar"
                    aria-label="Background removal progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Number.parseInt(background.progress.match(/^(\d{1,3})%/)?.[1] ?? '0', 10)}
                  >
                    <span
                      className="background-image-progress-fill"
                      style={{ width: `${background.progress.match(/^(\d{1,3})%/)?.[1] ?? 0}%` }}
                    />
                  </span>
                </div>
              )}
              {canvas.hasDocument && editorMode.active === 'image' && (
                <>
                  <div
                    className="active-page-toolbar"
                    style={{
                      top: -8,
                      right: 0,
                      transform: `translateY(-100%) scale(${1 / Math.max(0.001, canvas.fitScale * canvas.zoom)})`,
                    }}
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    <button type="button" onClick={() => setSaveDialogOpen(true)} disabled={pagesSwitching} aria-label="Save template" title="Save template">
                      <BookmarkPlus size={18} />
                    </button>
                    <button type="button" onClick={addPage} disabled={pagesSwitching} aria-label="Add page" title="Add page">
                      <CopyPlus size={18} />
                    </button>
                    <button type="button" onClick={replaceActivePageImage} disabled={pagesSwitching} aria-label="Replace image on active page" title="Replace image">
                      <RotateCcw size={17} />
                    </button>
                    <button type="button" className="active-page-delete" onClick={deleteActivePage} disabled={pagesSwitching || !canDeleteActivePage || deletingPageId !== null} aria-label={deletingPageId === (activePageId ?? 'first') ? 'Deleting active page' : 'Delete active page'} title={deletingPageId === (activePageId ?? 'first') ? 'Deleting page…' : 'Delete page'} aria-busy={deletingPageId === (activePageId ?? 'first')}>
                      {deletingPageId === (activePageId ?? 'first')
                        ? <LoaderCircle className="upload-spinner" size={17} />
                        : <Trash2 size={17} />}
                    </button>
                  </div>
                  <input
                    ref={firstPageUploadInputRef}
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      void tools.uploadFile(event.currentTarget.files?.[0], undefined, { replaceExisting: true })
                      event.currentTarget.value = ''
                    }}
                  />
                </>
              )}
              {!canvas.selected && hoveredObject && fabricCanvas?.getObjects().includes(hoveredObject) && (
                <svg
                  className="full-selection-outline hover-selection-outline"
                  width={canvas.dimensions.width}
                  height={canvas.dimensions.height}
                  viewBox={`0 0 ${canvas.dimensions.width} ${canvas.dimensions.height}`}
                  aria-hidden="true"
                >
                  <polygon
                    points={hoveredObject.getCoords().map((point) => `${point.x},${point.y}`).join(' ')}
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth={1.5 / toolbarScale}
                    strokeDasharray={`${5 / toolbarScale} ${4 / toolbarScale}`}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              )}
              {fabricCanvas && canvas.selected && selectedBounds && (() => {
                void selectionTransformVersion
                const selected = canvas.selected
                const center = selected.getCenterPoint()
                const width = selected.getScaledWidth()
                const height = selected.getScaledHeight()
                const angle = ((selected.angle ?? 0) * Math.PI) / 180
                const cosine = Math.cos(angle)
                const sine = Math.sin(angle)
                const corners = [
                  [-width / 2, -height / 2],
                  [width / 2, -height / 2],
                  [width / 2, height / 2],
                  [-width / 2, height / 2],
                ].map(([x, y]) => ({
                  x: center.x + x * cosine - y * sine,
                  y: center.y + x * sine + y * cosine,
                }))
                const points = corners.map((corner) => `${corner.x},${corner.y}`).join(' ')

                return (
                  <svg
                    className="full-selection-outline"
                    width={canvas.dimensions.width}
                    height={canvas.dimensions.height}
                    viewBox={`0 0 ${canvas.dimensions.width} ${canvas.dimensions.height}`}
                    aria-hidden="true"
                  >
                    <polygon
                      points={points}
                      fill="none"
                      stroke="#8b5cf6"
                      strokeWidth={2 / toolbarScale}
                      vectorEffect="non-scaling-stroke"
                    />
                    {[
                      { ...corners[0], name: 'tl' },
                      { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2, name: 't' },
                      { ...corners[1], name: 'tr' },
                      { x: (corners[1].x + corners[2].x) / 2, y: (corners[1].y + corners[2].y) / 2, name: 'r' },
                      { ...corners[2], name: 'br' },
                      { x: (corners[2].x + corners[3].x) / 2, y: (corners[2].y + corners[3].y) / 2, name: 'b' },
                      { ...corners[3], name: 'bl' },
                      { x: (corners[3].x + corners[0].x) / 2, y: (corners[3].y + corners[0].y) / 2, name: 'l' },
                    ].map((handle) => (
                      <circle
                        key={handle.name}
                        cx={handle.x}
                        cy={handle.y}
                        // eslint-disable-next-line react-hooks/refs
                        onPointerDown={(event) => beginSelectionResize(event, handle.name)}
                        onPointerMove={moveSelectionResize}
                        onPointerUp={endSelectionResize}
                        onPointerCancel={endSelectionResize}
                        onLostPointerCapture={endSelectionResize}
                        style={{
                          pointerEvents: 'all',
                          cursor: ({
                            tl: 'nwse-resize',
                            t: 'ns-resize',
                            tr: 'nesw-resize',
                            r: 'ew-resize',
                            br: 'nwse-resize',
                            b: 'ns-resize',
                            bl: 'nesw-resize',
                            l: 'ew-resize',
                          } as Record<string, string>)[handle.name],
                        }}
                        r={6 / toolbarScale}
                        fill="#ffffff"
                        stroke="#8b5cf6"
                        strokeWidth={2 / toolbarScale}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                )
              })()}
              {fabricCanvas && canvas.selected && selectedRotationHandle && !selectedThreeDObject && !canvas.selected.controls.rotate3d && canvas.selected.get('layerLocked') !== true && (
                <button
                  type="button"
                  className="selection-rotate-handle"
                  aria-label="Drag to rotate object"
                  title="Drag to rotate"
                  style={{
                    left: selectedRotationHandle.left,
                    top: selectedRotationHandle.top,
                    transform: `translate(-50%, -50%) scale(${1 / toolbarScale})`,
                  }}
                  onPointerDown={beginSelectionRotation}
                  onPointerMove={moveSelectionRotation}
                  onPointerUp={endSelectionRotation}
                  onPointerCancel={endSelectionRotation}
                >
                  <RotateCw size={15} strokeWidth={2.2} />
                </button>
              )}
              {fabricCanvas && selectedThreeDObject && selectedThreeDBounds && (
              <button
                type="button"
                className="three-d-rotate-handle"
                aria-label="Drag to rotate 3D object"
                title="Drag to rotate"
                style={{
                  left: selectedThreeDBounds.left + selectedThreeDBounds.width / 2,
                  top: selectedThreeDBounds.top + selectedThreeDBounds.height / 2,
                  transform: `translate(-50%, -50%) scale(${1/ Math.max(0.5, canvas.fitScale * canvas.zoom,0.001)})`,
                }}
                onPointerDown={beginThreeDRotation}
                onPointerMove={moveThreeDRotation}
                onPointerUp={endThreeDRotation}
                onPointerCancel={endThreeDRotation}
              ><Rotate3D size={28} strokeWidth={2.8} /></button>
              )}
              {fabricCanvas && canvas.selected && selectedBounds && (
                <>
                  {(canvas.selectedIsImage || selectedObjectCanEditShape) && (
                    <div
                      className={`selection-toolbar-stack${canvas.selectedIsImage ? ' selected-image-toolbar-stack' : ' selected-shape-toolbar-stack'}`}
                      ref={floatingToolbarRef}
                      style={{
                        transform: `translate(-50%, -100%) scale(${1 / toolbarScale})`,
                      }}
                      onPointerDown={(event) => event.stopPropagation()}
                    >
                <div
                  className={`selected-image-toolbar${canvas.selectedIsImage ? '' : ' selected-shape-toolbar'}`}
                  aria-label={canvas.selectedIsImage ? "Selected image editing tools" : "Selected shape editing tools"}
                >
                  {canvas.selectedIsImage ? <>
                    <button type="button" className="selected-image-toolbar-label-button selected-image-toolbar-edit-button" onClick={onEditImage} title="Edit image" aria-label="Edit image"><Pencil size={15} /><span>Edit</span></button>
                    {/* <button type="button" className="selected-image-toolbar-label-button selected-image-toolbar-edit-button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onOpenColour() }} title="Edit image colours" aria-label="Edit image colours"><Palette size={15} /><span>Colour</span></button> */}
                    {canvas.selected.get(BASE_IMAGE_PROPERTY) === true && <button type="button" className="selected-image-toolbar-label-button selected-image-toolbar-edit-button" onClick={replaceActivePageImage} title="Replace image" aria-label="Replace image"><Replace size={15} /><span>Replace</span></button>}
                    <button
                      type="button"
                      className="selected-image-toolbar-label-button selected-image-toolbar-edit-button"
                      onClick={() => {
                        onOpenBackground()
                        if (!background.removed) void background.remove()
                      }}
                      disabled={background.isRemoving}
                      title={background.removed ? "Restore background" : "Remove background"}
                      aria-label={background.removed ? "Restore background" : "Remove background"}
                    >
                      <Eraser size={15} />
                      <span>{background.isRemoving ? "Removing…" : "BG Remover"}</span>
                    </button>
                    <button type="button" onClick={() => activateSelectedImageTool("adjust")} title="Adjust image" aria-label="Adjust image"><SlidersHorizontal size={18} /></button>
                    <button
                      type="button"
                      className="selected-image-color-swatch"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => { event.stopPropagation(); onOpenColour() }}
                      title="Edit image colours"
                      aria-label="Edit image colours"
                    ><Palette size={16} /></button>
                    <button type="button" className="selected-image-toolbar-label-button" onClick={() => tools.beginCrop()} title="Crop image" aria-label="Crop image"><Crop size={15} /><span>Crop</span></button>
                    <button
                      ref={flipButtonRef}
                      type="button"
                      className="selected-image-toolbar-label-button"
                      aria-haspopup="menu"
                      aria-expanded={flipMenuPosition !== null}
                      onClick={() => {
                        const bounds = flipButtonRef.current?.getBoundingClientRect()
                        if (!bounds) return
                        const menuHeight = 88
                        setFlipMenuPosition(flipMenuPosition ? null : {
                          left: Math.max(8, Math.min(window.innerWidth - 180, bounds.left)),
                          top: bounds.bottom + menuHeight + 8 > window.innerHeight
                            ? Math.max(8, bounds.top - menuHeight - 8)
                            : bounds.bottom + 8,
                        })
                      }}
                      title="Flip image"
                      aria-label="Flip image"
                    >
                      <FlipHorizontal2 size={15} /><span>Flip</span>
                    </button>
                    {flipMenuPosition && createPortal(
                      <div
                        ref={flipMenuRef}
                        className="selected-image-flip-menu"
                        role="menu"
                        aria-label="Flip image"
                        style={{ left: flipMenuPosition.left, top: flipMenuPosition.top }}
                      >
                        <button type="button" role="menuitem" onClick={crop.flipHorizontal}>
                          <FlipHorizontal2 size={17} /> Flip horizontal
                        </button>
                        <button type="button" role="menuitem" onClick={crop.flipVertical}>
                          <FlipVertical2 size={17} /> Flip vertical
                        </button>
                      </div>,
                      document.body,
                    )}
                    <button type="button" className="selected-image-toolbar-label-button selected-image-toolbar-edit-button" onClick={() => activateSelectedImageTool("animate")} title="Animate image" aria-label="Animate image"><Sparkles size={15} /><span>Animate</span></button>
                  </> : <>
                    <button type="button" className="selected-image-toolbar-label-button selected-image-toolbar-edit-button" onClick={() => activateSelectedObjectTool("shapes")} title="Edit shape" aria-label="Edit shape"><span>Edit</span></button>
                    <select
                      className="selected-shape-replace-control"
                      defaultValue=""
                      aria-label="Replace selected object with a shape"
                      title="Replace with a shape"
                      disabled={canvas.selected.get('layerLocked') === true}
                      onChange={(event) => {
                        if (event.target.value) replaceSelectedShape(event.target.value as ShapeKind)
                        event.currentTarget.value = ''
                      }}
                    >
                      <option value="" disabled>Replace</option>
                      {Object.entries(shapeNames).map(([kind, name]) => (
                        <option key={kind} value={kind}>{name}</option>
                      ))}
                    </select>
                    <label className="selected-image-color-swatch" title="Shape color" aria-label="Shape color">
                      <input
                        type="color"
                        value={typeof canvas.selected.fill === "string" && /^#[\da-f]{6}$/i.test(canvas.selected.fill)
                          ? canvas.selected.fill
                          : typeof canvas.selected.stroke === "string" && /^#[\da-f]{6}$/i.test(canvas.selected.stroke)
                            ? canvas.selected.stroke
                            : shapes.fill}
                        onChange={(event) => {
                          const useStroke = !(typeof canvas.selected?.fill === "string" && /^#[\da-f]{6}$/i.test(canvas.selected.fill)) &&
                            typeof canvas.selected?.stroke === "string" && /^#[\da-f]{6}$/i.test(canvas.selected.stroke)
                          if (useStroke) {
                            shapes.setStroke(event.target.value)
                            shapes.updateAppearance("stroke", event.target.value)
                          } else {
                            shapes.setFill(event.target.value)
                            shapes.updateAppearance("fill", event.target.value)
                          }
                        }}
                        aria-label="Shape color"
                      />
                    </label>
                    <button
                      ref={flipButtonRef}
                      type="button"
                      className="selected-image-toolbar-label-button"
                      aria-haspopup="menu"
                      aria-expanded={flipMenuPosition !== null}
                      onClick={() => {
                        const bounds = flipButtonRef.current?.getBoundingClientRect()
                        if (!bounds) return
                        const menuHeight = 88
                        setFlipMenuPosition(flipMenuPosition ? null : {
                          left: Math.max(8, Math.min(window.innerWidth - 180, bounds.left)),
                          top: bounds.bottom + menuHeight + 8 > window.innerHeight
                            ? Math.max(8, bounds.top - menuHeight - 8)
                            : bounds.bottom + 8,
                        })
                      }}
                      title="Flip shape"
                      aria-label="Flip shape"
                    >
                      <span>Flip</span>
                    </button>
                    {flipMenuPosition && createPortal(
                      <div
                        ref={flipMenuRef}
                        className="selected-image-flip-menu"
                        role="menu"
                        aria-label="Flip shape"
                        style={{ left: flipMenuPosition.left, top: flipMenuPosition.top }}
                      >
                        <button type="button" role="menuitem" onClick={() => { crop.flipHorizontal(); setFlipMenuPosition(null) }}>
                          <FlipHorizontal2 size={17} /> Flip horizontal
                        </button>
                        <button type="button" role="menuitem" onClick={() => { crop.flipVertical(); setFlipMenuPosition(null) }}>
                          <FlipVertical2 size={17} /> Flip vertical
                        </button>
                      </div>,
                      document.body,
                    )}
                    <button type="button" onClick={() => shapes.updateAppearance('opacity', (canvas.selected?.opacity ?? 1) > 0.5 ? 0.5 : 1)} title="Toggle shape transparency" aria-label="Toggle shape transparency"><Blend size={17} /></button>
                    <button type="button" className="selected-image-toolbar-label-button selected-image-toolbar-edit-button" onClick={() => activateSelectedObjectTool("animate")} title="Animate shape" aria-label="Animate shape"><span>Animate</span></button>
                  </>}
                </div>
                    </div>
                  )}
                <div
                  className={`floating-object-toolbar${selectedObjectIsText ? ' selected-text-format-toolbar' : canvas.selectedIsImage ? ' selected-image-action-toolbar' : ''}`}
                    ref={selectedObjectIsText ? selectedTextFormatToolbarRef : canvas.selectedIsImage || selectedObjectCanEditShape ? selectedImageActionToolbarRef : undefined}
                    style={{
                    left: selectedObjectIsText ? canvas.dimensions.width / 2 : (selectedTextAnchorBounds?.left ?? selectedBounds?.left ?? 0) + (selectedTextAnchorBounds?.width ?? selectedBounds?.width ?? 0) / 2,
                    top: selectedObjectIsText ? 0 : (selectedTextAnchorBounds?.top ?? selectedBounds?.top ?? 0) - (selectedObjectIsChart ? 22 : 8),
                    transform: `translate(-50%, ${selectedObjectIsText ? '0' : '-100%'}) scale(${1 / toolbarScale})`,
                    }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  {selectedObjectIsChart && (
                    <button type="button" onClick={() => activateSelectedObjectTool('charts')} aria-label="Edit chart" title="Edit chart"><ChartNoAxesColumnIncreasing size={18} /></button>
                  )}
                  {selectedObjectCanEditShape && (
                    <button type="button" onClick={() => activateSelectedObjectTool('shapes')} aria-label="Edit shape" title="Edit shape"><SlidersHorizontal size={18} /></button>
                  )}
                  {text.selected && canvas.selected === text.selected && (
                    <div className="selected-text-tools" aria-label="Selected text formatting">
                      <select
                        aria-label="Font family"
                        title="Font family"
                        value={text.selected.fontFamily ?? text.fontFamily}
                        onChange={(event) => {
                          text.setFontFamily(event.target.value)
                          text.update("fontFamily", event.target.value)
                        }}
                      >
                        {textFontFamilies.map((family) => <option key={family}>{family}</option>)}
                      </select>
                      <button
                        type="button"
                        title="Decrease font size"
                        aria-label="Decrease font size"
                        onClick={() => text.update("fontSize", Math.max(8, (text.selected?.fontSize ?? text.fontSize) - 1))}
                      >
                        <Minus size={16} />
                      </button>
                      <span className="selected-text-size" aria-live="polite">{text.selected.fontSize ?? text.fontSize}</span>
                      <button
                        type="button"
                        title="Increase font size"
                        aria-label="Increase font size"
                        onClick={() => text.update("fontSize", Math.min(400, (text.selected?.fontSize ?? text.fontSize) + 1))}
                      >
                        <Plus size={16} />
                      </button>
                      <button
                        type="button"
                        className="selected-text-color"
                        title="Text colour"
                        aria-label="Open text colour sidebar"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => { event.stopPropagation(); onOpenColour() }}
                      >
                        <Palette size={15} />
                        {/* <span>Colour</span> */}
                        {/* <span
                          className="selected-text-color-swatch"
                          style={{ backgroundColor: typeof text.selected.fill === "string" ? text.selected.fill : text.color }}
                          aria-hidden="true"
                        /> */}
                      </button>
                      <span className="selected-text-divider" aria-hidden="true" />
                      <button
                        type="button"
                        className={text.selected.fontWeight === "bold" ? "active" : ""}
                        title="Bold"
                        aria-label="Bold"
                        aria-pressed={text.selected.fontWeight === "bold"}
                        onClick={() => text.update("fontWeight", text.selected?.fontWeight === "bold" ? "normal" : "bold")}
                      >
                        <Bold size={16} />
                      </button>
                      <button
                        type="button"
                        className={text.selected.fontStyle === "italic" ? "active" : ""}
                        title="Italic"
                        aria-label="Italic"
                        aria-pressed={text.selected.fontStyle === "italic"}
                        onClick={() => text.update("fontStyle", text.selected?.fontStyle === "italic" ? "normal" : "italic")}
                      >
                        <Italic size={16} />
                      </button>
                      <button
                        type="button"
                        className={text.selected.underline ? "active" : ""}
                        title="Underline"
                        aria-label="Underline"
                        aria-pressed={Boolean(text.selected.underline)}
                        onClick={() => text.update("underline", !text.selected?.underline)}
                      >
                        <Underline size={16} />
                      </button>
                      <button
                        type="button"
                        className={text.selected.linethrough ? "active" : ""}
                        title="Strikethrough"
                        aria-label="Strikethrough"
                        aria-pressed={Boolean(text.selected.linethrough)}
                        onClick={() => text.update("linethrough", !text.selected?.linethrough)}
                      >
                        <Strikethrough size={16} />
                      </button>
                      <button
                        type="button"
                        className={/[a-z]/i.test(text.selected.text) && text.selected.text === text.selected.text.toUpperCase() ? "active" : ""}
                        title="Toggle uppercase/lowercase"
                        aria-label="Toggle uppercase/lowercase"
                        aria-pressed={/[a-z]/i.test(text.selected.text) && text.selected.text === text.selected.text.toUpperCase()}
                        onClick={() => {
                          const currentText = text.selected?.text ?? ""
                          const isUppercase = /[a-z]/i.test(currentText) && currentText === currentText.toUpperCase()
                          text.update("text", isUppercase ? currentText.toLowerCase() : currentText.toUpperCase())
                        }}
                      >
                        <span className="selected-text-case-icon">aA</span>
                      </button>
                      <span className="selected-text-divider" aria-hidden="true" />
                      <button type="button" className={text.selected.textAlign === "left" ? "active" : ""} title="Align left" aria-label="Align left" aria-pressed={text.selected.textAlign === "left"} onClick={() => text.update("textAlign", "left")}><AlignLeft size={16} /></button>
                      <button type="button" className={text.selected.textAlign === "center" ? "active" : ""} title="Align center" aria-label="Align center" aria-pressed={text.selected.textAlign === "center"} onClick={() => text.update("textAlign", "center")}><AlignCenter size={16} /></button>
                      <button type="button" className={text.selected.textAlign === "right" ? "active" : ""} title="Align right" aria-label="Align right" aria-pressed={text.selected.textAlign === "right"} onClick={() => text.update("textAlign", "right")}><AlignRight size={16} /></button>
                      <span className="selected-text-divider" aria-hidden="true" />
                    </div>
                  )}
                  {String(canvas.selected.get('link') ?? '').trim() && <button type="button" onClick={openSelectedLink} aria-label="Open link" title="Open link"><Link2 size={18} /></button>}
                  {!selectedObjectIsText && (canvas.selected.get('layerLocked') === true ? (
                    <>
                      <button type="button" onClick={openCommentDialog} aria-label="Comment" title="Comment"><MessageSquare size={18} /></button>
                      <button type="button" className="active" onClick={() => shapes.setLayerLocked(canvas.selected!, false)} aria-label="Unlock" title="Unlock"><LockKeyhole size={18} /></button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={openCommentDialog} aria-label="Comment" title="Comment"><MessageSquare size={18} /></button>
                      <button type="button" onClick={() => shapes.setLayerLocked(canvas.selected!, true)} aria-label="Lock" title="Lock"><UnlockKeyhole size={18} /></button>
                      <button type="button" onClick={() => void shapes.duplicate()} aria-label="Duplicate" title="Duplicate"><CopyPlus size={18} /></button>
                      <button type="button" className="floating-delete-button" onClick={shapes.delete} aria-label="Delete" title="Delete"><Trash2 size={18} /></button>
                      <button ref={objectMenuTriggerRef} type="button" className={objectMenuOpen ? 'active' : ''} onClick={() => { setObjectMenuPosition(null); setObjectMenuOpen((open) => !open) }} aria-label="More options" title="More options" aria-expanded={objectMenuOpen}><Ellipsis size={20} /></button>
                    </>
                  ))}
                  {objectMenuOpen && canvas.selected.get('layerLocked') !== true && createPortal(
                    <div
                      ref={objectMenuRef}
                      className={`object-context-menu${objectMenuPosition?.submenuOpensLeft ? ' menu-opens-left' : ''}`}
                      style={{
                        left: objectMenuPosition?.left ?? 0,
                        top: objectMenuPosition?.top ?? 0,
                        maxHeight: objectMenuPosition?.maxHeight ?? 'calc(100dvh - 16px)',
                        visibility: objectMenuPosition ? 'visible' : 'hidden',
                      }}
                      role="menu"
                    >
                      <button role="menuitem" type="button" onClick={() => void copySelectedObject()}><span><Clipboard size={17} /> Copy</span><kbd>Ctrl+C</kbd></button>
                      <button role="menuitem" type="button" onClick={copySelectedStyle}><span><PaintbrushIcon size={17} /> Copy style</span></button>
                      {copiedStyleAvailable && <button role="menuitem" type="button" onClick={pasteSelectedStyle}><span><PaintbrushIcon size={17} /> Paste style</span></button>}
                      <button role="menuitem" type="button" onClick={() => void pasteCopiedObject()} disabled={!copiedObjectAvailable}><span><ClipboardPaste size={17} /> Paste</span><kbd>Ctrl+V</kbd></button>
                      <button role="menuitem" type="button" onClick={() => void shapes.duplicate()}><span><CopyPlus size={17} /> Duplicate</span><kbd>Ctrl+D</kbd></button>
                      <button role="menuitem" type="button" onClick={shapes.delete}><span><Trash2 size={17} /> Delete</span><kbd>Del</kbd></button>
                      <div className="object-context-divider" />
                      <button role="menuitem" type="button" className="object-context-submenu-trigger" aria-haspopup="menu" aria-expanded={objectLayerMenuOpen} aria-controls="object-layer-submenu" onMouseEnter={() => { setObjectAlignMenuOpen(false); setObjectLayerMenuOpen(true) }} onClick={() => { setObjectAlignMenuOpen(false); setObjectLayerMenuOpen((open) => !open) }}><span><Layers3 size={17} /> Layer</span><ChevronRight size={16} /></button>
                      {objectLayerMenuOpen && (
                        <div id="object-layer-submenu" className="object-context-submenu object-layer-submenu" role="menu">
                          <button type="button" onClick={() => shapes.moveLayer(canvas.selected!, 'forward')}>Bring forward</button>
                          <button type="button" onClick={() => shapes.moveLayer(canvas.selected!, 'backward')}>Send backward</button>
                        </div>
                      )}
                      <button role="menuitem" type="button" className="object-context-submenu-trigger" aria-haspopup="menu" aria-expanded={objectAlignMenuOpen} aria-controls="object-align-submenu" onMouseEnter={() => { setObjectLayerMenuOpen(false); setObjectAlignMenuOpen(true) }} onClick={() => { setObjectLayerMenuOpen(false); setObjectAlignMenuOpen((open) => !open) }}><span><AlignCenter size={17} /> Align to page</span><ChevronRight size={16} /></button>
                      {objectAlignMenuOpen && (
                        <div id="object-align-submenu" className="object-context-submenu object-align-submenu" role="menu">
                          <button type="button" onClick={() => alignSelected('left')}><AlignLeft size={16} /> Align left</button>
                          <button type="button" onClick={() => alignSelected('center')}><AlignCenter size={16} /> Align center</button>
                          <button type="button" onClick={() => alignSelected('right')}><AlignRight size={16} /> Align right</button>
                          <button type="button" onClick={() => alignSelected('top')}><span className="align-symbol align-top">T</span> Align top</button>
                          <button type="button" onClick={() => alignSelected('middle')}><span className="align-symbol">M</span> Align middle</button>
                          <button type="button" onClick={() => alignSelected('bottom')}><span className="align-symbol align-bottom">B</span> Align bottom</button>
                        </div>
                      )}
                      <button role="menuitem" type="button" onClick={openCommentDialog}><span><MessageSquare size={17} /> Comment</span></button>
                      <button role="menuitem" type="button" onClick={() => shapes.setLayerLocked(canvas.selected!, !(canvas.selected!.get('layerLocked') === true))}><span>{canvas.selected.get('layerLocked') === true ? <UnlockKeyhole size={17} /> : <LockKeyhole size={17} />} {canvas.selected.get('layerLocked') === true ? 'Unlock' : 'Lock'}</span></button>
                      <button role="menuitem" type="button" onClick={openLinkDialog}><span><Link2 size={17} /> Link</span></button>
                      <button role="menuitem" type="button" onClick={downloadSelectedObject}><span><Download size={17} /> Download selection</span></button>
                    </div>,
                    document.body,
                  )}
                </div>
                {selectedObjectIsText && selectedBounds && (
                  <div
                    className="floating-object-toolbar selected-text-action-toolbar"
                    ref={selectedTextActionToolbarRef}
                    style={{
                      left: selectedBounds.left + selectedBounds.width / 2,
                      top: selectedBounds.top - 8,
                      transform: `translate(-50%, -100%) scale(${1 / toolbarScale})`,
                    }}
                    aria-label="Selected text actions"
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    <button type="button" onClick={openCommentDialog} aria-label="Comment" title="Comment"><MessageSquare size={18} /></button>
                    {canvas.selected.get('layerLocked') === true ? (
                      <button type="button" className="active" onClick={() => shapes.setLayerLocked(canvas.selected!, false)} aria-label="Unlock" title="Unlock"><LockKeyhole size={18} /></button>
                    ) : (
                      <>
                        <button type="button" onClick={() => shapes.setLayerLocked(canvas.selected!, true)} aria-label="Lock" title="Lock"><UnlockKeyhole size={18} /></button>
                        <button type="button" onClick={() => void shapes.duplicate()} aria-label="Duplicate" title="Duplicate"><CopyPlus size={18} /></button>
                        <button type="button" className="floating-delete-button" onClick={shapes.delete} aria-label="Delete" title="Delete"><Trash2 size={18} /></button>
                        <button ref={objectMenuTriggerRef} type="button" className={objectMenuOpen ? 'active' : ''} onClick={() => { setObjectMenuPosition(null); setObjectMenuOpen((open) => !open) }} aria-label="More options" title="More options" aria-expanded={objectMenuOpen}><Ellipsis size={20} /></button>
                      </>
                    )}
                  </div>
                )}
                </>
              )}
            </CanvasSurface>
            {commentDialogOpen && canvas.selected && (
              <div className="object-action-backdrop" onPointerDown={() => setCommentDialogOpen(false)}>
                <div className="object-action-dialog" role="dialog" aria-modal="true" aria-label="Comment" onPointerDown={(event) => event.stopPropagation()}>
                  <div className="object-action-dialog-header"><strong>Comments <span className="object-comment-count">{comments.length}</span></strong><button type="button" onClick={() => setCommentDialogOpen(false)} aria-label="Close comment dialog">×</button></div>
                  <div className="object-comment-list">
                    {comments.length === 0
                      ? <div className="object-comment-empty">No comments yet.</div>
                      : comments.map((comment) => (
                        <article className="object-comment-entry" key={comment.id}>
                          <div className="object-comment-meta"><strong>{comment.author}</strong><time dateTime={comment.updatedAt ?? comment.createdAt}>{new Date(comment.updatedAt ?? comment.createdAt).toLocaleString()}{comment.updatedAt ? ' · edited' : ''}</time></div>
                          <p>{comment.text}</p>
                          <div className="object-comment-controls">
                            <button type="button" onClick={() => editComment(comment)} aria-label="Edit comment" title="Edit comment"><Pencil size={15} /></button>
                            <button type="button" onClick={() => deleteComment(comment.id)} aria-label="Delete comment" title="Delete comment"><Trash2 size={15} /></button>
                          </div>
                        </article>
                      ))}
                  </div>
                  <div className="object-comment-composer">
                    <label htmlFor="object-comment">{editingCommentId ? 'Edit comment' : 'Add a comment'}</label>
                    <textarea id="object-comment" autoFocus value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} placeholder="Write a comment..." />
                    <div className="object-comment-composer-actions">
                      {editingCommentId && <button type="button" className="object-comment-cancel" onClick={() => { setEditingCommentId(null); setCommentDraft('') }}>Cancel</button>}
                      <button type="button" className="object-action-save" disabled={!commentDraft.trim()} onClick={saveSelectedComment}>{editingCommentId ? 'Update comment' : 'Add comment'}</button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {linkDialogOpen && canvas.selected && (
              <div className="object-action-backdrop" onPointerDown={() => setLinkDialogOpen(false)}>
                <div className="object-action-dialog object-link-dialog" role="dialog" aria-modal="true" aria-label="Add link" onPointerDown={(event) => event.stopPropagation()}>
                  <div className="object-action-dialog-header"><strong>Website URL</strong><button type="button" onClick={() => setLinkDialogOpen(false)} aria-label="Close link dialog">×</button></div>
                  <input aria-label="Website URL" autoFocus value={linkDraft} onChange={(event) => setLinkDraft(event.target.value)} placeholder="https://example.com" />
                  <p>Enter a web address to link this element.</p>
                  <div className="object-link-actions">
                    {String(canvas.selected.get('link') ?? '').trim() && <button type="button" className="object-link-secondary" onClick={removeSelectedLink}>Remove link</button>}
                    {linkDraft.trim() && linkDraft.trim() !== 'https://' && <button type="button" className="object-link-secondary" onClick={() => visitLink(linkDraft.trim())}><ExternalLink size={14} /> Open</button>}
                    <button type="button" className="object-action-save" onClick={saveSelectedLink} disabled={!linkDraft.trim()}>Save link</button>
                  </div>
                </div>
              </div>
            )}
            {((!canvas.hasDocument && activePageId === null && !pagesSwitching) || uploadingInitialImage) &&
            editorMode.active === "image" && (
              <UploadLanding
                restoring={collaboration.loading}
                onUploadStart={() => setUploadingInitialImage(true)}
                onUploadFinish={() => setUploadingInitialImage(false)}
                libraryItems={safeWorkspaceItems}
                libraryLoading={collaboration.libraryLoading}
                libraryError={collaboration.libraryError}
                onRefreshLibrary={collaboration.refreshLibrary}
                onCreateBlankCanvas={createWorkspaceCanvas}
                onDeleteDocument={collaboration.deleteDocument}
                onOpenDocument={(documentId, workspaceId) => {
                  void openWorkspaceDocument(documentId, workspaceId).catch((error) => {
                    tools.setNotice(error instanceof Error ? error.message : 'Workspace could not be opened.')
                  })
                }}
                openingDocumentId={collaboration.openingDocumentId}
                onUpload={(file, onProgress) =>
                  tools.uploadFile(file, onProgress)
                }
              />
            )}
          {collaboration.workspaceOpen && canvas.hasDocument && (
            <div
              className="modal-backdrop workspace-dialog-backdrop"
              role="presentation"
              onClick={collaboration.closeWorkspace}
            >
              <div
                className="workspace-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="Browse saved images"
                onClick={(event) => event.stopPropagation()}
              >
                <UploadLanding
                  restoring={collaboration.loading}
                  onUpload={async () => null}
                  onUploadStart={() => undefined}
                  onUploadFinish={() => undefined}
                  libraryItems={safeWorkspaceItems}
                  libraryLoading={collaboration.libraryLoading}
                  libraryError={collaboration.libraryError}
                  onRefreshLibrary={collaboration.refreshLibrary}
                  onCreateBlankCanvas={createWorkspaceCanvas}
                  onDeleteDocument={collaboration.deleteDocument}
                  onOpenDocument={(documentId, workspaceId) => {
                    void openWorkspaceDocument(documentId, workspaceId)
                      .then(collaboration.closeWorkspace)
                      .catch((error) => {
                        tools.setNotice(error instanceof Error ? error.message : 'Workspace could not be opened.')
                      })
                  }}
                  openingDocumentId={collaboration.openingDocumentId}
                  initialView="workspace"
                  workspaceOnly
                  onClose={collaboration.closeWorkspace}
                />
              </div>
            </div>
          )}
          {collaboration.loading && canvas.hasDocument && (
            <div
              className="collaboration-loading"
              role="status"
              aria-live="polite"
            >
              <span className="upload-spinner" /> Loading shared document…
            </div>
          )}

            {/* {!canvas.hasDocument && (
            <div className="empty-prompt">
              <div className="empty-art">
                <div className="empty-sun" />
                <div className="empty-mountain one" />
                <div className="empty-mountain two" />
                <span className="empty-sparkle">✳</span>
              </div>
              <h1>Your next idea starts here</h1>
              <p>Drop an image to begin, or choose one from your computer.</p>
              <button className="primary-button" onClick={tools.openFilePicker}>
                <Upload size={16} /> Upload an image
              </button>
              <span className="empty-format">PNG · JPG · WEBP</span>
            </div>
            )} */}
          </div>

          {editorMode.active === "video" && tools.active !== "music" && (
            <div className="video-workspace-preview">
            {videoClip.url ? (
              <video
                src={videoClip.url}
                controls
                onLoadedMetadata={(event) =>
                  videoClip.setDuration(event.currentTarget.duration)
                }
                aria-label="Uploaded video preview"
              />
            ) : (
              <div className="video-empty-state">
                <Upload size={25} />
                <strong>Start with a video</strong>
                <button
                  className="primary-button"
                  onClick={() => tools.setActive("video-upload")}
                >
                  Upload video
                </button>
              </div>
            )}
            </div>
          )}

          {editorMode.active === "video" && videoClip.isTrimming && (
            <div className="video-trim-loading" role="status" aria-live="polite">
            <span className="video-trim-spinner" aria-hidden="true" />
            <strong>Preparing your trimmed video</strong>
            <span>
              Playing audio while the clip is processed. Your download will
              start when it finishes.
            </span>
            </div>
          )}

          {draggingFile && (editorMode.active === 'video' || !canvas.hasImage) && (
            <div className="drop-cover">
              <div>
                <Upload size={24} />
                <strong>
                Drop {editorMode.active === "video" ? "video" : "image"} to open
              </strong>
              </div>
            </div>
          )}

        </div>
      </div>
        {canvas.hasDocument && editorMode.active === 'image' && (
        <div className="workspace-pages">
          <div className="page-thumbnails" ref={thumbnailStripRef} aria-label="Pages">
            {orderedPageIds.map((pageId, index) => {
              const isFirstPage = pageId === null
              const page = isFirstPage ? undefined : addedPages.find((item) => item.id === pageId)
              if (!isFirstPage && !page) return null
              const pageNumber = index + 1
              const preview = isFirstPage
                ? pageOnePreview || (activePageId === null ? canvas.imageThumbnail : '')
                : page?.preview || page?.imageUrl
              const isDropTarget = dropTargetPageId === (isFirstPage ? 'first' : pageId)
              return (
                <div
                  key={isFirstPage ? 'page-one' : pageId}
                  className={`page-thumbnail${activePageId === pageId ? ' selected' : ''}${isDropTarget ? ' drop-target' : ''}`}
                  data-page-id={pageId ?? 'first'}
                  ref={(element) => {
                    if (element) thumbnailElementsRef.current.set(pageId, element)
                    else thumbnailElementsRef.current.delete(pageId)
                  }}
                  onDragOver={(event) => handlePageDragOver(event, pageId)}
                  onDragLeave={(event) => {
                    event.stopPropagation()
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setDropTargetPageId(null)
                    }
                  }}
                  onDrop={(event) => {
                    handlePageThumbnailDrop(event, pageId)
                  }}
                  onDragEnd={() => setDropTargetPageId(null)}
                >
                  <button
                    type="button"
                    className="page-thumbnail-select"
                    draggable={pageHasImage(pageId)}
                    aria-label={`Select Page ${pageNumber}`}
                    aria-current={activePageId === pageId ? 'page' : undefined}
                    onClick={() => void activatePage(pageId)}
                    onDragStart={(event) => handlePageImageDragStart(event, pageId)}
                  >
                    <span className="page-thumbnail-preview">
                      {preview
                        ? <img src={preview} alt={`Page ${pageNumber} preview`} draggable={false} />
                        : <span className="page-thumbnail-empty">Empty page</span>}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="page-thumbnail-reorder-handle"
                    draggable
                    aria-label={`Drag Page ${pageNumber} to reorder`}
                    title="Drag to reorder"
                    onDragStart={(event) => handlePageReorderDragStart(event, pageId)}
                  >
                    <GripVertical size={14} aria-hidden="true" />
                  </button>
                  <div className="page-thumbnail-actions">
                    <span className="page-thumbnail-label">{pageNumber}</span>
                    <div className="page-thumbnail-actions-right">
                      <button
                        type="button"
                        className="page-thumbnail-action"
                        aria-label={`${page?.imageUrl ? 'Replace' : 'Upload or replace'} image on Page ${pageNumber}`}
                        title={page?.imageUrl ? 'Replace image' : 'Upload or replace image'}
                        onClick={() => isFirstPage
                          ? void activatePage(null).then(() => firstPageUploadInputRef.current?.click())
                          : pageUploadInputsRef.current.get(pageId as number)?.click()}
                      >
                        {page?.imageUrl || (isFirstPage && pageOnePreview)
                          ? <RotateCcw size={14} />
                          : <Upload size={14} />}
                      </button>
                      <button
                        type="button"
                        className="page-thumbnail-action"
                        aria-label={`Duplicate Page ${pageNumber}`}
                        title="Duplicate page"
                        onClick={() => duplicatePage(pageId)}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        className="page-thumbnail-action delete-thumbnail-action"
                        aria-label={deletingPageId === (isFirstPage ? 'first' : pageId) ? `Deleting Page ${pageNumber}` : `Delete Page ${pageNumber}`}
                        title={deletingPageId === (isFirstPage ? 'first' : pageId) ? 'Deleting page…' : 'Delete page'}
                        onClick={() => isFirstPage ? void handleDeleteFirstPage() : deletePage(pageId as number)}
                        disabled={deletingPageId !== null}
                        aria-busy={deletingPageId === (isFirstPage ? 'first' : pageId)}
                      >
                        {deletingPageId === (isFirstPage ? 'first' : pageId)
                          ? <LoaderCircle className="upload-spinner" size={14} />
                          : <Trash2 size={14} />}
                      </button>
                    </div>
                  </div>
                  {!isFirstPage && <input
                    ref={(element) => {
                      if (element) pageUploadInputsRef.current.set(pageId as number, element)
                      else pageUploadInputsRef.current.delete(pageId as number)
                    }}
                    className="page-upload-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      uploadPageImage(pageId as number, event.currentTarget.files?.[0])
                      event.currentTarget.value = ''
                    }}
                  />}
                </div>
              )
            })}
 
            {/* <button type="button" className="page-thumbnail-add" onClick={addPage} disabled={pagesSwitching} aria-label="Add page" title="Add page">
              <CopyPlus size={30} strokeWidth={1} aria-hidden="true" /> */}
                <div className="page-thumbnail-add-group">
              <button type="button" className="page-thumbnail-add" onClick={addPage} disabled={pagesSwitching} aria-label="Add page at current size" title="Add page at current size">
                <CopyPlus size={26} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                ref={pageSizeTriggerRef}
                type="button"
                className="page-thumbnail-size-toggle"
                onClick={openPageSizeMenu}
                disabled={pagesSwitching}
                aria-label="Choose an Instagram page size"
                title="Add an Instagram-sized page"
                aria-haspopup="dialog"
                aria-expanded={pageSizeMenu !== null}
              >
                <ChevronDown size={16} aria-hidden="true" />
              </button>
            </div>
            {pageSizeMenu && createPortal(
              <div
                ref={pageSizeMenuRef}
                className="page-size-menu"
                role="dialog"
                aria-label={selectedPageSizePlatform ? `${selectedPageSizePlatform.name} page sizes` : 'Social media page sizes'}
                style={{ left: pageSizeMenu.left, top: pageSizeMenu.top, maxHeight: pageSizeMenu.maxHeight }}
              >
                <div className="page-size-menu-heading">
                  <span className="page-size-menu-heading-main">
                    {selectedPageSizePlatform && (
                      <button
                        type="button"
                        className="page-size-menu-back"
                        onClick={() => {
                          setPageSizePlatformId(null)
                          setPageSizeSearch('')
                        }}
                        aria-label="Back to social platforms"
                      >
                        <ChevronLeft size={18} aria-hidden="true" />
                      </button>
                    )}
                    <span className="page-size-menu-title">
                      {selectedPageSizePlatform
                        ? (() => {
                            const Icon = pageSizePlatformIcons[selectedPageSizePlatform.icon]
                            return <Icon size={17} aria-hidden="true" />
                          })()
                        : <UsersRound size={17} aria-hidden="true" />}
                      {selectedPageSizePlatform?.name ?? 'Social Media'}
                    </span>
                  </span>
                  <button type="button" onClick={() => setPageSizeMenu(null)} aria-label="Close page size menu">×</button>
                </div>
                <label className="page-size-menu-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    autoFocus
                    value={pageSizeSearch}
                    onChange={(event) => setPageSizeSearch(event.target.value)}
                    placeholder="Search"
                    aria-label={selectedPageSizePlatform ? `Search ${selectedPageSizePlatform.name} page sizes` : 'Search social platforms'}
                  />
                </label>
                {selectedPageSizePlatform ? (
                  <div className="page-size-menu-options">
                    {matchingPageSizePresets.map((preset) => {
                      const previewScale = Math.min(54 / preset.width, 54 / preset.height)
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className="page-size-preset-card"
                          onClick={() => createPresetPage(preset)}
                          disabled={pagesSwitching}
                          title={`Create ${preset.name} at ${preset.width} × ${preset.height} px`}
                        >
                          <span className="page-size-preset-preview-wrap">
                            <span
                              className="page-size-preset-preview"
                              style={{ width: preset.width * previewScale, height: preset.height * previewScale }}
                            >
                              {(() => {
                                const Icon = pageSizePlatformIcons[selectedPageSizePlatform.icon]
                                return <Icon size={14} aria-hidden="true" />
                              })()}
                            </span>
                          </span>
                          <strong>{preset.name}</strong>
                          <small>{preset.width} × {preset.height} px</small>
                        </button>
                      )
                    })}
                    {!matchingPageSizePresets.length && <p className="page-size-menu-empty">No matching sizes.</p>}
                  </div>
                ) : (
                  <div className="page-size-platform-options">
                    {SOCIAL_PLATFORMS.filter((platform) =>
                      `${platform.name} ${platform.description}`.toLowerCase().includes(pageSizeSearch.trim().toLowerCase()),
                    ).map((platform) => {
                      const Icon = pageSizePlatformIcons[platform.icon]
                      const platformPresetCount = SOCIAL_CANVAS_PRESETS.filter((preset) => preset.platformId === platform.id).length
                      return (
                        <button
                          key={platform.id}
                          type="button"
                          className="page-size-platform-card"
                          onClick={() => {
                            setPageSizePlatformId(platform.id)
                            setPageSizeSearch('')
                          }}
                        >
                          <span className={`page-size-platform-icon page-size-platform-icon-${platform.id}`}><Icon size={21} aria-hidden="true" /></span>
                          <strong>{platform.name}</strong>
                          <small>{platformPresetCount} sizes</small>
                        </button>
                      )
                    })}
                    {!SOCIAL_PLATFORMS.some((platform) =>
                      `${platform.name} ${platform.description}`.toLowerCase().includes(pageSizeSearch.trim().toLowerCase()),
                    ) && <p className="page-size-menu-empty">No matching platforms.</p>}
                  </div>
                )}
              </div>,
              document.body,
            )}
          </div>
        </div>
      )}
        { canvas.hasDocument && (
        <div className="workspace-footer">
            <span>
              <span className="status-dot" />{" "}
              {editorMode.active === "video"
                ? videoClip.file
                  ? "Video loaded"
                  : "No video selected"
                : canvas.selected
                  ? `${objectName(canvas.selected, 0)} selected`
                  : canvas.hasDocument
                    ? "Ready to edit"
                    : "No image selected"}
            </span>

          <div className="footer-zoom">

          <span className="workspace-page-status" aria-label={`Page ${Math.max(1, orderedPageIds.indexOf(activePageId) + 1)} of ${orderedPageIds.length}`}>
            Page {Math.max(1, orderedPageIds.indexOf(activePageId) + 1)} / {orderedPageIds.length}
          </span>
            <button
              className={`zoom-button image-resize-lock${canvas.imageResizeLocked ? " active" : ""}`}
              onClick={canvas.toggleImageResizeLock}
              aria-label={
                canvas.imageResizeLocked
                  ? "Unlock image movement and resizing"
                  : "Lock image movement and resizing"
              }
              title={
                canvas.imageResizeLocked
                  ? "Unlock image movement and resizing"
                  : "Lock image movement and resizing"
              }
              disabled={!canvas.hasImage}
            >
              {canvas.imageResizeLocked ? (
                <LockKeyhole size={15} />
              ) : (
                <UnlockKeyhole size={15} />
              )}
            </button>

            <button
              className="zoom-button"
              onClick={() => canvas.setZoom(Math.max(0.1, canvas.zoom - 0.1))}
              aria-label="Zoom out"
              disabled={canvas.zoom <= 0.1}
            >
              −
            </button>

            <input
              className="zoom-slider"
              type="range"
              min="0.1"
              max="3"
              step="0.05"
              value={canvas.zoom}
              onChange={(event) => canvas.setZoom(Number(event.target.value))}
              aria-label="Canvas zoom"
            />

            <button
              className="zoom-button"
              onClick={() => canvas.setZoom(Math.min(3, canvas.zoom + 0.1))}
              aria-label="Zoom in"
              disabled={canvas.zoom >= 3}
            >
              +
            </button>

            <button
              className="zoom-percentage"
              onClick={() => canvas.setZoom(1)}
              title="Reset zoom to 100%"
            >
              {Math.round(canvas.zoom * 100)}%
            </button>
          </div>

        <span className="workspace-document-status">
          Local document · {canvas.dimensions.width} ×{" "}
          {canvas.dimensions.height}
        </span>
        <button
          className="zoom-button fullscreen-toggle"
          type="button"
          onClick={() => setShowFullScreen((current) => !current)}
          aria-label={
            showFullScreen
              ? "Exit canvas focus mode"
              : "Enter canvas focus mode"
          }
          aria-pressed={showFullScreen}
          title={
            showFullScreen ? "Exit canvas focus mode (Esc)" : "Expand canvas"
          }
        >
          {showFullScreen ? <Minimize2 size={16} /> : <Fullscreen size={16} />}
        </button>
      </div>
    )}

      {fabricCanvas && (
        <ImageMusicVideoExport
          fabricCanvas={fabricCanvas}
          hasImage={canvas.hasImage}
          imagePreviewUrl={imagePreviewUrl}
          imageDimensions={canvas.dimensions}
          isActive={tools.active === "music"}
          onBack={() => tools.setActive("adjust")}
        />
      )}
    </section>
  );
}
