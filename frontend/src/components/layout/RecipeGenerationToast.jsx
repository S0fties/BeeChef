import { Link, useLocation } from 'react-router-dom'
import { CircleAlert, Sparkles, X } from 'lucide-react'
import { useRecipeGeneration } from '../../context/recipeGeneration.js'

// Tells the user, on any other page, that the recipe generation they started finished.
// On the Recipe Generator page itself the page shows the result, so nothing is shown here.
function RecipeGenerationToast() {
  const { result, markSeen } = useRecipeGeneration()
  const { pathname } = useLocation()

  if (!result || result.seen || pathname === '/recipes') return null

  const failed = Boolean(result.error)
  const count = result.suggestions.length
  const message = failed
    ? 'Recipe generation failed.'
    : `${count} new recipe ${count === 1 ? 'idea is' : 'ideas are'} ready.`

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-[96px] z-20 mx-auto flex w-[calc(100%-32px)] max-w-[420px] items-center gap-3 rounded-2xl border border-[#dce4d5] bg-white px-4 py-3 shadow-lg"
    >
      {failed ? (
        <CircleAlert className="h-5 w-5 shrink-0 text-[#b42318]" aria-hidden="true" />
      ) : (
        <Sparkles className="h-5 w-5 shrink-0 text-[#36583b]" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 text-sm font-medium text-[#253b2d]">{message}</span>
      <Link
        to="/recipes"
        className="rounded-xl bg-[#36583b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2a462e]"
      >
        {failed ? 'Details' : 'View'}
      </Link>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={markSeen}
        className="text-[#697065] hover:text-[#253b2d]"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}

export default RecipeGenerationToast
