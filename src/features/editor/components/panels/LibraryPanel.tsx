import { useEffect, useRef, useState } from 'react'
import { FabricImage } from 'fabric'
import { ImagePlus, LayoutTemplate, LoaderCircle, Search, Trash, Upload } from 'lucide-react'

import { useEditor } from '../../../editor/EditorContext'
import { SOCIAL_CANVAS_PRESETS, SOCIAL_PLATFORMS, SOCIAL_PRESET_CATEGORIES } from '../../../editor/model/socialCanvasPresets'
import type { SocialPlatformId, SocialPresetCategory } from '../../../editor/model/socialCanvasPresets'
import { TEMPLATE_CATEGORIES } from '../../../templates/data/templateCategories'
import { TEMPLATE_STYLE_OPTIONS } from '../../../templates/data/templateStyles'
import type { EditorTemplate } from '../../../templates/model/template.types'
import { useTemplateFeature } from '../../../templates/components/TemplateFeatureContext'
import { loadLocalImage } from '../../operations/loadLocalImage'

type MediaAsset = {
  id: string
  name: string
  source: string
  thumbnail: string
  width: number
  height: number
}

const MEDIA_LIBRARY_KEY = 'pixel-studio-media-library'
const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

function isSupportedImage(file: File) {
  return SUPPORTED_IMAGE_TYPES.includes(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name)
}

