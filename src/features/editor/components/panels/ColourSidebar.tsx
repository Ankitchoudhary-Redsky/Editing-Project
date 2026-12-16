import { useEffect, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { FabricImage, IText, Textbox } from 'fabric'
import { useEditor } from '../../EditorContext'

const DEFAULT_COLOURS = [
  '#111111', '#555555', '#777777', '#aaaaaa', '#d9d9d9', '#ffffff',
  '#ef4444', '#f87171', '#ec4899', '#d946ef', '#8b5cf6', '#6366f1',
  '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6', '#22c55e', '#84cc16',
  '#eab308', '#f59e0b', '#f97316', '#c2410c', '#7c2d12', '#92400e',
]

const EXTENDED_SOLID_COLOURS = [
  '#111827','#1f2937','#374151','#4b5563','#6b7280','#9ca3af','#d1d5db','#e5e7eb','#f3f4f6','#ffffff',
  '#312e81','#3730a3','#4338ca','#4f46e5','#6366f1','#818cf8','#a5b4fc','#c7d2fe','#e0e7ff','#eef2ff',
  '#581c87','#6b21a8','#7e22ce','#9333ea','#a855f7','#c084fc','#d8b4fe','#e9d5ff','#f3e8ff','#faf5ff',
  '#831843','#9d174d','#be185d','#db2777','#ec4899','#f472b6','#f9a8d4','#fbcfe8','#fce7f3','#fdf2f8',
  '#7f1d1d','#991b1b','#b91c1c','#dc2626','#ef4444','#f87171','#fca5a5','#fecaca','#fee2e2','#fef2f2',
  '#7c2d12','#9a3412','#c2410c','#ea580c','#f97316','#fb923c','#fdba74','#fed7aa','#ffedd5','#fff7ed',
  '#78350f','#92400e','#b45309','#d97706','#f59e0b','#fbbf24','#fcd34d','#fde68a','#fef3c7','#fffbeb',
  '#713f12','#854d0e','#a16207','#ca8a04','#eab308','#facc15','#fde047','#fef08a','#fef9c3','#fefce8',
  '#365314','#3f6212','#4d7c0f','#65a30d','#84cc16','#a3e635','#bef264','#d9f99d','#ecfccb','#f7fee7',
  '#14532d','#166534','#15803d','#16a34a','#22c55e','#4ade80','#86efac','#bbf7d0','#dcfce7','#f0fdf4',
  '#134e4a','#115e59','#0f766e','#0d9488','#14b8a6','#2dd4bf','#5eead4','#99f6e4','#ccfbf1','#f0fdfa',
  '#164e63','#155e75','#0e7490','#0891b2','#06b6d4','#22d3ee','#67e8f9','#a5f3fc','#cffafe','#ecfeff',
  '#172554','#1e3a8a','#1e40af','#1d4ed8','#2563eb','#3b82f6','#60a5fa','#93c5fd','#bfdbfe','#eff6ff',
]

const ORIGINAL_SOURCE = 'pixelStudioOriginalSource'
const COLOUR_REPLACEMENTS = 'pixelStudioColourReplacements'

type Replacement = { source: string; target: string }

function hexToRgb(hex: string) {
  const value = hex.replace('#', '')
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  }
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`
}

function colourDistance(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
  return Math.sqrt((a.r - b.r) ** 2 * 0.299 + (a.g - b.g) ** 2 * 0.587 + (a.b - b.b) ** 2 * 0.114)
}

function getCanvasSource(image: FabricImage) {
  const element = image.getElement()
  if (element instanceof HTMLCanvasElement) {
    return element.toDataURL('image/png')
  }
  if (element instanceof HTMLImageElement) {
    return element.src
  }
  if (element instanceof HTMLVideoElement) {
    const canvas = document.createElement('canvas')
    canvas.width = element.videoWidth
    canvas.height = element.videoHeight
    canvas.getContext('2d')?.drawImage(element, 0, 0)
    return canvas.toDataURL('image/png')
  }
  return ''
}

async function loadSource(source: string) {
  const image = new Image()
  image.decoding = 'async'
  image.crossOrigin = 'anonymous'
  image.src = source
  await image.decode().catch(() => new Promise<void>((resolve) => { image.onload = () => resolve(); image.onerror = () => resolve() }))
  return image
}

export function ColourSidebar({ onClose }: { onClose: () => void }) {
  const { canvas, fabricCanvas, history } = useEditor()
  const selectedImage = canvas.selected instanceof FabricImage ? canvas.selected : null
  const selectedText = canvas.selected instanceof IText || canvas.selected instanceof Textbox ? canvas.selected : null
  const [detectedColours, setDetectedColours] = useState<string[]>([])
  const [selectedColour, setSelectedColour] = useState<string>('')
  const [customColour, setCustomColour] = useState(typeof selectedText?.get('fill') === 'string' ? selectedText.get('fill') as string : '#8b5cf6')
  const [originalTextFill] = useState(typeof selectedText?.get('fill') === 'string' ? selectedText.get('fill') as string : '#111111')
  const [busy, setBusy] = useState(false)
  const [showAllSolidColours, setShowAllSolidColours] = useState(false)

  useEffect(() => {
    if (!selectedImage) return
    const source = getCanvasSource(selectedImage)
    if (!source) return
    if (!selectedImage.get(ORIGINAL_SOURCE)) selectedImage.set(ORIGINAL_SOURCE, source)

    void loadSource(source).then((image) => {
      if (!image.naturalWidth || !image.naturalHeight) return
      const canvasEl = document.createElement('canvas')
      const scale = Math.min(1, 420 / Math.max(image.naturalWidth, image.naturalHeight))
      canvasEl.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvasEl.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvasEl.getContext('2d', { willReadFrequently: true })
      if (!context) return
      context.drawImage(image, 0, 0, canvasEl.width, canvasEl.height)
      const data = context.getImageData(0, 0, canvasEl.width, canvasEl.height).data
      const buckets = new Map<string, number>()
      for (let index = 0; index < data.length; index += 16) {
        const alpha = data[index + 3]
        if (alpha < 180) continue
        const r = Math.round(data[index] / 24) * 24
        const g = Math.round(data[index + 1] / 24) * 24
        const b = Math.round(data[index + 2] / 24) * 24
        const key = rgbToHex(Math.min(r, 255), Math.min(g, 255), Math.min(b, 255))
        buckets.set(key, (buckets.get(key) ?? 0) + 1)
      }
      const colours = [...buckets.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([colour]) => colour)
        .filter((colour, index, all) => all.findIndex((other) => colourDistance(hexToRgb(colour), hexToRgb(other)) < 28) === index)
        .slice(0, 18)
      setDetectedColours(colours)
    }).catch(() => setDetectedColours([]))
  }, [selectedImage])

  const savedReplacements = selectedImage?.get(COLOUR_REPLACEMENTS)
  const replacements: Replacement[] = Array.isArray(savedReplacements)
    ? savedReplacements as Replacement[]
    : []

  const applyColour = async (source: string, target: string) => {
    if (selectedText) {
      selectedText.set('fill', target)
      fabricCanvas?.setActiveObject(selectedText)
      fabricCanvas?.requestRenderAll()
      fabricCanvas?.fire('object:modified', { target: selectedText })
      setSelectedColour(target)
      return
    }
    if (!selectedImage || busy) return
    setBusy(true)
    try {
      const originalSource = typeof selectedImage.get(ORIGINAL_SOURCE) === 'string'
        ? selectedImage.get(ORIGINAL_SOURCE) as string
        : getCanvasSource(selectedImage)
      const originalImage = await loadSource(originalSource)
      if (!originalImage.naturalWidth || !originalImage.naturalHeight) return

      const output = document.createElement('canvas')
      output.width = originalImage.naturalWidth
      output.height = originalImage.naturalHeight
      const context = output.getContext('2d', { willReadFrequently: true })
      if (!context) return
      context.drawImage(originalImage, 0, 0)

      const nextReplacements = replacements.filter((item) => item.source !== source)
      nextReplacements.push({ source, target })
      const pixelData = context.getImageData(0, 0, output.width, output.height)

      for (let index = 0; index < pixelData.data.length; index += 4) {
        if (pixelData.data[index + 3] < 20) continue
        const pixel = { r: pixelData.data[index], g: pixelData.data[index + 1], b: pixelData.data[index + 2] }
        let closest: Replacement | null = null
        let closestDistance = Number.POSITIVE_INFINITY
        for (const replacement of nextReplacements) {
          const distance = colourDistance(pixel, hexToRgb(replacement.source))
          if (distance < closestDistance) {
            closestDistance = distance
            closest = replacement
          }
        }
        if (!closest || closestDistance > 52) continue

        const originalColour = hexToRgb(closest.source)
        const targetColour = hexToRgb(closest.target)
        const sourceLuminance = (originalColour.r * 299 + originalColour.g * 587 + originalColour.b * 114) / 1000
        const pixelLuminance = (pixel.r * 299 + pixel.g * 587 + pixel.b * 114) / 1000
        const blend = Math.max(0.72, 1 - closestDistance / 120)
        const luminanceRatio = sourceLuminance > 0 ? pixelLuminance / sourceLuminance : 1

        pixelData.data[index] = Math.round(pixel.r * (1 - blend) + targetColour.r * Math.min(1.25, luminanceRatio) * blend)
        pixelData.data[index + 1] = Math.round(pixel.g * (1 - blend) + targetColour.g * Math.min(1.25, luminanceRatio) * blend)
        pixelData.data[index + 2] = Math.round(pixel.b * (1 - blend) + targetColour.b * Math.min(1.25, luminanceRatio) * blend)
      }

      context.putImageData(pixelData, 0, 0)
      await selectedImage.setSrc(output.toDataURL('image/png'))
      selectedImage.set(COLOUR_REPLACEMENTS, nextReplacements)
      selectedImage.set({ width: output.width, height: output.height })
      selectedImage.setCoords()
      fabricCanvas?.setActiveObject(selectedImage)
      fabricCanvas?.requestRenderAll()
      fabricCanvas?.fire('object:modified', { target: selectedImage })
    } finally {
      setBusy(false)
    }
  }

  const applyTextColour = (target: string) => {
    if (!selectedText) return
    selectedText.set('fill', target)
    fabricCanvas?.setActiveObject(selectedText)
    fabricCanvas?.requestRenderAll()
    fabricCanvas?.fire('object:modified', { target: selectedText })
    setCustomColour(target)
    setSelectedColour(target)
  }

  const resetColours = () => {
    if (selectedText) {
      selectedText.set('fill', originalTextFill)
      fabricCanvas?.requestRenderAll()
      fabricCanvas?.fire('object:modified', { target: selectedText })
      setSelectedColour(originalTextFill)
      setCustomColour(originalTextFill)
      return
    }
    if (!selectedImage) return
    const originalSource = typeof selectedImage.get(ORIGINAL_SOURCE) === 'string'
      ? selectedImage.get(ORIGINAL_SOURCE) as string
      : ''
    if (!originalSource) return
    setBusy(true)
    void loadSource(originalSource).then(async (image) => {
      const canvasEl = document.createElement('canvas')
      canvasEl.width = image.naturalWidth
      canvasEl.height = image.naturalHeight
      canvasEl.getContext('2d')?.drawImage(image, 0, 0)
      await selectedImage.setSrc(canvasEl.toDataURL('image/png'))
      selectedImage.set(COLOUR_REPLACEMENTS, [])
      selectedImage.set({ width: canvasEl.width, height: canvasEl.height })
      selectedImage.setCoords()
      fabricCanvas?.requestRenderAll()
      fabricCanvas?.fire('object:modified', { target: selectedImage })
    }).finally(() => setBusy(false))
  }

  if (!selectedImage && !selectedText) return null

  return (
    <aside className="tool-panel colour-sidebar" aria-label="Colour">
      <header className="panel-heading colour-sidebar-heading">
        <h3>Colour</h3>
        <button type="button" className="icon-button panel-close" onClick={onClose} aria-label="Close colour sidebar" title="Close colour sidebar"><X size={18} /></button>
      </header>
      <div className="colour-sidebar-scroll">
        {selectedText && (
          <>
            <section className="colour-sidebar-section">
              <div className="colour-section-heading"><strong>Text colour</strong></div>
              <div className="colour-detected-row">
                <label className="colour-custom-picker" title="Choose text colour">
                  <input
                    type="color"
                    value={customColour}
                    onChange={(event) => applyTextColour(event.target.value)}
                    aria-label="Choose text colour"
                  />
                  <span>+</span>
                </label>
                <span className="colour-current-swatch" style={{ backgroundColor: typeof selectedText.get('fill') === 'string' ? selectedText.get('fill') as string : customColour }} />
              </div>
            </section>
            <section className="colour-sidebar-section">
              <div className="colour-section-heading"><strong>Solid colours</strong></div>
              <div className="colour-swatch-grid">
                {DEFAULT_COLOURS.map((colour) => (
                  <button
                    key={`text-${colour}`}
                    type="button"
                    className={`colour-swatch${typeof selectedText.get('fill') === 'string' && selectedText.get('fill') === colour ? ' active' : ''}`}
                    style={{ backgroundColor: colour }}
                    onClick={() => applyTextColour(colour)}
                    aria-label={`Set text colour ${colour}`}
                  />
                ))}
              </div>
            </section>
            <button type="button" className="secondary-button full-button colour-reset" onClick={resetColours}><RotateCcw size={15} /> Reset colour</button>
            <div className="colour-history-actions">
              <button type="button" className="secondary-button" onClick={history.undo} disabled={!history.canUndo}>Undo</button>
              <button type="button" className="secondary-button" onClick={history.redo} disabled={!history.canRedo}>Redo</button>
            </div>
          </>
        )}

        {!selectedText && <>
        <section className="colour-sidebar-section">
          <div className="colour-section-heading"><strong>Colours in this design</strong></div>
          <div className="colour-detected-row">
            <label className="colour-custom-picker" title="Add a custom colour">
              <input
                type="color"
                value={customColour}
                onChange={(event) => {
                  const target = event.target.value
                  setCustomColour(target)
                  if (selectedColour) void applyColour(selectedColour, target)
                }}
                aria-label="Choose custom replacement colour"
              />
              <span>+</span>
            </label>
            {detectedColours.map((colour) => (
              <button
                key={colour}
                type="button"
                className={`colour-swatch${selectedColour.toLowerCase() === colour.toLowerCase() ? ' active' : ''}`}
                style={{ backgroundColor: colour }}
                onClick={() => setSelectedColour(colour)}
                aria-label={`Select detected colour ${colour}`}
                title={colour}
              />
            ))}
          </div>
        </section>

        {selectedColour && (
          <section className="colour-sidebar-section">
            <div className="colour-section-heading"><strong>Replace this colour</strong></div>
            <div className="colour-replacement-row">
              <span className="colour-current-swatch" style={{ backgroundColor: selectedColour }} />
              <input
                type="color"
                value={customColour}
                onChange={(event) => {
                  const target = event.target.value
                  setCustomColour(target)
                  void applyColour(selectedColour, target)
                }}
                aria-label="Replacement colour"
              />
              <button type="button" className="primary-button" disabled={busy} onClick={() => void applyColour(selectedColour, customColour)}>Replace</button>
            </div>
          </section>
        )}

        <section className="colour-sidebar-section">
          <div className="colour-section-heading"><strong>Photo colours</strong></div>
          <div className="colour-swatch-grid">
            {detectedColours.slice(0, 12).map((colour) => (
              <button key={`photo-${colour}`} type="button" className="colour-swatch" style={{ backgroundColor: colour }} onClick={() => setSelectedColour(colour)} aria-label={`Use photo colour ${colour}`} />
            ))}
          </div>
        </section>

        <section className={`colour-sidebar-section${showAllSolidColours ? ' colour-solid-section-expanded' : ''}`}>
          <div className="colour-section-heading">
            <strong>Default solid colours</strong>
            <button
              type="button"
              className="colour-see-all"
              onClick={() => setShowAllSolidColours((visible) => !visible)}
              aria-expanded={showAllSolidColours}
            >
              {showAllSolidColours ? 'See less' : 'See all'}
            </button>
          </div>
          <div className={`colour-swatch-grid${showAllSolidColours ? ' colour-swatch-grid-expanded' : ''}`}>
            {(showAllSolidColours ? EXTENDED_SOLID_COLOURS : DEFAULT_COLOURS).map((colour) => (
              <button
                key={colour}
                type="button"
                className={`colour-swatch${customColour.toLowerCase() === colour.toLowerCase() ? ' active' : ''}`}
                style={{ backgroundColor: colour }}
                onClick={() => {
                  setCustomColour(colour)
                  if (selectedColour) void applyColour(selectedColour, colour)
                }}
                aria-label={`Set replacement colour ${colour}`}
              />
            ))}
          </div>
        </section>

        <button type="button" className="secondary-button full-button colour-reset" onClick={resetColours} disabled={busy || replacements.length === 0}><RotateCcw size={15} /> Reset colours</button>
        <div className="colour-history-actions">
          <button type="button" className="secondary-button" onClick={history.undo} disabled={!history.canUndo}>Undo</button>
          <button type="button" className="secondary-button" onClick={history.redo} disabled={!history.canRedo}>Redo</button>
        </div>
        </>}
      </div>
    </aside>
  )
}
