import type { DragEvent } from 'react'
import { ImagePlus, Music2 } from 'lucide-react'
import { useEditor } from '../../../editor/EditorContext'
import { editorCopy } from '../../model/editorCopy'

export function UploadPanel() {
  const { canvas, tools, pages } = useEditor()

  const handleUploadDragOver = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleUploadDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (pages.switching) return
    void tools.uploadFile(event.dataTransfer.files[0])
  }

  return (
    <div className="panel-content">
      <button
        className="upload-drop"
        disabled={pages.switching}
        type="button" onClick={tools.openFilePicker}
        onDragOver={handleUploadDragOver}
        onDrop={handleUploadDrop}
      >
        <span className="upload-icon">
          <ImagePlus size={21} />
        </span>
        <strong>{editorCopy.uploadImage}</strong>
        <span>PNG, JPG or WebP · up to 30 MB</span>
        <span className="browse-button">Choose a file</span>
      </button>
      <button className="secondary-button" type="button" disabled={pages.switching} onClick={() => tools.setActive('music')}>
        <Music2 size={16} />
        Add music
      </button>
      <div className="panel-separator" />
      <div className="panel-label-row">
        <span>Document</span>
        <span>
          {canvas.dimensions.width} × {canvas.dimensions.height}
        </span>
      </div>
    </div>
  )
}
