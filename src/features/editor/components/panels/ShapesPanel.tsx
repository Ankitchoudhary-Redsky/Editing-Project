import { useEffect, useRef, useState } from 'react'
import { FabricImage, type Canvas as FabricCanvas } from 'fabric'
import {
  ArrowRight, Circle, FileImage, ImagePlus, Minus, MousePointer2, Heart, Cross,
  Pentagon, Shapes, Spline, Square, Star, Trash2, Type, Triangle, TriangleRight,
  Diamond, Hexagon, Octagon, MoveHorizontal, X, ChevronRight, MessageSquare, Cloud,
  Disc, RotateCcw,
} from 'lucide-react'
import { useEditor } from '../../EditorContext'
import { BACKGROUND_IMAGE_NAME, shapeNames } from '../../model/constants'
import type { ShapeKind } from '../../model/types'
import { prepareThreeDShapes } from '../../operations/EditableThreeDShape'
import {
  addThreeDCharacter,
  addThreeDEmoji,
  isThreeDRotatable,
  recolorThreeDCharacter,
  renderThreeDEmojiThumbnail,
  threeDCharacters,
  threeDEmojiCategories as generatedEmojiCategories,
  threeDEmojiChoices,
  threeDShapeChoices,
  threeDShapeGroups,
  updateThreeDRotation,
} from '../../operations/threeDShapes'
const lineStyles = [
  { style: 'straight', label: 'Straight', icon: Minus },
  { style: 'curve-up', label: 'Curve up', icon: Spline },
  { style: 'curve-down', label: 'Curve down', icon: Spline },
] as const

const shapeChoices = [
  { label: 'Basic', choices: [
    { kind: 'rect', icon: Square }, { kind: 'roundRect', icon: Square }, { kind: 'square', icon: Square },
    { kind: 'circle', icon: Circle }, { kind: 'ellipse', icon: Circle }, { kind: 'triangle', icon: Triangle },
    { kind: 'rightTriangle', icon: TriangleRight }, { kind: 'diamond', icon: Diamond }, { kind: 'pentagon', icon: Pentagon },
    { kind: 'hexagon', icon: Hexagon }, { kind: 'octagon', icon: Octagon }, { kind: 'star', icon: Star },
  ] },
  { label: 'Lines & Arrows', choices: [
    { kind: 'line', icon: Minus }, { kind: 'dashedLine', icon: Minus }, { kind: 'dottedLine', icon: Minus },
    { kind: 'arrow', icon: ArrowRight }, { kind: 'doubleArrow', icon: MoveHorizontal }, { kind: 'curvedArrow', icon: Spline },
  ] },
  { label: 'Custom', choices: [
    { kind: 'heart', icon: Heart }, { kind: 'cross', icon: X }, { kind: 'plus', icon: Cross },
    { kind: 'minus', icon: Minus }, { kind: 'chevron', icon: ChevronRight },
    { kind: 'parallelogram', icon: Shapes }, { kind: 'speechBubble', icon: MessageSquare }, { kind: 'cloud', icon: Cloud },
    { kind: 'ring', icon: Disc }, { kind: 'donut', icon: Disc }, { kind: 'arc', icon: Spline },
  ] },
] as const

