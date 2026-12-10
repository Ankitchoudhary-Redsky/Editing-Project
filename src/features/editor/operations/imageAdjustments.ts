
import { FabricImage, filters } from 'fabric'
import type { FilterId } from '../model/types'
import { createPresetMatrix } from '../model/filters'

export type AdvancedImageAdjustments = {
  temperature: number
  tint: number
  blur: number
  highlights: number
  shadows: number
}

export const defaultAdvancedImageAdjustments: AdvancedImageAdjustments = {
  temperature: 0,
  tint: 0,
  blur: 0,
  highlights: 0,
  shadows: 0,
}

export function applyImageAdjustments(image: FabricImage, brightness: number, contrast: number, saturation: number, filterId: FilterId = 'original', intensity = 100, advanced: AdvancedImageAdjustments = defaultAdvancedImageAdjustments) {
  image.filters = []
  const matrix = createPresetMatrix(filterId, intensity)
  if (matrix) {
    image.filters.push(
      new filters.ColorMatrix({ matrix, colorsOnly: true }),
    )
  }
  if (brightness !== 0) {
    image.filters.push(new filters.Brightness({ brightness: brightness / 100 }))
  }
  if (contrast !== 0) {
    image.filters.push(new filters.Contrast({ contrast: contrast / 100 }))
  }
  if (saturation !== 0) {
    image.filters.push(new filters.Saturation({ saturation: saturation / 100 }))
  }
  if (advanced.temperature !== 0) {
    image.filters.push(new filters.BlendColor({
      color: advanced.temperature > 0 ? '#ff8b38' : '#3d8dff',
      mode: 'tint',
      alpha: Math.abs(advanced.temperature) / 100 * 0.35,
    }))
  }
  if (advanced.tint !== 0) {
    image.filters.push(new filters.BlendColor({
      color: advanced.tint > 0 ? '#d74db3' : '#3bc786',
      mode: 'tint',
      alpha: Math.abs(advanced.tint) / 100 * 0.3,
    }))
  }
  if (advanced.highlights !== 0) {
    image.filters.push(new filters.BlendColor({
      color: advanced.highlights > 0 ? '#ffffff' : '#000000',
      mode: advanced.highlights > 0 ? 'screen' : 'multiply',
      alpha: Math.abs(advanced.highlights) / 100 * 0.28,
    }))
  }
  if (advanced.shadows !== 0) {
    image.filters.push(new filters.BlendColor({
      color: advanced.shadows > 0 ? '#ffffff' : '#000000',
      mode: advanced.shadows > 0 ? 'screen' : 'multiply',
      alpha: Math.abs(advanced.shadows) / 100 * 0.28,
    }))
  }
  if (advanced.blur > 0) {
    image.filters.push(new filters.Blur({ blur: advanced.blur / 200 }))
  }
  image.applyFilters()
}
