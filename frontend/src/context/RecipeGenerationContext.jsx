import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { generateRecipe } from '../api/recipes.js'
import { RecipeGenerationContext } from './recipeGeneration.js'

// Keeps a recipe generation running while the user moves to other pages.
//
// The Recipe Generator page only starts the request; its progress and result live
// here, above the routes, so leaving the page does not lose the "Thinking…" state,
// the result, or an error. It is reset on logout because the layout unmounts.

export function RecipeGenerationProvider({ children }) {
  const [running, setRunning] = useState(false)
  // The last finished generation: { id, suggestions, error, replaced, seen }.
  // "seen" turns true once the Recipe Generator page has shown it.
  const [result, setResult] = useState(null)
  // The options of the last request, so the form shows them again on return.
  const [lastRequest, setLastRequest] = useState(null)
  const runningRef = useRef(false)
  const mountedRef = useRef(true)
  const nextId = useRef(1)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const start = useCallback(async (payload, { replaced = false } = {}) => {
    if (runningRef.current) return // one generation at a time
    runningRef.current = true
    setRunning(true)
    setResult(null)
    setLastRequest(payload)
    let outcome
    try {
      const created = await generateRecipe(payload)
      const suggestions = Array.isArray(created) ? created : created ? [created] : []
      outcome = { suggestions, error: '', replaced }
    } catch (err) {
      outcome = {
        suggestions: [],
        error: err?.message || 'Recipe generation is unavailable right now.',
        replaced,
      }
    } finally {
      runningRef.current = false
    }
    if (!mountedRef.current) return
    setResult({ id: nextId.current++, seen: false, ...outcome })
    setRunning(false)
  }, [])

  const markSeen = useCallback(() => {
    setResult((current) => (current && !current.seen ? { ...current, seen: true } : current))
  }, [])

  const value = useMemo(
    () => ({ running, result, lastRequest, start, markSeen }),
    [running, result, lastRequest, start, markSeen],
  )

  return (
    <RecipeGenerationContext.Provider value={value}>{children}</RecipeGenerationContext.Provider>
  )
}
