import { useState } from 'react'
import { StickyNote } from 'lucide-react'
import { useEditor } from '../../EditorContext'
import { createStickyNoteObject, STICKY_NOTE_COLORS } from '../../operations/overlayObjects'

export function StickyNotePanel() {
  const { canvas, fabricCanvas, tools } = useEditor()
  const [noteText, setNoteText] = useState('')
  const [noteColor, setNoteColor] = useState<(typeof STICKY_NOTE_COLORS)[number]>(STICKY_NOTE_COLORS[0])

  const addNote = () => {
    if (!fabricCanvas || !canvas.hasImage) return
    createStickyNoteObject(fabricCanvas, noteText.trim() || 'Write a note...', noteColor)
    tools.setNotice('Sticky note added. Double-click to type, then drag to move it.')
  }

  return (
    <div className="panel-content sticky-note-panel">
      <textarea
        className="sticky-note-sample"
        aria-label="Sticky note text"
        placeholder="Write a note..."
        value={noteText}
        style={{ backgroundColor: noteColor }}
        onChange={(event) => setNoteText(event.target.value)}
      />
      <div className="sticky-note-color-options" role="group" aria-label="Sticky note color">
        {STICKY_NOTE_COLORS.map((color, index) => (
          <button
            key={color}
            type="button"
            aria-label={`Sticky note color ${index + 1}`}
            aria-pressed={noteColor === color}
            style={{ backgroundColor: color }}
            onClick={() => setNoteColor(color)}
          />
        ))}
      </div>
      <p className="panel-note">Double-click a note on the canvas to edit it.</p>
      <button className="primary-button full-button" type="button" disabled={!canvas.hasImage} onClick={addNote}>
        <StickyNote size={16} /> Paste a sticky note
      </button>
      {!canvas.hasImage && <p className="panel-note">Open an image to add a note.</p>}
    </div>
  )
}