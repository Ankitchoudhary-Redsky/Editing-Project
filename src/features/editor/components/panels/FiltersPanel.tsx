
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { FabricImage } from 'fabric'
import { useEditor } from '../../EditorContext'
import { filterPresets, filterThumbnailStyles } from '../../model/filters'
import { SeeMoreButton } from './SeeMoreButton'

export function FiltersPanel() {
  const { canvas, filters: filterState } = useEditor()
  const [showAllFilters, setShowAllFilters] = useState(false)
  const visibleFilters = showAllFilters ? filterPresets : filterPresets.slice(0, 6)
  const selectedFilter = filterPresets.find((filter) => filter.id === filterState.selected)
  if (!showAllFilters && selectedFilter && !visibleFilters.includes(selectedFilter)) {
    visibleFilters[visibleFilters.length - 1] = selectedFilter
  }
 const selectedObject = canvas.selected
  const selectedImageObject = selectedObject instanceof FabricImage ? selectedObject : null
  const hasFilterTarget = selectedObject
    ? Boolean(selectedImageObject)
    : canvas.hasImage
  const selectedImage = selectedImageObject
    ? selectedImageObject.getElement()
    : null
  const thumbnailSource = selectedImage && 'src' in selectedImage
    ? selectedImage.src || canvas.imageThumbnail
    : canvas.imageThumbnail

  return (
    <div className="panel-content filters-content">
        {!hasFilterTarget && (
        <p className="panel-note">
          {selectedObject
            ? 'Select an image object to apply photo filters.'
            : 'Upload an image to use photo filters.'}
        </p>
      )}

      {filterPresets.length > 6 && (
        <SeeMoreButton
          expanded={showAllFilters}
          onClick={() => setShowAllFilters((expanded) => !expanded)}
        />
      )}
      <div className="filter-grid">
        {visibleFilters.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`filter-card ${filterState.selected === preset.id ? 'selected' : ''}`}
               disabled={!hasFilterTarget}
            aria-pressed={filterState.selected === preset.id}
            onClick={() => filterState.setFilter(preset.id)}
            title={preset.description}
          >
            {thumbnailSource ? (
              <img
                src={thumbnailSource}
                alt=""
                className="filter-thumbnail"
                style={{ filter: filterThumbnailStyles[preset.id] }}
              />
            ) : (
              <span className="filter-thumbnail filter-placeholder">Aa</span>
            )}
            <span className="filter-name">{preset.name}</span>
          </button>
        ))}
      </div>
      <label className="range-field filter-intensity">
        <span>
          Intensity <b>{filterState.intensity}%</b>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={filterState.intensity}
          disabled={!hasFilterTarget || filterState.selected === 'original'}
          onChange={(event) =>
            filterState.setIntensity(Number(event.target.value))
          }
        />
      </label>

      <button
        className="secondary-button full-button reset-button"
        type="button"
        disabled={!hasFilterTarget}
        onClick={filterState.reset}
      >
        <RotateCcw size={15} /> Reset filter
      </button>
    </div>
  )
}
