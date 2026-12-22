import { useEffect, useRef, useState } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import {
  Beef,
  CakeSlice,
  Check,
  CookingPot,
  Croissant,
  Dices,
  Droplets,
  EggFried,
  Feather,
  LayoutGrid,
  Popcorn,
  Salad,
  Soup,
  UtensilsCrossed,
  Wheat,
} from 'lucide-react'
import { MEAL_FILTER_OPTIONS } from '../../api/recipes.js'
import { IngredientToss, Steam } from './KitchenEffects.jsx'

// Each meal type gets its own icon, a soft tint and a one-line description.
const MEAL_STYLES = {
  meat: { Icon: Beef, tint: 'bg-[#fbe3df] text-[#a2412f]', glow: '#f4b8ac', line: 'Hearty dishes built around meat' },
  stew: { Icon: CookingPot, tint: 'bg-[#f8e6d2] text-[#96561d]', glow: '#efc79c', line: 'Slow-cooked and comforting' },
  soup: { Icon: Soup, tint: 'bg-[#fdefd0] text-[#94650b]', glow: '#f5d58a', line: 'A warm bowl of soup' },
  bread_pastry: { Icon: Croissant, tint: 'bg-[#f6ead8] text-[#8a5a24]', glow: '#e9c99b', line: 'Fresh from the oven' },
  dessert: { Icon: CakeSlice, tint: 'bg-[#fae1ea] text-[#a3385f]', glow: '#f2b3c8', line: 'Something sweet to finish' },
  breakfast: { Icon: EggFried, tint: 'bg-[#fdf3c8] text-[#8c6a00]', glow: '#f5e08a', line: 'A great start to the day' },
  light: { Icon: Feather, tint: 'bg-[#e3f1f0] text-[#2b6f6a]', glow: '#a9d6d1', line: 'Light, but still filling' },
  salad: { Icon: Salad, tint: 'bg-[#e4f1dc] text-[#3f7231]', glow: '#b3d9a0', line: 'Crisp and fresh' },
  snack: { Icon: Popcorn, tint: 'bg-[#fdebd6] text-[#a1561b]', glow: '#f3c591', line: 'A little something in between' },
  olive_oil: { Icon: Droplets, tint: 'bg-[#edf0d4] text-[#626b16]', glow: '#d3db94', line: 'Vegetables cooked in olive oil' },
  pasta_rice: { Icon: Wheat, tint: 'bg-[#f5edd5] text-[#7d6420]', glow: '#e3d09a', line: 'Pasta, pilaf and grains' },
  side_dish: { Icon: UtensilsCrossed, tint: 'bg-[#e6ecf3] text-[#3d5978]', glow: '#b3c6dc', line: 'Sides and mezes to share' },
}
const DEFAULT_STYLE = { Icon: UtensilsCrossed, tint: 'bg-[#edf2e8] text-[#36583b]', glow: '#c5d6bd', line: '' }

const SPRING = { type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }

// Cards that leave are spun a little; a fixed pattern keeps renders stable.
const spinFor = (index) => ((index * 47) % 41) - 20

// The radio itself is hidden; the card next to it shows the checked and focused states.
const CARD_BASE =
  'relative flex h-full flex-col items-center justify-center gap-2 rounded-2xl border-2 px-2 py-3 text-center transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[#36583b] peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-60'

function CheckBadge() {
  return (
    <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#36583b] text-white shadow-sm">
      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
    </span>
  )
}

