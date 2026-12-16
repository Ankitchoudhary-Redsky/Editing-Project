import { useState } from 'react'
import { X } from 'lucide-react'
import { FabricImage } from 'fabric'
import { useEditor } from '../../EditorContext'
import { defaultAdvancedImageAdjustments, type AdvancedImageAdjustments } from '../../operations/imageAdjustments'
import { AdjustmentsPanel } from './AdjustmentsPanel'
import { AnimatePanel } from './AnimatePanel'
import { FiltersPanel } from './FiltersPanel'
import { ShadowPanel } from './ShadowPanel'
import { SeeMoreButton } from './SeeMoreButton'
import { ColourSidebar } from './ColourSidebar'

type EditImageSidebarProps = {
  onClose: () => void
  mode?: 'edit' | 'colour'
}

const adjustmentControls: { key: keyof AdvancedImageAdjustments; label: string; min: number; max: number }[] = [
  { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'blur', label: 'Blur', min: 0, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
]

type EffectPreset = {
  label: string
  preview: string
  values: Partial<AdvancedImageAdjustments>
  adjustments?: { brightness: number; contrast: number; saturation: number }
}

const effects: EffectPreset[] = [
  { label: 'Warm glow', preview: 'sepia(.4) saturate(1.25)', values: { temperature: 38, highlights: 22 } },
  { label: 'Cool fade', preview: 'hue-rotate(18deg) saturate(.8)', values: { temperature: -35, tint: -14, highlights: 20 } },
  { label: 'Soft focus', preview: 'blur(1px) brightness(1.08)', values: { blur: 20, highlights: 14 } },
  { label: 'Matte', preview: 'contrast(.82) saturate(.82)', values: { shadows: 8, highlights: 6 }, adjustments: { brightness: 2, contrast: -18, saturation: -18 } },
]

const moreEffects: typeof effects = [
  { label: 'Rose light', preview: 'sepia(.2) hue-rotate(300deg) saturate(1.2)', values: { tint: 34, temperature: 18, highlights: 12 } },
  { label: 'Deep contrast', preview: 'contrast(1.35) saturate(1.1)', values: { highlights: 10, shadows: 8 }, adjustments: { brightness: 0, contrast: 28, saturation: 12 } },
  { label: 'Dreamy', preview: 'brightness(1.12) saturate(.75) blur(.4px)', values: { blur: 9, highlights: 26, shadows: 14 } },
  { label: 'Night cool', preview: 'hue-rotate(22deg) contrast(1.15)', values: { temperature: -12, tint: -8, shadows: 4 }, adjustments: { brightness: -4, contrast: 12, saturation: -10 } },
]

function readAdvancedValues(image: FabricImage | null): AdvancedImageAdjustments {
  const saved = image?.get('pixelStudioEditSettings')
  const advanced = saved && typeof saved === 'object' && 'advanced' in saved
    ? (saved as { advanced: Partial<AdvancedImageAdjustments> }).advanced
    : {}
  return { ...defaultAdvancedImageAdjustments, ...advanced }
}

export function EditImageSidebar({ onClose, mode = 'edit' }: EditImageSidebarProps) {
  const { canvas, adjustments } = useEditor()
  const selectedImage = canvas.selected instanceof FabricImage ? canvas.selected : null
  const element = selectedImage?.getElement()
  const thumbnail = element && 'src' in element ? element.src || canvas.imageThumbnail : canvas.imageThumbnail
  const [advancedValues, setAdvancedValues] = useState<AdvancedImageAdjustments>(() => readAdvancedValues(selectedImage))
  const [showAllEffects, setShowAllEffects] = useState(false)
  const allEffects = [...effects, ...moreEffects]
  const visibleEffects = showAllEffects ? allEffects : allEffects.slice(0, 4)

  const updateAdvanced = (key: keyof AdvancedImageAdjustments, value: number) => {
    setAdvancedValues((current) => ({ ...current, [key]: value }))
    adjustments.applyAdvanced(key, value)
  }

  const finishAdjustmentPreview = () => {
    adjustments.finishPreview(adjustments.brightness, adjustments.contrast, adjustments.saturation)
  }

    const applyEffect = (preset: EffectPreset) => {
    adjustments.beginPreview()
    for (const key of Object.keys(defaultAdvancedImageAdjustments) as (keyof AdvancedImageAdjustments)[]) {
      updateAdvanced(key, preset.values[key] ?? 0)
    }
    const presetAdjustments = preset.adjustments ?? { brightness: 0, contrast: 0, saturation: 0 }
    adjustments.finishPreview(
      presetAdjustments.brightness,
      presetAdjustments.contrast,
      presetAdjustments.saturation,
    )
  }

  const renderEffects = (presets: EffectPreset[], section: string) => (
    <div className="edit-image-effect-grid" role="group" aria-label={section}>
      {presets.map((preset) => (
        <button className="edit-image-effect" key={preset.label} type="button" disabled={!selectedImage} onClick={() => applyEffect(preset)}>
          <span className="edit-image-effect-preview">
            {thumbnail && <img src={thumbnail} alt="" style={{ filter: preset.preview }} />}
          </span>
          <span>{preset.label}</span>
        </button>
      ))}
    </div>
  )

  if (!selectedImage) return null

  if (mode === 'colour') return <ColourSidebar onClose={onClose} />

  return (
    <aside className="tool-panel edit-image-sidebar" aria-label="Edit image">
      <header className="panel-heading edit-image-heading">
        <h3 className="edit-image-title">Edit image</h3>
        <button type="button" className="icon-button panel-close" onClick={onClose} title="Close Edit Image" aria-label="Close Edit Image">
          <X size={18} />
        </button>
      </header>
      <div className="edit-image-scroll">
        <section className="edit-image-section">
          <div className="edit-image-section-heading"><h4>Filters</h4></div>
          <FiltersPanel />
        </section>
        <section className="edit-image-section">
          <div className="edit-image-section-heading"><h4>Adjustments</h4></div>
          <AdjustmentsPanel />
          <div className="edit-image-adjustments">
            {adjustmentControls.map(({ key, label, min, max }) => (
              <label className="range-field" key={key}>
                <span>{label} <b>{advancedValues[key] > 0 ? '+' : ''}{advancedValues[key]}</b></span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={advancedValues[key]}
                  onPointerDown={adjustments.beginPreview}
                  onPointerUp={finishAdjustmentPreview}
                  onPointerCancel={finishAdjustmentPreview}
                  onKeyDown={adjustments.beginPreview}
                  onKeyUp={finishAdjustmentPreview}
                  onBlur={finishAdjustmentPreview}
                  onChange={(event) => updateAdvanced(key, Number(event.target.value))}
                />
              </label>
            ))}
          </div>
        </section>
        <section className="edit-image-section">
          <div className="edit-image-section-heading"><h4>Shadows</h4></div>
          <ShadowPanel />
        </section>
        <section className="edit-image-section">
          <div className="edit-image-section-heading"><h4>Effects</h4></div>
          {allEffects.length > 4 && (
            <SeeMoreButton
              expanded={showAllEffects}
              onClick={() => setShowAllEffects((expanded) => !expanded)}
            />
          )}
          {renderEffects(visibleEffects, 'Image effects')}
          <button type="button" className="secondary-button full-button edit-image-reset" onClick={adjustments.reset}>Reset adjustments</button>
        </section>
        <section className="edit-image-section">
          <div className="edit-image-section-heading"><h4>Animations</h4></div>
          <AnimatePanel />
        </section>
      </div>
    </aside>
  )
}