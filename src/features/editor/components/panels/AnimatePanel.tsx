import {
  Activity,
  ArrowDown,
  ArrowRight,
  Blend,
  CircleDot,
  Copy,
  Layers3,
  Minus,
  Move,
  RotateCw,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react'
import { useEditor } from '../../EditorContext'
import type { TextAnimation } from '../../model/types'
import { SeeMoreButton } from './SeeMoreButton'
import { useState } from 'react'

const playOnceEffects: Array<{ id: TextAnimation; label: string; icon: typeof Sparkles }> = [
  { id: 'pop', label: 'Pop', icon: CircleDot },
  { id: 'wipe', label: 'Wipe', icon: ArrowRight },
  { id: 'blur', label: 'Blur', icon: Blend },
  { id: 'succession', label: 'Succession', icon: Layers3 },
  { id: 'baseline', label: 'Baseline', icon: Minus },
  { id: 'tumble', label: 'Tumble', icon: RotateCw },
  { id: 'scrapbook', label: 'Scrapbook', icon: Copy },
  { id: 'stomp', label: 'Stomp', icon: ArrowDown },
  { id: 'typewriter', label: 'Typewriter', icon: Minus },
]

const loopEffects: Array<{ id: TextAnimation; label: string; icon: typeof Sparkles }> = [
  { id: 'fade', label: 'Fade', icon: Blend },
  { id: 'pulse', label: 'Pulse', icon: CircleDot },
  { id: 'bounce', label: 'Bounce', icon: ArrowDown },
  { id: 'breathe', label: 'Breathe', icon: Wind },
  { id: 'drift', label: 'Drift', icon: Move },
  { id: 'tectonic', label: 'Tectonic', icon: Activity },
  { id: 'neon', label: 'Neon', icon: Zap },
]

export function AnimatePanel() {
  const { canvas, animation } = useEditor()
  const [showAllEffects, setShowAllEffects] = useState(false)
  const canAnimate = Boolean(canvas.selected)
  const visibleEffects = showAllEffects ? playOnceEffects : playOnceEffects.slice(0, 6)
  const selectedEffect = [...playOnceEffects, ...loopEffects].find((effect) => effect.id === animation.selected)
  if (!showAllEffects && selectedEffect && !visibleEffects.includes(selectedEffect)) {
    visibleEffects[visibleEffects.length - 1] = selectedEffect
  }

  return (
    <div className="panel-content animate-panel">
      <p className="panel-note">
        {canAnimate ? 'Choose an effect for the selected object.' : 'Select an object on the canvas to animate it.'}
      </p>
      <section className="animation-section" aria-label="Animation presets">
        <strong className="animation-section-title">Play once</strong>
        {playOnceEffects.length > 6 && (
          <SeeMoreButton
            expanded={showAllEffects}
            onClick={() => setShowAllEffects((expanded) => !expanded)}
          />
        )}
        <div className="animation-effect-grid">
          {visibleEffects.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`animation-effect-card ${animation.selected === id ? 'selected' : ''}`}
              aria-pressed={animation.selected === id}
              disabled={!canAnimate || (id === 'typewriter' && canvas.selectedIsImage)}
              onClick={() => animation.apply(id)}
            >
              <span className={`animation-effect-art effect-${id}`}><Icon size={24} /></span>
              <span className="animation-effect-label">{label}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="animation-section" aria-label="Loop animations">
        <strong className="animation-section-title">Loop</strong>
        <div className="animation-effect-grid">
          {loopEffects.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`animation-effect-card ${animation.selected === id ? 'selected' : ''}`}
              aria-pressed={animation.selected === id}
              disabled={!canAnimate}
              onClick={() => animation.apply(id)}
            >
              <span className={`animation-effect-art effect-${id}`}><Icon size={24} /></span>
              <span className="animation-effect-label">{label}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="animation-actions">
        <button type="button" className="primary-button full-button" disabled={!canAnimate || animation.selected === 'none'} onClick={animation.remove}>
          Remove animation
        </button>
        <button type="button" className="secondary-button full-button" disabled={!animation.hasAnimations} onClick={animation.clear}>
          Clear animations
        </button>
      </div>
    </div>
  )
}