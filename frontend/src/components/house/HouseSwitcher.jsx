function HouseSwitcher({ households, selectedId, onSelect }) {
  return (
    <div role="group" aria-label="Your houses" className="flex flex-wrap gap-2">
      {households.map((household) => {
        const selected = household.id === selectedId
        return (
          <button
            key={household.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(household.id)}
            className={`max-w-full truncate rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              selected
                ? 'bg-[#253b2d] text-white'
                : 'bg-[#edf2e8] text-[#36583b] hover:bg-[#dfe9d7]'
            }`}
          >
            {household.name}
          </button>
        )
      })}
    </div>
  )
}

export default HouseSwitcher
