import { useState } from 'react'
import {
  Box,
  ChartNoAxesColumnIncreasing,
  Grid2X2,
  Image,
  Music2,
  PanelsTopLeft,
  PenLine,
  Shapes,
  Sparkles,
  Sticker,
  StickyNote,
  Table2,
  Video,
} from 'lucide-react'
import { useEditor } from '../../EditorContext'
import type { EditorTool } from '../../model/types'

type ElementDestination = {
  label: string
  tool: EditorTool
  icon: typeof Shapes
  mode?: '2d' | '3d'
  video?: boolean
  audio?: boolean
}

const destinations: ElementDestination[] = [
  { label: '2D Shapes', tool: 'shapes', icon: Shapes, mode: '2d' },
  { label: 'Graphics', tool: 'stickers', icon: Sticker },
  { label: 'Signature', tool: 'signature', icon: PenLine },
  { label: 'Sticky Notes', tool: 'sticky-note', icon: StickyNote },
  { label: 'Animations', tool: 'animate', icon: Sparkles },
  { label: 'Photos', tool: 'library', icon: Image },
  { label: 'Videos', tool: 'video-upload', icon: Video, video: true },
  { label: 'Audio', tool: 'music', icon: Music2, audio: true },
  { label: 'Charts', tool: 'charts', icon: ChartNoAxesColumnIncreasing },
  { label: 'Tables', tool: 'draw-remove', icon: Table2 },
  { label: 'Frames', tool: 'frames-layout', icon: PanelsTopLeft },
  { label: 'Grids', tool: 'frames-layout', icon: Grid2X2 },
  { label: '3D', tool: 'shapes', icon: Box, mode: '3d' },
]

export function ElementsPanel() {
  const { editorMode, shapes, tools } = useEditor()
  const [query, setQuery] = useState('')
  const filteredDestinations = destinations.filter(({ label }) =>
    label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  )

  const openDestination = (destination: ElementDestination) => {
    if (destination.video || destination.audio) {
      editorMode.setActive('video')
      if (destination.audio) tools.setActive('music')
      return
    }
    editorMode.setActive('image')
    if (destination.mode) shapes.setMode(destination.mode)
    tools.setActive(destination.tool)
  }

  return (
    <div className="panel-content elements-browser-panel">
      <label className="elements-search">
        <Shapes size={17} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search elements"
          aria-label="Search elements"
        />
      </label>
      <div className="elements-browser-heading">
        <strong>Browse categories</strong>
      </div>
      <div className="elements-category-grid">
        {filteredDestinations.map(({ label, icon: Icon, ...destination }) => (
          <button
            key={label}
            type="button"
            className={`elements-category-tile elements-category-${label.toLowerCase().replaceAll(' ', '-')}`}
            onClick={() => openDestination({ label, icon: Icon, ...destination })}
          >
            <span className="elements-category-icon"><Icon size={27} strokeWidth={1.7} /></span>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {!filteredDestinations.length && <p className="panel-note">No matching elements.</p>}
    </div>
  )
}