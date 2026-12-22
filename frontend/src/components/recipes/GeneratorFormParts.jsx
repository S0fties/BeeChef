import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import BeeChefLogo from '../BeeChefLogo.jsx'

// A faint honeycomb drawn in honey, used behind the hero (BeeChef's bee theme).
const HONEYCOMB = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="98" viewBox="0 0 56 98">' +
    '<path d="M28 66L0 50L0 16L28 0L56 16L56 50L28 66L28 100" fill="none" stroke="#f1c95e" stroke-width="1.6"/>' +
    '<path d="M28 0L28 34L0 50L0 84L28 100L56 84L56 50L28 34" fill="none" stroke="#f1c95e" stroke-width="1.6"/>' +
    '</svg>',
)}")`

// Page banner: deep forest green with a honeycomb, the title and the BeeChef mark.
export function GeneratorHero() {
  return (
    <header className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#203427] via-[#2f4d34] to-[#4a6d42] px-6 pt-6 pb-18 text-[#fbfaf6] shadow-sm sm:px-9 sm:pt-8 sm:pb-22">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.16] [mask-image:linear-gradient(to_left,black_10%,transparent_80%)]"
        style={{ backgroundImage: HONEYCOMB, backgroundSize: '42px 73.5px' }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-12 h-64 w-64 rounded-full bg-[#e8b84a]/25 blur-3xl"
      />
      {/* Phones: the mark centred above the title. Wider screens: title left, mark right. */}
      <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:gap-6 sm:text-left">
        <h1 className="m-0 text-[clamp(30px,5vw,48px)] font-bold tracking-[-1.5px] text-[#fbfaf6]">
          Recipe Generator
        </h1>
        {/* The brand mark on a cream card, so it keeps its own colours on the green. */}
        <div className="order-first shrink-0 sm:order-last sm:mr-1">
          <div className="rounded-3xl bg-[#fbfaf6] px-6 pt-9 pb-3 shadow-[0_14px_30px_-12px_rgba(0,0,0,0.45)] ring-1 ring-white/40 transition-transform duration-300 sm:-rotate-2 sm:px-7 sm:pt-12 sm:pb-4 sm:hover:rotate-0">
            <BeeChefLogo className="text-[38px] sm:text-[46px]" />
          </div>
        </div>
      </div>
    </header>
  )
}

// One part of the request: a title and its controls, with space before the next part.
export function FormStep({ title, required = false, last = false, children }) {
  return (
    <div className={last ? '' : 'pb-7'}>
      <h2 className="m-0 text-base font-bold text-[#253b2d]">
        {title}
        {required && (
          <span aria-hidden="true" className="ml-1 text-[#b42318]">
            *
          </span>
        )}
      </h2>
      <div className="mt-3">{children}</div>
    </div>
  )
}

export function SectionLabel({ children }) {
  return (
    <p className="m-0 mb-2 text-[11px] font-bold tracking-wider text-[#81867c] uppercase">
      {children}
    </p>
  )
}

// A block that starts closed; the header says how many options inside are on.
export function CollapsibleSection({ id, title, icon: Icon, selectedCount, children }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="overflow-hidden rounded-2xl border border-[#e4e8de] bg-[#fbfaf6]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#f4f7f1]"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-[#253b2d]">
          {title}
          {Icon && <Icon aria-hidden="true" className="h-4 w-4 text-[#5f7a61]" />}
        </span>
        <span className="flex items-center gap-2">
          {selectedCount > 0 && (
            <span className="rounded-full bg-[#36583b] px-2 py-0.5 text-[11px] font-semibold text-white">
              {selectedCount} selected
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 text-[#5d6659] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>
      {open && (
        <div id={id} className="border-t border-[#eef1ea] bg-white px-3.5 py-3.5">
          {children}
        </div>
      )}
    </div>
  )
}

// A checkbox drawn as a pill that turns green when on; it fills its grid cell.
export function DietChip({ label, checked, onChange }) {
  return (
    <label className="block cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="flex h-full w-full items-center justify-center gap-1 rounded-full border text-center leading-tight border-[#dfe5d9] bg-white px-3 py-1.5 text-xs font-semibold text-[#4f5d50] transition-colors hover:bg-[#edf2e8] peer-checked:border-[#36583b] peer-checked:bg-[#36583b] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#36583b] peer-focus-visible:ring-offset-1 peer-disabled:cursor-not-allowed peer-disabled:opacity-60">
        {checked && <Check aria-hidden="true" className="h-3 w-3" strokeWidth={3} />}
        {label}
      </span>
    </label>
  )
}

// An on/off switch with its label on the left.
export function ToggleOption({ label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#e4e8de] bg-[#fbfaf6] px-3.5 py-3 transition-colors hover:bg-[#f4f7f1]">
      <span className="text-sm font-medium text-[#253b2d]">{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full bg-[#d4dccd] transition-colors peer-checked:bg-[#36583b] peer-focus-visible:ring-2 peer-focus-visible:ring-[#36583b] peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  )
}
