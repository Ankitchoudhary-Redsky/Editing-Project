import {
  Moon,
  PenLine,
  Pencil,
  StickyNote,
  Table2,
  WandSparkles,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEditor } from '../../EditorContext'
import type { EditorTool } from '../../model/types'
import { createSignatureObject, signatureStyles } from '../../operations/overlayObjects'

type ToolsMenuAction = EditorTool

const toolOptions: { id: ToolsMenuAction; label: string; icon: LucideIcon }[] = [
  { id: 'shadows', label: 'Shadows', icon: Moon },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'signature', label: 'Signature', icon: PenLine },
  { id: 'sticky-note', label: 'Sticky Notes', icon: StickyNote },
  { id: 'pencil', label: 'Pencil', icon: Pencil },
  { id: 'filters', label: 'Filters', icon: WandSparkles },
]

export function ImageEditPanel() {
  const { canvas, fabricCanvas, tools, drawing, background, table, text, editorMode } = useEditor()

  const activateCanvasTool = (tool: ToolsMenuAction) => {
    editorMode.setActive('image')
    if (tool === 'text') {
      tools.setActive('text')
      text.add()
      return
    }
    if (tool === 'signature') {
      tools.setActive('signature')
      if (fabricCanvas) createSignatureObject(fabricCanvas, 'Your name', signatureStyles[0])
      return
    }
    if (tool === 'table') {
      tools.setActive('table')
      return
    }
    if (tool === 'pencil') {
      tools.setActive('pencil')
      return
    }
    tools.setActive(tool)
    if (tool === 'crop') tools.beginCrop()
  }

  return (
    <div className="panel-content image-edit-panel">
      <section className="image-edit-tools" aria-labelledby="canvas-tools-heading">
        <div className="image-edit-section-heading">
          <h4 id="canvas-tools-heading">Canvas tools</h4>
          <span>{toolOptions.length} available</span>
        </div>
        <div className="image-edit-tool-grid">
          {toolOptions.map(({ id, label, icon: Icon }) => {
            const isBrushMode = ['pencil', 'sketch', 'marker', 'highlighter'].includes(drawing.activeMode)
            const isActive = id === 'table'
              ? tools.active === 'table' || table.editing
              : id === 'pencil'
                ? tools.active === 'pencil' || (tools.active === 'draw-remove' && isBrushMode && !table.editing)
                : tools.active === id
            const requiresDocument = id === 'crop' || id === 'resize' || id === 'text' || id === 'signature' || id === 'table' || id === 'pencil'

            return (
              <button
                key={id}
                type="button"
                className={`image-edit-tool${isActive ? ' active' : ''}`}
                onClick={() => activateCanvasTool(id)}
                disabled={requiresDocument && !canvas.hasDocument}
                title={label}
                aria-pressed={isActive}
              >
                <span className="image-edit-tool-icon"><Icon size={21} strokeWidth={1.8} /></span>
                <span className="image-edit-tool-label">{label}</span>
              </button>
            )
          })}
        </div>
      </section>
      {background.isRemoving && (
        <p className="image-edit-progress" role="status">{background.progress || 'Removing background…'}</p>
      )}
      {background.removed && (
        <button type="button" className="secondary-button full-button" onClick={() => void background.reset()}>
          Restore original background
        </button>
      )}
    </div>
  )
}