function createAssetId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function LibraryPanel() {
  const { fabricCanvas, tools, pages } = useEditor()
  const {
    openGallery,
    templates,
    loading: templatesLoading,
    error: templatesError,
    applyTemplate,
  } = useTemplateFeature()
  const mediaInputRef = useRef<HTMLInputElement>(null)
  const [assets, setAssets] = useState<MediaAsset[]>(() => {
    if (typeof localStorage === 'undefined') return []
    try {
      const stored = localStorage.getItem(MEDIA_LIBRARY_KEY)
      return stored ? JSON.parse(stored) as MediaAsset[] : []
    } catch {
      return []
    }
  })
  const [loading, setLoading] = useState(false)
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null)
  const [presetPlatform, setPresetPlatform] = useState<SocialPlatformId | 'all'>('all')
  const [presetCategory, setPresetCategory] = useState<SocialPresetCategory | 'all'>('all')
  const [templateQuery, setTemplateQuery] = useState('')
  const [templateCategory, setTemplateCategory] = useState('')
  const [templateStyle, setTemplateStyle] = useState('')

  useEffect(() => {
    localStorage.setItem(MEDIA_LIBRARY_KEY, JSON.stringify(assets))
  }, [assets])

  const uploadToLibrary = async (files: FileList | null) => {
    if (!files?.length) return
    setLoading(true)
    const nextAssets: MediaAsset[] = []
    const rejected: string[] = []

    try {
      for (const file of Array.from(files)) {
        if (!isSupportedImage(file) || file.size > 30 * 1024 * 1024) {
          rejected.push(file.name)
          continue
        }
        const loaded = await loadLocalImage(file)
        if (assets.some((asset) => asset.source === loaded.source) || nextAssets.some((asset) => asset.source === loaded.source)) continue
        nextAssets.push({
          id: createAssetId(),
          name: file.name,
          source: loaded.source,
          thumbnail: loaded.thumbnail,
          width: loaded.dimensions.width,
          height: loaded.dimensions.height,
        })
      }
      if (nextAssets.length) setAssets((current) => [...nextAssets, ...current])
      if (rejected.length) tools.setNotice(`Unsupported or oversized image: ${rejected[0]}`)
    } catch (error) {
      tools.setNotice(error instanceof Error ? error.message : 'Some images could not be added.')
    } finally {
      setLoading(false)
    }
  }

  const addAssetToCanvas = async (asset: MediaAsset) => {
    if (!fabricCanvas) {
      tools.setNotice('Canvas is not ready. Please try again.')
      return
    }
    setActiveAssetId(asset.id)
    try {
      const image = await FabricImage.fromURL(asset.source)
      const maxWidth = fabricCanvas.getWidth() * 0.52
      const maxHeight = fabricCanvas.getHeight() * 0.52
      const scale = Math.min(1, maxWidth / (image.width || 1), maxHeight / (image.height || 1))
      image.set({
        left: fabricCanvas.getWidth() / 2,
        top: fabricCanvas.getHeight() / 2,
        originX: 'center',
        originY: 'center',
        scaleX: scale,
        scaleY: scale,
        name: asset.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Uploaded image',
        mediaAssetId: asset.id,
        isLibraryImage: true,
        selectable: true,
        evented: true,
        lockMovementX: false,
        lockMovementY: false,
        lockScalingX: false,
        lockScalingY: false,
        lockRotation: false,
      })
      fabricCanvas.add(image)
      fabricCanvas.setActiveObject(image)
      fabricCanvas.requestRenderAll()
      tools.setNotice(`${asset.name} added to canvas.`)
    } catch (error) {
      console.error('Could not add library image:', error)
      tools.setNotice('This media asset could not be added to the canvas.')
    }
  }

  const applySidebarTemplate = async (template: EditorTemplate) => {
    try {
      const applied = await applyTemplate(template)
      if (!applied) tools.setNotice('This template could not be applied to the current design.')
    } catch (error) {
      tools.setNotice(error instanceof Error ? error.message : 'This template could not be applied.')
    }
  }

  if (tools.active === 'templates') {
    const filteredPresets = SOCIAL_CANVAS_PRESETS.filter((preset) => {
      const platformMatches = presetPlatform === 'all' || preset.platformId === presetPlatform
      const categoryMatches = presetCategory === 'all' || preset.category === presetCategory
      return platformMatches && categoryMatches
    })
    const searchTerm = templateQuery.trim().toLocaleLowerCase()
    const filteredTemplates = templates.filter((template) => {
      const categoryMatches = !templateCategory || template.category === templateCategory
      const styleMatches = !templateStyle || template.designStyles.includes(templateStyle)
      const searchable = [
        template.name,
        template.description,
        template.category,
        template.subcategory,
        ...template.tags,
      ].filter(Boolean).join(' ').toLocaleLowerCase()
      return categoryMatches && styleMatches && (!searchTerm || searchable.includes(searchTerm))
    })

    return (
      <div className="panel-content template-browser-panel">
        <label className="sidebar-template-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={templateQuery}
            onChange={(event) => setTemplateQuery(event.target.value)}
            placeholder="Search templates"
            aria-label="Search templates"
          />
        </label>
        <div className="sidebar-template-filters">
          <select aria-label="Filter templates by category" value={templateCategory} onChange={(event) => setTemplateCategory(event.target.value)}>
            <option value="">All categories</option>
            {TEMPLATE_CATEGORIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
          <select aria-label="Filter templates by style" value={templateStyle} onChange={(event) => setTemplateStyle(event.target.value)}>
            <option value="">All styles</option>
            {TEMPLATE_STYLE_OPTIONS.map(({ id, name }) => <option key={id} value={name}>{name}</option>)}
          </select>
        </div>
        <div className="sidebar-template-results-heading">
          <strong>Templates</strong>
          <span>{filteredTemplates.length}</span>
        </div>
        {templatesLoading && <p className="sidebar-template-message" role="status">Loading saved templates…</p>}
        {templatesError && <p className="sidebar-template-message" role="status">Some saved templates could not be loaded.</p>}
        {filteredTemplates.length ? (
          <div className="sidebar-template-grid" aria-label="Available templates">
            {filteredTemplates.map((template) => (
              <article className="sidebar-template-card" key={template.id}>
                <button
                  type="button"
                  className="sidebar-template-preview"
                  onClick={() => void applySidebarTemplate(template)}
                  disabled={pages.switching}
                  title={`Use ${template.name}`}
                >
                  <img src={template.thumbnail} alt={template.name} loading="lazy" />
                </button>
                <div className="sidebar-template-card-copy">
                  <strong title={template.name}>{template.name}</strong>
                  <small>{template.subcategory ?? template.category.replaceAll('-', ' ')}</small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="sidebar-template-message">No templates match these filters.</p>
        )}
        <button type="button" className="secondary-button full-button" onClick={openGallery}>
          <LayoutTemplate size={16} /> Open full template gallery
        </button>
        <details className="sidebar-blank-presets">
          <summary>Blank canvas sizes <span>{filteredPresets.length}</span></summary>
          <div className="social-preset-filters">
            <select aria-label="Filter blank sizes by platform" value={presetPlatform} onChange={(event) => setPresetPlatform(event.target.value as SocialPlatformId | 'all')}>
              <option value="all">All platforms</option>
              {SOCIAL_PLATFORMS.map((platform) => <option key={platform.id} value={platform.id}>{platform.name}</option>)}
            </select>
            <select aria-label="Filter blank sizes by category" value={presetCategory} onChange={(event) => setPresetCategory(event.target.value as SocialPresetCategory | 'all')}>
              <option value="all">All formats</option>
              {SOCIAL_PRESET_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </select>
          </div>
          <div className="social-preset-list" aria-label="Social media blank page sizes">
            {filteredPresets.map((preset) => {
              const platformName = SOCIAL_PLATFORMS.find((platform) => platform.id === preset.platformId)?.name ?? preset.platformId
              return (
                <button
                  type="button"
                  className="social-preset-option"
                  key={preset.id}
                  onClick={() => {
                    void pages.createBlankPage(preset.width, preset.height, `${platformName} ${preset.name}`).then((created) => {
                      if (!created) tools.setNotice('The blank page could not be created.')
                    })
                  }}
                  title={`Create ${platformName} ${preset.name} page at ${preset.width} × ${preset.height} px`}
                >
                  <span className="social-preset-option-copy"><strong>{preset.name}</strong><small>{platformName} · {preset.category}</small></span>
                  <span className="social-preset-dimensions">{preset.width} × {preset.height}</span>
                </button>
              )
            })}
            {!filteredPresets.length && <p className="social-preset-empty">No matching sizes.</p>}
          </div>
        </details>
      </div>
    )
  }

  return (
    <div className="panel-content">
      <input
        ref={mediaInputRef}
        className="media-library-input"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={(event) => {
          void uploadToLibrary(event.target.files)
          event.currentTarget.value = ''
        }}
      />
      <button className="primary-button media-upload-button" type="button" onClick={() => mediaInputRef.current?.click()} disabled={loading}>
        {loading ? <LoaderCircle className="media-loading-icon" size={16} /> : <Upload size={16} />}
        {loading ? 'Processing images...' : 'Upload files'}
      </button>
      <p className="panel-note">Add images to your library, then click any thumbnail to place a new copy on the canvas.</p>
      <div className="media-library-heading">
        <strong>Images</strong>
        <span>{assets.length} saved</span>
      </div>
      {assets.length ? (
        <div className="media-library-grid">
          {assets.map((asset) => (
            <div className={`media-asset ${activeAssetId === asset.id ? 'active' : ''}`} key={asset.id}>
              <button type="button" className="media-asset-select" onClick={() => void addAssetToCanvas(asset)} title={`Add ${asset.name} to canvas`}>
                <img src={asset.thumbnail} alt={asset.name} />
              </button>
              <button
                type="button"
                className="media-asset-delete"
                onClick={() => {
                  setAssets((current) => current.filter((item) => item.id !== asset.id))
                  setActiveAssetId((current) => current === asset.id ? null : current)
                }}
                title="Remove from library"
                aria-label={`Remove ${asset.name}`}
              >
                <Trash size={12} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="media-library-empty">
          <ImagePlus size={18} />
          <span>Uploaded images will appear here</span>
        </div>
      )}
    </div>
  )
}