export function ShapesPanel() {
  const { canvas, fabricCanvas, shapes, tools } = useEditor()
  const { mode } = shapes
  const [addingShape, setAddingShape] = useState(false)
  const [threeDSearch, setThreeDSearch] = useState('')
  const [expanded2DSections, setExpanded2DSections] = useState<Record<string, boolean>>({})
  const [expanded3DSections, setExpanded3DSections] = useState<Record<string, boolean>>({})
  const [loadingEmojiPreviews, setLoadingEmojiPreviews] = useState<Record<string, boolean>>({})
  const [emojiPreviews, setEmojiPreviews] = useState<Record<string, string>>({})
  const selectedThreeDName = String(canvas.selected?.get('name') ?? '')
  const hasSelectedThreeDObject = selectedThreeDName.startsWith('3D ')

  const deselectCanvasObject = () => {
    if (!fabricCanvas) return
    fabricCanvas.discardActiveObject()
    fabricCanvas.requestRenderAll()
  }
  useEffect(() => {
    if (!fabricCanvas) return
    const canvasState = fabricCanvas as FabricCanvas & { isDrawingThreeDShape?: boolean }
    const selectedShape = threeDShapeChoices.find(
      (shape) => shape.kind === shapes.threeDKind
    )
    const isValidDrawingCategory = mode === '3d' && Boolean(selectedShape)
    canvasState.isDrawingThreeDShape = isValidDrawingCategory
    fabricCanvas.discardActiveObject()
    fabricCanvas.requestRenderAll()
  }, [mode, shapes.threeDKind, fabricCanvas])

  const filteredThreeDChoices = threeDShapeChoices.filter((shape) =>
    shape.label.toLowerCase().includes(threeDSearch.trim().toLowerCase()),
  )
  const filteredThreeDEmojiChoices = threeDEmojiChoices.filter((emoji) =>
    `${emoji.label} ${emoji.emoji}`.toLowerCase().includes(threeDSearch.trim().toLowerCase()),
  )

  useEffect(() => {
    if (mode !== '3d') return
    let cancelled = false
    const searchTerm = threeDSearch.trim().toLowerCase()
    const emojisToRender = threeDEmojiChoices.filter((emoji) =>
      `${emoji.label} ${emoji.emoji}`.toLowerCase().includes(searchTerm) && !emojiPreviews[emoji.emoji])
    emojisToRender.forEach((emoji) => {
      setLoadingEmojiPreviews((current) => ({ ...current, [emoji.emoji]: true }))
      void renderThreeDEmojiThumbnail(emoji.emoji)
        .then((imageUrl) => {
          if (cancelled) return
          setEmojiPreviews((current) => ({ ...current, [emoji.emoji]: imageUrl }))
        })
        .catch((error) => {
          console.error(`Could not render ${emoji.label} preview:`, error)
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingEmojiPreviews((current) => ({ ...current, [emoji.emoji]: false }))
          }
        })
    })

    return () => {
      cancelled = true
    }
  }, [mode, threeDSearch, emojiPreviews])

      const filteredThreeDCharacters = threeDCharacters.filter((character) => character.includes(threeDSearch.trim().toUpperCase()))
      const is3DSectionExpanded = (id: string) => Boolean(expanded3DSections[id] || threeDSearch.trim())
      const toggle3DSection = (id: string) => {
        setExpanded3DSections((current) => ({ ...current, [id]: !current[id] }))
      }
      const toggle2DSection = (id: string) => {
        setExpanded2DSections((current) => ({ ...current, [id]: !current[id] }))
      }

  const add3DElement = async (label: string, render: () => Promise<void>) => {
    if (!canvas.hasDocument || !fabricCanvas || addingShape) return

    try {
      setAddingShape(true)
      await render()
      tools.setNotice(`${label} added to the canvas.`)
    } catch (error) {
      console.error('Failed to add 3D element:', error)
      tools.setNotice('Could not render this 3D element. Try another item or browser.')
    } finally {
      setAddingShape(false)
    }
  }

  const chooseThreeDShape = async (kind: (typeof threeDShapeChoices)[number]['kind'], label: string) => {
    if (addingShape) return
    const selectedShape = threeDShapeChoices.find((shape) => shape.kind === kind)
    if (!selectedShape) {
      tools.setNotice('Please select a 3D shape.')
      return
    }
    deselectCanvasObject()
    try {
      setAddingShape(true)
      await prepareThreeDShapes()
      shapes.setThreeDKind(kind)
      tools.setActive('shapes')
      tools.setNotice(`${label} selected. Drag on the canvas to draw it.`)
    } catch (error) {
      console.error('Failed to prepare 3D shape tools:', error)
      tools.setNotice('Could not initialize Three.js in this browser.')
    } finally {
      setAddingShape(false)
    }
  }

  const addGeneratedEmoji = async (emoji: (typeof threeDEmojiChoices)[number]) => {
    if (!fabricCanvas || addingShape) return
    deselectCanvasObject()
    setAddingShape(true)
    try {
      await addThreeDEmoji(fabricCanvas, emoji)
      tools.setNotice(`${emoji.label} 3D emoji added.`)
    } catch (error) {
      console.error(`Could not render 3D emoji ${emoji.emoji}:`, error)
      tools.setNotice(`Could not render the ${emoji.label} 3D emoji.`)
    } finally {
      setAddingShape(false)
    }
  }

  const imageInputRef = useRef<HTMLInputElement>(null)
  const selectedShapeName = String(shapes.selected?.get('name') ?? '').toLowerCase()
  const canAddImage = shapes.isSelectedShape && !/^line|^arrow/.test(selectedShapeName)
  const backgroundLayer = canvas.objects.find((object) => object.get('name') === BACKGROUND_IMAGE_NAME)
  return (
    <div className="panel-content">
      {mode === '2d' && backgroundLayer && (
        <button
          type="button"
          className="secondary-button full-button"
          onClick={() => {
            backgroundLayer.set({ selectable: true, evented: true })
            shapes.selectLayer(backgroundLayer)
            tools.setActive('layers')
          }}
        >
          <MousePointer2 size={15} />
          Select and move background
        </button>
      )}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          if (file) void shapes.addImage(file)
          event.currentTarget.value = ''
        }}
      />
      <fieldset className="panel-control-group" disabled={!canvas.hasDocument}>
        {mode === '2d' ? <>
        {shapeChoices.map(({ label, choices }) => {
          const expanded = Boolean(expanded2DSections[label])
          const visibleChoices = expanded ? [...choices] : choices.slice(0, 4)
          const selectedChoice = choices.find(({ kind }) => kind === shapes.kind)
          if (!expanded && selectedChoice && !visibleChoices.some(({ kind }) => kind === selectedChoice.kind)) {
            visibleChoices[visibleChoices.length - 1] = selectedChoice
          }
          return (
            <section key={label} className="control-section">
              <div className="three-d-group-heading">
                <span className="field-label">{label}</span>
                {choices.length > 4 && (
                  <button
                    type="button"
                    className="three-d-see-all see-more-button"
                    aria-expanded={expanded}
                    onClick={() => toggle2DSection(label)}
                  >
                    {expanded ? 'See less' : 'See all'}
                  </button>
                )}
              </div>
              <div className="shape-grid">
                {visibleChoices.map(({ kind, icon: Icon }) => (
                  <button
                    key={kind}
                    type="button"
                    className={`shape-choice ${shapes.kind === kind ? 'selected' : ''}`}
                    data-shape={kind}
                    onClick={() => shapes.setKind(kind as ShapeKind)}
                    title={shapeNames[kind]}
                    aria-pressed={shapes.kind === kind}
                  >
                    <Icon size={22} strokeWidth={1.7} />
                    <span>{shapeNames[kind]}</span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
        {shapes.kind === 'line' && <section className="control-section">
          <span className="field-label">Line style</span>
          <div className="line-style-grid" role="group" aria-label="Line style">
            {lineStyles.map(({ style, label, icon: Icon }) => (
              <button
                key={style}
                type="button"
                className={`line-style-option ${shapes.lineStyle === style ? 'selected' : ''} ${style === 'curve-down' ? 'curve-down' : ''}`}
                aria-pressed={shapes.lineStyle === style}
                onClick={() => shapes.setLineStyle(style)}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>}
        <div className="dimensions-fields">
          <label className="field-label color-field">Fill
            <input
              type="color"
              value={shapes.fill}
              onChange={(event) => {
                shapes.setFill(event.target.value);
                if (shapes.isSelectedShape && !shapes.transparentFill)
                  shapes.updateAppearance('fill', event.target.value)
              }}
            />
          </label>
          <label className="field-label color-field">Stroke
            <input
              type="color"
              value={shapes.stroke}
              onChange={(event) => {
                shapes.setStroke(event.target.value);
                if (shapes.isSelectedShape)
                  shapes.updateAppearance('stroke', event.target.value)
              }}
            />
          </label>
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={shapes.transparentFill}
            onChange={(event) => {
              shapes.setTransparentFill(event.target.checked);
              if (shapes.isSelectedShape)
                shapes.updateAppearance('fill', event.target.checked ? 'rgba(0,0,0,0)' : shapes.fill)
            }}
          /> Transparent fill
        </label>
        <label className="field-label">Stroke width
          <input
            type="number"
            min="0"
            max="40"
            step="0.1"
            value={shapes.isSelectedShape && shapes.selected ? shapes.selected.strokeWidth : shapes.strokeWidth}
            onChange={(event) => {
              const value = Number(event.target.value);
              shapes.setStrokeWidth(value);
              if (shapes.isSelectedShape)
                shapes.updateAppearance('strokeWidth', value)
            }}
          />
        </label>
        <label className="range-field">
          <span>Opacity <b>{shapes.isSelectedShape && shapes.selected ? Math.round(shapes.selected.opacity * 100) : shapes.opacity}%</b></span>
          <input
            type="range"
            min="0"
            max="100"
            value={
              shapes.isSelectedShape && shapes.selected ? Math.round(shapes.selected.opacity * 100) : shapes.opacity
            }
            onChange={(event) => { const value = Number(event.target.value); shapes.setOpacity(value); if (shapes.isSelectedShape) shapes.updateAppearance('opacity', value / 100) }}
          />
        </label>
        {shapes.isSelectedShape && <>
          <div className="shape-content-actions">
            <button type="button" className="secondary-button" onClick={shapes.addText}><Type size={15} /> Add text</button>
            <button type="button" className="secondary-button" disabled={!canAddImage} onClick={() => imageInputRef.current?.click()}><ImagePlus size={15} /> Add image</button>
          </div>
          <div className="object-actions"><button className="secondary-button" onClick={() => void shapes.duplicate()}><FileImage size={15} /> Duplicate</button><button className="secondary-button danger-action" onClick={shapes.delete}><Trash2 size={15} /> Delete</button></div>
        </>}
        </> : <section className="three-d-shapes-section">
          <input
            className="three-d-shape-search"
            type="search"
            aria-label="Search 3D shapes"
            placeholder="Search 3D shapes"
            value={threeDSearch}
            onChange={(event) => setThreeDSearch(event.target.value)}
          />
          {hasSelectedThreeDObject && canvas.selected instanceof FabricImage && isThreeDRotatable(canvas.selected) && fabricCanvas && <ThreeDCharacterControls
            key={`${selectedThreeDName}-${fabricCanvas.getObjects().indexOf(canvas.selected)}`}
            object={canvas.selected}
            fabricCanvas={fabricCanvas}
            setNotice={tools.setNotice}
          />}
          {threeDShapeGroups
            .filter((group) => group !== 'Letters & Numbers' && group !== 'Emojis')
            .map((group) => {
              const groupShapes = filteredThreeDChoices.filter((shape) => shape.group === group)
              if (!groupShapes.length) return null
              const expanded = is3DSectionExpanded(group)
              const visibleShapes = expanded ? groupShapes : groupShapes.slice(0, 4)
              return (
                <section key={group} className="three-d-shape-group">
                  <div className="three-d-group-heading">
                    <span className="field-label">{group}</span>
                    {groupShapes.length > 4 && !threeDSearch.trim() && (
                      <button type="button" className="three-d-see-all see-more-button" aria-expanded={expanded} onClick={() => toggle3DSection(group)}>
                        {expanded ? 'See less' : 'See all'}
                      </button>
                    )}
                  </div>
                  <div className="three-d-shape-grid">
                    {visibleShapes.map((shape) => (
                      <button
                        key={shape.kind}
                        type="button"
                        className={`three-d-shape-choice ${shapes.threeDKind === shape.kind ? 'selected' : ''}`}
                        disabled={addingShape}
                        onClick={() => void chooseThreeDShape(shape.kind, shape.label)}
                        title={`Select ${shape.label} drawing tool`}
                      >
                        <span className={`three-d-shape-preview model-${shape.kind}`} style={{ '--shape-color': shape.color } as React.CSSProperties} aria-hidden="true" />
                        <span>{shape.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )
            })}
          {filteredThreeDCharacters.length > 0 && (
            <section className="three-d-shape-group">
              <div className="three-d-group-heading">
                <span className="field-label">Letters & Numbers</span>
                {filteredThreeDCharacters.length > 12 && !threeDSearch.trim() && (
                  <button type="button" className="three-d-see-all see-more-button" aria-expanded={is3DSectionExpanded('characters')} onClick={() => toggle3DSection('characters')}>
                    {is3DSectionExpanded('characters') ? 'See less' : 'See all'}
                  </button>
                )}
              </div>
              <div className="three-d-character-grid">
                {(is3DSectionExpanded('characters') ? filteredThreeDCharacters : filteredThreeDCharacters.slice(0, 12)).map((character) => (
                  <button
                    key={character}
                    type="button"
                    className="three-d-character-choice"
                    disabled={addingShape}
                    onClick={() => void add3DElement(character, () => addThreeDCharacter(fabricCanvas!, character))}
                    aria-label={`Add 3D ${character}`}
                  >{character}</button>
                ))}
              </div>
            </section>
          )}
          {generatedEmojiCategories.map((category) => {
            const categoryEmojis = filteredThreeDEmojiChoices.filter((emoji) => emoji.category === category)
            if (!categoryEmojis.length) return null
            const expanded = is3DSectionExpanded(`emoji-${category}`)
            return (
              <section key={category} className="three-d-shape-group">
                <div className="three-d-group-heading">
                  <span className="field-label">{category} emojis</span>
                  {categoryEmojis.length > 4 && !threeDSearch.trim() && (
                    <button type="button" className="three-d-see-all see-more-button" aria-expanded={expanded} onClick={() => toggle3DSection(`emoji-${category}`)}>
                      {expanded ? 'See less' : 'See all'}
                    </button>
                  )}
                </div>
                <div className="three-d-emoji-grid generated-emoji-grid">
                  {(expanded ? categoryEmojis : categoryEmojis.slice(0, 4)).map((emoji) => {
                    const isPreviewLoading = loadingEmojiPreviews[emoji.emoji]
                    const preview = emojiPreviews[emoji.emoji]
                    return (
                      <button
                        key={`generated-${emoji.emoji}`}
                        type="button"
                        className="three-d-emoji-choice"
                        disabled={addingShape}
                        onClick={() => void addGeneratedEmoji(emoji)}
                        aria-label={`Add 3D ${emoji.label} emoji`}
                        title={`Add ${emoji.label}`}
                      >
                        <span className="three-d-emoji-preview" aria-hidden="true">
                          {preview ? (
                            <img src={preview} alt="" width="50" height="50" />
                          ) : isPreviewLoading ? (
                            <span className="emoji-loading-spinner" />
                          ) : (
                            <span>{emoji.emoji}</span>
                          )}
                        </span>
                        <small>{emoji.label}</small>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
          {!filteredThreeDChoices.length && !filteredThreeDCharacters.length && !filteredThreeDEmojiChoices.length && (
            <p className="panel-note">No matching 3D elements.</p>
          )}
        </section>}
      </fieldset>
      <p className="panel-note draw-hint">{!canvas.hasDocument ? 'Add a layer to use shape tools.' : mode === '2d' ? `Drag to draw a ${shapeNames[shapes.kind].toLowerCase()}; hold Shift to constrain proportions.` : `Drag to draw a 3D ${threeDShapeChoices.find((shape) => shape.kind === shapes.threeDKind)?.label.toLowerCase() ?? 'shape'}. Drag the center handle to rotate X/Y; drag the upper-right handle to rotate Z.`}</p>
    </div>
  )
}

function ThreeDCharacterControls({
  object,
  fabricCanvas,
  setNotice,
}: {
  object: FabricImage
  fabricCanvas: FabricCanvas
  setNotice: (message: string) => void
}) {
  const [color, setColor] = useState(String(object.get('threeDColor') ?? '#e879bf'))
  const character = String(object.get('name') ?? '').match(/^(?:3D )+([A-Z0-9])$/)?.[1]
  const emoji = String(object.get('threeDEmoji') ?? '')

  const updateColor = async (value: string) => {
    if (!character || !(object instanceof FabricImage)) return
    try {
      await recolorThreeDCharacter(fabricCanvas, object, character, value)
    } catch (error) {
      console.error('Failed to recolor 3D character:', error)
      setNotice('Could not recolor this character.')
    }
  }

  return (
    (character || emoji) ? <section className="three-d-object-controls">
      {character && <div className="three-d-character-color">
        <label className="field-label color-field">Letter color
          <input
            type="color"
            value={color}
            onChange={(event) => {
              const nextColor = event.target.value
              setColor(nextColor)
              void updateColor(nextColor)
            }}
          />
        </label>
      </div>}
      {emoji && <button
        type="button"
        className="secondary-button full-button"
        onClick={() => void updateThreeDRotation(fabricCanvas, object, { x: 0, y: 0, z: 0 })}
      ><RotateCcw size={15} /> Reset rotation</button>}
    </section> : null
  )
}