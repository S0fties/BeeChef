import { Link } from 'react-router-dom'
import { ArrowLeftRight, Check, Home, Plus } from 'lucide-react'
import GrowPanel from './GrowPanel.jsx'
import { roleLabel } from './householdRoles.js'

const corners = (top, bottom) => ({
  borderTopLeftRadius: top,
  borderTopRightRadius: top,
  borderBottomLeftRadius: bottom,
  borderBottomRightRadius: bottom,
})

const VARIANTS = {
  // Flat tab hanging from the top edge of the screen (used by HouseholdLayout).
  tab: {
    anchorClassName: 'mx-auto',
    triggerClassName: 'h-8 px-3 text-[13px] font-semibold text-[#253b2d]',
    contentClassName: '',
    nameClassName: 'max-w-[220px] truncate sm:max-w-[320px]',
    surfaceClassName: 'border border-t-0 border-[#dfe3d8] bg-white shadow-sm',
    panelClassName: 'border-t-0',
    triggerRadius: corners(0, 12),
    panelRadius: corners(0, 24),
  },
  // Normal button placed inside a page row (used by the My Houses page).
  inline: {
    anchorClassName: 'w-full sm:w-auto',
    triggerClassName: 'h-10 w-full px-3.5 text-sm font-semibold text-[#253b2d] sm:w-[260px]',
    contentClassName: 'w-full',
    nameClassName: 'flex-1 truncate text-left',
    surfaceClassName: 'border border-[#dfe3d8] bg-white shadow-sm',
    panelClassName: '',
    triggerRadius: corners(12, 12),
    panelRadius: corners(24, 24),
  },
}

/**
 * Active household switcher. Closed: a box with the active house name and a
 * swap icon. Open: the box grows into a panel listing the user's houses.
 *
 * It only reports changes through callbacks; the parent owns the household list.
 */
function HouseholdBar({
  households,
  activeHousehold,
  onSelect,
  disabled = false,
  showManageLink = true,
  variant = 'tab',
}) {
  if (!activeHousehold) return null

  const style = VARIANTS[variant] ?? VARIANTS.tab

  const choose = (household, close) => {
    if (household.id !== activeHousehold.id) onSelect(household.id)
    close()
  }

  const handleOptionKeyDown = (event, household, close) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(household, close)
    }
  }

  const rowBase =
    'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#36583b]'

  return (
    <GrowPanel
      label="Choose household"
      title="Your houses"
      subtitle={`Current: ${activeHousehold.name}`}
      disabled={disabled}
      anchorClassName={style.anchorClassName}
      triggerClassName={style.triggerClassName}
      contentClassName={style.contentClassName}
      surfaceClassName={style.surfaceClassName}
      panelClassName={style.panelClassName}
      triggerRadius={style.triggerRadius}
      panelRadius={style.panelRadius}
      trigger={
        <>
          <Home aria-hidden="true" size={variant === 'tab' ? 14 : 16} className="shrink-0 text-[#36583b]" />
          <span className={`min-w-0 ${style.nameClassName}`}>{activeHousehold.name}</span>
          <ArrowLeftRight
            aria-hidden="true"
            size={variant === 'tab' ? 13 : 15}
            className="shrink-0 text-[#777a72]"
          />
        </>
      }
    >
      {(close) => (
        <ul role="listbox" aria-label="Households" className="m-0 list-none p-2">
          {households.map((household) => {
            const selected = household.id === activeHousehold.id
            return (
              <li
                key={household.id}
                data-autofocus={selected ? '' : undefined}
                role="option"
                aria-selected={selected}
                tabIndex={0}
                onClick={() => choose(household, close)}
                onKeyDown={(event) => handleOptionKeyDown(event, household, close)}
                className={`${rowBase} ${selected ? 'bg-[#f1f4ed]' : 'hover:bg-[#f7f8f4]'}`}
              >
                <Home aria-hidden="true" size={16} className="shrink-0 text-[#36583b]" />
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-semibold text-[#253b2d]">{household.name}</p>
                  <p className="m-0 text-[11px] text-[#81867c]">{roleLabel(household.role)}</p>
                </div>
                {selected && <Check aria-hidden="true" size={16} className="shrink-0 text-[#36583b]" />}
              </li>
            )
          })}

          {showManageLink && (
            <li role="none" className="mt-1">
              <Link
                to="/household"
                onClick={close}
                className={`${rowBase} border border-dashed border-[#c9d2c1] text-sm font-semibold text-[#36583b] hover:bg-[#f7f8f4]`}
              >
                <Plus aria-hidden="true" size={16} className="shrink-0" />
                Create or edit house
              </Link>
            </li>
          )}
        </ul>
      )}
    </GrowPanel>
  )
}

export default HouseholdBar