// The chosen meal, shown big once the grid has folded into it.
function ChosenCard({ option, onReopen, reopenRef, burstKey }) {
  const { Icon, tint, glow, line } = option.surprise
    ? { Icon: Dices, tint: 'bg-white/85 text-[#7a5d12]', glow: '#fff3c4', line: 'The chef picks something fun' }
    : (MEAL_STYLES[option.value] ?? DEFAULT_STYLE)

  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ opacity: { duration: 0.3, delay: 0.12 } }}
      className="relative flex min-h-36 items-center gap-4 px-5 pt-12 pb-5 sm:gap-6 sm:p-6"
    >
      {/* a large faded copy of the icon in the corner, clipped to the card (the effects are not) */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
        <Icon
          className={`absolute -right-4 -bottom-6 h-36 w-36 -rotate-12 ${
            option.surprise ? 'text-white/35' : 'text-[#253b2d]/[0.05]'
          }`}
        />
      </span>
      <span className="relative shrink-0">
        {/* Steam rises off every dish; "Surprise me" tosses ingredients out of the pan.
            Replays on every pick (burstKey), not when the page opens with a choice made. */}
        {burstKey > 0 && (
          <span key={burstKey}>{option.surprise ? <IngredientToss /> : <Steam />}</span>
        )}
        <motion.span
          aria-hidden="true"
          className="absolute inset-0 rounded-full"
          style={{ background: glow }}
          animate={{ scale: [1, 1.45, 1], opacity: [0.55, 0, 0.55] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.span
          className={`relative flex h-16 w-16 items-center justify-center rounded-full shadow-sm sm:h-20 sm:w-20 ${tint}`}
          // "Surprise me" rolls its dice two full turns before settling.
          initial={{ scale: 0.4, rotate: option.surprise ? -720 : -40 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={
            option.surprise
              ? { type: 'spring', stiffness: 70, damping: 13, delay: 0.1 }
              : { type: 'spring', stiffness: 300, damping: 14, delay: 0.15 }
          }
        >
          <Icon className="h-8 w-8 sm:h-10 sm:w-10" aria-hidden="true" />
        </motion.span>
      </span>
      <span className="relative min-w-0 flex-1 sm:pr-24">
        <motion.span
          className="block text-[11px] font-bold tracking-wider text-[#36583b]/70 uppercase"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
        >
          You picked
        </motion.span>
        <motion.span
          className={`block text-2xl leading-tight font-bold sm:text-3xl ${
            option.surprise ? 'text-[#3d2f08]' : 'text-[#253b2d]'
          }`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
        >
          {option.label}
        </motion.span>
        {line && (
          <motion.span
            className={`mt-1 block text-sm ${option.surprise ? 'text-[#6b5313]' : 'text-[#5d6659]'}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.34 }}
          >
            {line}
          </motion.span>
        )}
      </span>
      <motion.button
        ref={reopenRef}
        type="button"
        onClick={onReopen}
        aria-label="Change meal type"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 20, delay: 0.3 }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#36583b] shadow-sm ring-1 ring-[#dfe5d9] backdrop-blur hover:bg-white"
      >
        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
        Change
      </motion.button>
    </motion.div>
  )
}

/**
 * Required meal-type choice. As a grid of picture cards, with a featured "Surprise me"
 * card that leaves the kind of meal to the AI. Clicking a card folds the grid into one
 * big card for the choice; "Change" breaks it apart into the grid again.
 *
 * Every card stays mounted with framer-motion's `layout`, so folding and unfolding is
 * one continuous animation: the other cards fly into (and back out of) the big card.
 */
function MealTypePicker({ value, onChange, surpriseValue, invalid, errorId }) {
  const options = [
    { value: surpriseValue, label: 'Surprise me', surprise: true },
    ...MEAL_FILTER_OPTIONS,
  ]
  // Opens as a grid unless a choice is already made (e.g. coming back to the page).
  const [open, setOpen] = useState(() => !value)
  const [burstKey, setBurstKey] = useState(0)
  // A pick closes the grid only when it comes from a mouse or touch press, so moving
  // through the cards with the arrow keys never closes the grid under the user.
  const pointerPick = useRef(false)
  const reopenRef = useRef(null)
  const radioRefs = useRef({})
  const focusAfter = useRef(null) // 'reopen' | 'radio'

  const chosenIndex = options.findIndex((option) => option.value === value)
  const folded = !open && chosenIndex !== -1

  // Keep keyboard focus on something visible after the grid folds or unfolds.
  useEffect(() => {
    const target = focusAfter.current
    focusAfter.current = null
    if (target === 'reopen') reopenRef.current?.focus({ preventScroll: true })
    if (target === 'radio') radioRefs.current[value]?.focus({ preventScroll: true })
  }, [folded, value])

  const fold = () => {
    focusAfter.current = 'reopen'
    setBurstKey((key) => key + 1)
    setOpen(false)
  }

  const pick = (next) => {
    onChange(next)
    if (pointerPick.current) {
      pointerPick.current = false
      fold()
    }
  }

  const reopen = () => {
    focusAfter.current = 'radio'
    setOpen(true)
  }

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        layout
        transition={SPRING}
        role={folded ? 'group' : 'radiogroup'}
        aria-label="Meal type"
        aria-required={folded ? undefined : 'true'}
        aria-invalid={folded ? undefined : invalid}
        aria-describedby={invalid && !folded ? errorId : undefined}
        className={
          folded
            ? 'relative'
            : `grid grid-cols-3 gap-2.5 rounded-2xl sm:grid-cols-4 lg:grid-cols-7 ${
                invalid ? 'p-1.5 ring-2 ring-[#f5c2c0]' : ''
              }`
        }
      >
        {options.map((option, index) => {
          const checked = value === option.value
          const isChosenBig = folded && index === chosenIndex
          const hidden = folded && !isChosenBig
          // Cards near the chosen one move first, so the fold ripples outwards from it.
          const distance = chosenIndex === -1 ? index : Math.abs(index - chosenIndex)
          const { Icon, tint } = option.surprise
            ? { Icon: Dices }
            : (MEAL_STYLES[option.value] ?? DEFAULT_STYLE)

          let slotClass
          if (isChosenBig) {
            slotClass = `relative z-10 block rounded-3xl border-2 border-[#36583b] shadow-[0_16px_40px_-18px_rgba(37,59,45,0.55)] ${
              option.surprise ? 'bg-linear-to-br from-[#fbe7a6] via-[#f1c95e] to-[#e2a93a]' : 'bg-white'
            }`
          } else if (hidden) {
            // Gathered, small and invisible, behind the middle of the big card.
            slotClass = 'pointer-events-none absolute top-1/2 left-1/2 z-0 -mt-7 -ml-7 h-14 w-14'
          } else {
            slotClass = option.surprise ? 'col-span-3 sm:col-span-2 sm:row-span-2 lg:col-span-1' : ''
          }

          return (
            <motion.div
              key={option.value}
              layout
              inert={hidden || undefined}
              aria-hidden={hidden || undefined}
              className={slotClass}
              initial={false}
              animate={
                hidden
                  ? { opacity: 0, scale: 0.35, rotate: spinFor(index), filter: 'blur(6px)' }
                  : { opacity: 1, scale: 1, rotate: 0, filter: 'blur(0px)' }
              }
              transition={{
                layout: { ...SPRING, delay: folded ? distance * 0.025 : 0.06 + distance * 0.04 },
                opacity: folded
                  ? { duration: 0.32, delay: 0.05 + distance * 0.025 }
                  : { duration: 0.25, delay: 0.06 + distance * 0.04 },
                scale: { ...SPRING, delay: folded ? distance * 0.025 : 0.06 + distance * 0.04 },
                rotate: { ...SPRING, delay: folded ? distance * 0.025 : 0.06 + distance * 0.04 },
                filter: { duration: 0.3, delay: folded ? distance * 0.025 : 0.06 + distance * 0.04 },
              }}
            >
              {isChosenBig ? (
                <ChosenCard
                  option={option}
                  onReopen={reopen}
                  reopenRef={reopenRef}
                  burstKey={burstKey}
                />
              ) : (
                <motion.label
                  layout
                  className="group block h-full cursor-pointer"
                  onPointerDown={() => {
                    pointerPick.current = true
                  }}
                >
                  <input
                    ref={(node) => {
                      radioRefs.current[option.value] = node
                    }}
                    type="radio"
                    name="meal-type"
                    value={option.value}
                    checked={checked}
                    onChange={() => pick(option.value)}
                    onKeyDown={(event) => {
                      pointerPick.current = false
                      // Enter confirms the card (and would otherwise submit the form).
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        if (!checked) onChange(option.value)
                        fold()
                      }
                    }}
                    className="peer sr-only"
                  />
                  {option.surprise ? (
                    <span
                      className={`${CARD_BASE} min-h-24 overflow-hidden bg-linear-to-br from-[#fbe7a6] via-[#f1c95e] to-[#e2a93a] ${
                        checked ? 'border-[#36583b] shadow-md' : 'border-transparent shadow-sm group-hover:shadow-md'
                      }`}
                    >
                      <span aria-hidden="true" className="absolute -top-6 -left-6 h-20 w-20 rounded-full bg-white/30" />
                      <span aria-hidden="true" className="absolute -right-4 -bottom-8 h-24 w-24 rounded-full bg-white/20" />
                      <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white/80 text-[#7a5d12] shadow-sm transition-transform duration-300 group-hover:rotate-12">
                        <Dices className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span className="relative">
                        <span className="block text-sm font-bold text-[#3d2f08]">Surprise me</span>
                        <span className="block text-[11px] font-medium text-[#6b5313]">Let the chef pick</span>
                      </span>
                      {checked && <CheckBadge />}
                    </span>
                  ) : (
                    <span
                      className={`${CARD_BASE} ${
                        checked
                          ? 'border-[#36583b] bg-[#f3f7ef] shadow-sm'
                          : 'border-[#e8ece3] bg-white group-hover:border-[#cfdac8] group-hover:shadow-sm'
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110 ${tint}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-xs leading-tight font-semibold text-[#253b2d]">
                        {option.label}
                      </span>
                      {checked && <CheckBadge />}
                    </span>
                  )}
                </motion.label>
              )}
            </motion.div>
          )
        })}
      </motion.div>
    </MotionConfig>
  )
}

export default MealTypePicker
