import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Loader2 } from 'lucide-react'
import {
  DIET_TYPES,
  fetchDiets,
  addDiet,
  deleteDiet,
} from '../api/diet.js'

const DIET_DESCRIPTIONS = {
  1: 'No animal products, including meat, fish, eggs and dairy.',
  2: 'Vegetables, whole grains, olive oil and fish, with little red meat.',
  3: 'Limits fats and oils, especially saturated fat.',
  4: 'Gets most energy from foods like grains, fruit and starchy vegetables.',
  5: 'Very low in carbs and high in fat.',
  6: 'Meat, fish, vegetables, fruit and nuts, without grains, legumes or dairy.',
  7: 'Excludes gluten, found in wheat, barley and rye.',
  8: 'Excludes milk and foods made from it, like cheese and yogurt.',
  9: 'No meat or fish, but usually includes eggs and dairy.',
  10: 'Puts extra protein into meals and snacks.',
  11: 'Vegetarian eating plus fish and seafood.',
  12: 'Mostly vegetarian, with meat or fish now and then.',
  13: 'Cuts back on bread, pasta, sugar and other carbs.',
  14: 'A 30-day plan without added sugar, alcohol, grains, legumes or dairy.',
  15: 'Focuses on minimally processed foods.',
  16: 'Designed to lower blood pressure, with less salt and more produce.',
  17: 'Favors vegetables, fruit, fish and nuts over processed foods.',
  18: 'Temporarily limits certain carbs that can upset digestion.',
}

function DietPage() {
  const [diets, setDiets] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(() => new Set())
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    fetchDiets()
      .then((data) => {
        if (!active) return
        setDiets(data)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Could not load diets')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  // Retry runs from a click handler, so setting state here is fine.
  const handleRetry = () => {
    setLoading(true)
    setError('')
    setReloadKey((key) => key + 1)
  }

  // Runs one request while marking its box as busy.
  const runInstant = useCallback(async (key, action) => {
    setPending((prev) => new Set(prev).add(key))
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message || 'Could not update your diets')
    } finally {
      setPending((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }, [])

  // Selected box: DELETE by record id. Unselected box: POST the diet type.
  const handleToggle = (dietType) => {
    const existing = diets.find((d) => d.diet_type === dietType)
    runInstant(dietType, async () => {
      if (existing) {
        await deleteDiet(existing.id)
        setDiets((prev) => prev.filter((d) => d.id !== existing.id))
      } else {
        const created = await addDiet(dietType)
        setDiets((prev) => [...prev, created])
      }
    })
  }

  const selected = new Set(diets?.map((d) => d.diet_type))

  return (
    <section className="w-full space-y-6">
      <div>
        <Link
          to="/profile"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#36583b] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to profile
        </Link>
        <h1 className="text-2xl font-bold text-[#243d28]">Your diets</h1>
        <p className="text-sm text-[#697065]">
          Choose diets suitable for your lifestyle.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="sticky top-2 z-10 rounded-2xl border border-[#f5c2c0] bg-[#fdf2f2] px-4 py-3 text-sm font-medium text-[#b42318]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="rounded-2xl border border-[#e6ebe1] bg-white py-14 text-center text-sm text-[#697065]"
        >
          Loading preferences...
        </div>
      ) : !diets ? (
        <button
          type="button"
          onClick={handleRetry}
          className="rounded-xl border border-[#d8dfd2] bg-white px-4 py-2 text-sm font-semibold text-[#36583b] hover:bg-[#f2f5ee]"
        >
          Try again
        </button>
      ) : (
        <ul className="flex flex-col gap-3">
          {DIET_TYPES.map(({ value, label }) => {
            const isSelected = selected.has(value)
            const isPending = pending.has(value)

            return (
              <li key={value}>
                <button
                  type="button"
                  onClick={() => handleToggle(value)}
                  disabled={isPending}
                  aria-pressed={isSelected}
                  aria-busy={isPending}
                  className={`flex w-full touch-manipulation items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b] disabled:cursor-wait disabled:opacity-60 ${
                    isSelected
                      ? 'border-[#36583b] bg-[#36583b] text-white [@media(hover:hover)]:hover:bg-[#2c4830]'
                      : 'border-[#cfdcc8] bg-[#f2f5ee] text-[#243d28] [@media(hover:hover)]:hover:border-[#36583b] [@media(hover:hover)]:hover:bg-[#e6eee0]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block">{label}</span>
                    <span
                      className={`mt-1 block text-xs font-normal leading-relaxed ${
                        isSelected ? 'text-[#dbe5d6]' : 'text-[#697065]'
                      }`}
                    >
                      {DIET_DESCRIPTIONS[value]}
                    </span>
                  </span>
                  {isPending ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" />
                  ) : isSelected ? (
                    <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default DietPage