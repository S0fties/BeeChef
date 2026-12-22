// High-contrast serif like the brand artwork; falls back to Georgia where Bodoni/Didot are missing.
const SERIF = '"Bodoni 72", Didot, "Bodoni MT", "Playfair Display", Georgia, "Times New Roman", serif'

// The little chef bee that flies off the "a", drawn at 48 × 48.
function ChefBee() {
  return (
    <g>
      {/* wings */}
      <ellipse cx="11" cy="26" rx="6.5" ry="8.5" transform="rotate(-28 11 26)" fill="#e8f1f2" stroke="#253b2d" strokeWidth="1.6" />
      <ellipse cx="37" cy="26" rx="6.5" ry="8.5" transform="rotate(28 37 26)" fill="#e8f1f2" stroke="#253b2d" strokeWidth="1.6" />
      {/* body with stripes */}
      <clipPath id="beechef-bee-body">
        <circle cx="24" cy="31" r="12.5" />
      </clipPath>
      <circle cx="24" cy="31" r="12.5" fill="#f2c443" />
      <g clipPath="url(#beechef-bee-body)" fill="#253b2d">
        <rect x="8" y="35" width="32" height="3.2" />
        <rect x="8" y="40.5" width="32" height="3" />
      </g>
      <circle cx="24" cy="31" r="12.5" fill="none" stroke="#253b2d" strokeWidth="1.8" />
      {/* face */}
      <circle cx="19.5" cy="28.5" r="1.7" fill="#253b2d" />
      <circle cx="28.5" cy="28.5" r="1.7" fill="#253b2d" />
      <circle cx="16.8" cy="31.6" r="1.6" fill="#f0a08c" opacity="0.8" />
      <circle cx="31.2" cy="31.6" r="1.6" fill="#f0a08c" opacity="0.8" />
      <path d="M21.2 31.6 q2.8 2.6 5.6 0" fill="none" stroke="#253b2d" strokeWidth="1.5" strokeLinecap="round" />
      {/* chef hat */}
      <path
        d="M16.5 19.5 v-4.2 a4.6 4.6 0 0 1 2.6-8.1 a5.6 5.6 0 0 1 9.8 0 a4.6 4.6 0 0 1 2.6 8.1 v4.2 z"
        fill="#ffffff"
        stroke="#253b2d"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M16.5 16.4 h15" stroke="#253b2d" strokeWidth="1.3" />
    </g>
  )
}

/**
 * The BeeChef word mark: "Bee" with its second "e" struck out and an "a" written
 * above it ("Be a Chef"), with a chef bee flying off the "a".
 *
 * Sizes are in em, so set the size with a font-size class (e.g. text-5xl).
 */
function BeeChefLogo({ className = '' }) {
  return (
    <span
      role="img"
      aria-label="BeeChef"
      className={`relative inline-flex items-baseline leading-none font-bold tracking-[-0.02em] text-[#253b2d] ${className}`}
      style={{ fontFamily: SERIF }}
    >
      <span aria-hidden="true">Be</span>
      <span aria-hidden="true" className="relative text-[#aab0a6]">
        e
        {/* the honey strike through the second "e" */}
        <span className="absolute top-[0.52em] -left-[0.12em] h-[0.075em] w-[0.95em] origin-left -rotate-[14deg] rounded-full bg-[#c9a646]" />
        {/* the "a" written above it */}
        <span
          className="absolute -top-[0.62em] left-1/2 -translate-x-1/2 text-[0.62em] font-semibold text-[#c8901f] italic"
          style={{ fontFamily: SERIF }}
        >
          a
        </span>
        {/* dotted flight path and the chef bee */}
        <svg
          viewBox="0 0 80 52"
          className="absolute -top-[1.02em] left-[0.5em] h-[0.85em] w-[1.31em] overflow-visible"
        >
          <g fill="#c8901f">
            <circle cx="3" cy="44" r="2" />
            <circle cx="11" cy="42" r="2" />
            <circle cx="19" cy="39" r="2" />
            <circle cx="27" cy="35" r="2" />
          </g>
          <g transform="translate(32 0)">
            <ChefBee />
          </g>
        </svg>
      </span>
      <span aria-hidden="true">Chef</span>
    </span>
  )
}

export default BeeChefLogo
