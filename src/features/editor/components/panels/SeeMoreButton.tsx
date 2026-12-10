type SeeMoreButtonProps = {
  expanded: boolean
  onClick: () => void
}

export function SeeMoreButton({ expanded, onClick }: SeeMoreButtonProps) {
  return (
    <div className="see-more-row">
      <button
        type="button"
        className="see-more-button"
        aria-expanded={expanded}
        onClick={onClick}
      >
        {expanded ? 'See less' : 'See all'}
      </button>
    </div>
  )
}