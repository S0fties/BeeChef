import { motion } from 'framer-motion'
import { Carrot, Cherry, Citrus, Croissant, Drumstick, Egg, Fish, Grape, Pizza } from 'lucide-react'

// Kitchen-themed effects that play around the chosen meal's icon: steam rising off
// the dish, or (for "Surprise me") ingredients tossed out of the pan.
// `onLight` means the steam sits on a pale card.

// Curling wisps of steam rising from the top of the icon.
export function Steam({ onLight = true }) {
  const color = onLight ? '#9fb19e' : '#ffffff'
  const wisps = [
    { x: 16, delay: 0.25, height: 1 },
    { x: 30, delay: 0.05, height: 1.15 },
    { x: 44, delay: 0.4, height: 0.95 },
  ]
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 60 80"
      className="pointer-events-none absolute -top-[86px] left-1/2 -ml-[30px] h-20 w-[60px] overflow-visible"
    >
      {wisps.map(({ x, delay, height }) => (
        <motion.path
          key={x}
          d={`M${x} 78 C ${x - 9} 64, ${x + 9} 52, ${x} 40 S ${x - 9} 16, ${x} ${78 - 74 * height}`}
          fill="none"
          stroke={color}
          strokeWidth="3.2"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0, y: 14 }}
          animate={{ pathLength: [0, 1, 1], opacity: [0, 0.85, 0], y: [14, -4, -20] }}
          transition={{ duration: 1.9, delay, ease: 'easeOut', repeat: 1, repeatDelay: 0.15 }}
        />
      ))}
    </svg>
  )
}

// "Surprise me": ingredients tossed out of the pan. Each one flips up in an arc,
// spinning, then falls back down and fades, like food flipped in a skillet.
const TOSSED = [
  { Icon: Carrot, color: '#e0712b' },
  { Icon: Cherry, color: '#c0314a' },
  { Icon: Fish, color: '#3d7ea6' },
  { Icon: Egg, color: '#b08a2e' },
  { Icon: Citrus, color: '#d9a400' },
  { Icon: Drumstick, color: '#a2582f' },
  { Icon: Grape, color: '#7a4fa0' },
  { Icon: Croissant, color: '#b97a2c' },
  { Icon: Pizza, color: '#c4472d' },
]

export function IngredientToss() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-20">
      {TOSSED.map(({ Icon, color }, i) => {
        // The icon sits at the card's left edge, so most throws land to the right,
        // across the card; a few go a little to the left.
        const dx = -40 + ((i * 67) % 330)
        const side = dx < 0 ? -1 : 1
        const peak = 80 + ((i * 29) % 60)
        const fall = 55 + ((i * 13) % 45)
        const spin = side * (240 + ((i * 53) % 260))
        const duration = 1.55 + (i % 3) * 0.15
        const delay = 0.28 + i * 0.06
        return (
          <motion.span
            key={i}
            className="absolute -mt-[13px] -ml-[13px] flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white shadow-md ring-1 ring-black/5"
            style={{ color }}
            initial={{ x: 0, y: 0, scale: 0.2, rotate: 0, opacity: 0 }}
            animate={{
              x: [0, dx * 0.55, dx],
              y: [0, -peak, fall],
              rotate: [0, spin],
              scale: [0.2, 1.1, 0.8],
              opacity: [0, 1, 1, 0],
            }}
            transition={{
              x: { duration, delay, ease: 'linear' },
              // fast up, slowing at the top, then speeding up on the way down
              y: { duration, delay, times: [0, 0.42, 1], ease: ['easeOut', 'easeIn'] },
              rotate: { duration, delay, ease: 'easeOut' },
              scale: { duration, delay, times: [0, 0.3, 1] },
              opacity: { duration, delay, times: [0, 0.12, 0.78, 1] },
            }}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={2.4} />
          </motion.span>
        )
      })}
    </span>
  )
}
