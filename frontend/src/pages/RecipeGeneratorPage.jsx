import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Heart, LoaderCircle, Sparkles } from 'lucide-react'
import {
  RECIPE_TAG_OPTIONS,
  addFavoriteMeal,
  deleteRecipe,
  fetchFavoriteRecipes,
  fetchRecipes,
  forkRecipe,
  generateRecipe,
  removeFavoriteMeal,
  updateRecipe,
} from '../api/recipes.js'
import { ModularRecipeCard } from '../components/recipes'
import HouseholdBar from '../components/house/HouseholdBar.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useHouseholds } from '../hooks/useHouseholds.js'
import { api } from '../services/api'

const initialsOf = (person) =>
  `${person.name?.charAt(0) ?? ''}${person.surname?.charAt(0) ?? ''}`.toUpperCase() ||
  person.user_name.charAt(0).toUpperCase()

function RecipeGeneratorPage() {
  const { user } = useAuth()
  const [prompt, setPrompt] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState('')

  const [viewMode, setViewMode] = useState('all') // 'all' | 'mine' | 'favorites'
  const [filterTags, setFilterTags] = useState([])
  const [matchAll, setMatchAll] = useState(false)

  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [pendingIds, setPendingIds] = useState(() => new Set())

  const {
    households,
    activeHousehold,
    loading: householdsLoading,
    error: householdsError,
    selectHousehold,
    updateHousehold,
    removeHousehold,
  } = useHouseholds()

  // Members of the active house. The result remembers which request it answers,
  // so a stale list is never shown for another house while the new one loads.
  const [membersRefresh, setMembersRefresh] = useState(0)
  const [membersResult, setMembersResult] = useState({ key: null, members: [], error: '' })
  // The selection is tied to the house it was made in, so switching house clears it.
  const [selection, setSelection] = useState({ householdId: null, ids: [] })

  const householdId = activeHousehold?.id ?? null
  const membersKey = householdId === null ? null : `${householdId}:${membersRefresh}`
  const membersLoading = membersKey !== null && membersResult.key !== membersKey
  const selectedMemberIds = selection.householdId === householdId ? selection.ids : []

  useEffect(() => {
    if (householdId === null) return undefined
    let ignore = false
    api
      .listHouseholdMembers(householdId)
      .then((members) => {
        if (!ignore) setMembersResult({ key: membersKey, members, error: '' })
      })
      .catch((err) => {
        if (ignore) return
        setMembersResult({
          key: membersKey,
          members: [],
          error: err?.message || 'Could not load the members.',
        })
      })
    return () => {
      ignore = true
    }
  }, [householdId, membersKey])

  const toggleMember = (userId) => {
    setSelection({
      householdId,
      ids: selectedMemberIds.includes(userId)
        ? selectedMemberIds.filter((id) => id !== userId)
        : [...selectedMemberIds, userId],
    })
  }

  useEffect(() => {
    let active = true
    const request =
      viewMode === 'favorites'
        ? fetchFavoriteRecipes()
        : fetchRecipes({
            tags: filterTags,
            matchAll,
            onlyMine: viewMode === 'mine',
          })

    request
      .then((data) => {
        if (!active) return
        setRecipes(Array.isArray(data) ? data : [])
        setListError('')
      })
      .catch((err) => {
        if (!active) return
        setListError(err?.message || 'Could not load recipes.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [viewMode, filterTags, matchAll])

  const toggleInList = (setter, value) => {
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value],
    )
  }

  const handleGenerate = async (event) => {
    event.preventDefault()
    if (!prompt.trim()) return
    setGenerating(true)
    setGenerateError('')
    try {
      const created = await generateRecipe({
        prompt: prompt.trim(),
        household_id: selectedMemberIds.length > 0 ? householdId : null,
        member_ids: selectedMemberIds,
        is_public: isPublic,
      })
      setPrompt('')
      if (created) {
        setRecipes((prev) => [created, ...prev])
      }
    } catch (err) {
      setGenerateError(err?.message || 'Recipe generation is unavailable right now.')
    } finally {
      setGenerating(false)
    }
  }

  const handleToggleFavorite = async (recipe) => {
    const id = recipe.meal_id
    setPendingIds((prev) => new Set(prev).add(`fav:${id}`))
    try {
      if (recipe.is_favorite) {
        await removeFavoriteMeal(id)
        setRecipes((prev) =>
          viewMode === 'favorites'
            ? prev.filter((item) => item.meal_id !== id)
            : prev.map((item) =>
                item.meal_id === id ? { ...item, is_favorite: false } : item,
              ),
        )
      } else {
        await addFavoriteMeal(id)
        setRecipes((prev) =>
          prev.map((item) =>
            item.meal_id === id ? { ...item, is_favorite: true } : item,
          ),
        )
      }
    } catch (err) {
      setListError(err?.message || 'Could not update favorite status.')
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.delete(`fav:${id}`)
        return next
      })
    }
  }

  const handleFork = async (recipe) => {
    const id = recipe.meal_id
    setPendingIds((prev) => new Set(prev).add(`fork:${id}`))
    try {
      const forked = await forkRecipe(id)
      if (forked) {
        setRecipes((prev) => [forked, ...prev])
      }
    } catch (err) {
      setListError(err?.message || 'Could not fork recipe.')
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.delete(`fork:${id}`)
        return next
      })
    }
  }

  const handleUpdate = async (mealId, payload) => {
    const updated = await updateRecipe(mealId, payload)
    setRecipes((prev) =>
      prev.map((item) => (item.meal_id === mealId ? updated : item)),
    )
  }

  const handleDelete = async (recipe) => {
    try {
      await deleteRecipe(recipe.meal_id)
      setRecipes((prev) => prev.filter((item) => item.meal_id !== recipe.meal_id))
    } catch (err) {
      setListError(err?.message || 'Could not delete recipe.')
    }
  }

  return (
    <section className="w-full space-y-8">
      <header>
        <h1 className="m-0 text-[clamp(32px,5vw,48px)] font-bold tracking-[-1.5px] text-[#253b2d]">
          Recipe Generator
        </h1>
        <p className="m-0 mt-1 text-sm text-[#636b5f]">
          Generate modular block-based recipes for your household, filter by tags, fork community dishes, and save favorites.
        </p>
      </header>

      <form
        onSubmit={handleGenerate}
        className="space-y-4 rounded-2xl border border-[#e4e8de] bg-white p-5 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#36583b]" aria-hidden="true" />
          <h2 className="m-0 text-base font-bold text-[#253b2d]">
            Generate Modular Recipe
          </h2>
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe what you want to cook (e.g., High-protein Mediterranean bowl with crispy chickpeas and lemon tahini dressing)..."
          aria-label="Recipe prompt"
          className="w-full rounded-xl border border-[#d8dfd2] bg-[#fbfaf6] px-3.5 py-2.5 text-sm text-[#253b2d] placeholder:text-[#7a8075] focus:border-[#36583b] focus:outline-none"
        />

        <div className="space-y-3">
          <div>
            <p className="m-0 text-xs font-semibold text-[#5d6659]">Cook for (optional)</p>
            <p className="m-0 mt-0.5 text-xs text-[#81867c]">
              Pick the people eating. Their allergies and ingredient preferences shape the
              recipe. Select no one for a recipe without preferences.
            </p>
          </div>

          {householdsLoading ? (
            <div className="flex py-2 text-[#52704d]">
              <LoaderCircle aria-label="Loading houses" size={20} className="animate-spin" />
            </div>
          ) : householdsError ? (
            <p role="alert" className="m-0 text-xs font-medium text-[#b42318]">
              {householdsError}
            </p>
          ) : !activeHousehold ? (
            <p className="m-0 text-xs text-[#697065]">
              You are not in a house yet.{' '}
              <Link to="/household" className="font-semibold text-[#36583b] underline">
                Create or join a house
              </Link>{' '}
              to cook for other people.
            </p>
          ) : (
            <>
              <HouseholdBar
                households={households}
                activeHousehold={activeHousehold}
                onSelect={selectHousehold}
                onUpdated={updateHousehold}
                onDeleted={removeHousehold}
                onMembersChanged={() => setMembersRefresh((current) => current + 1)}
                disabled={generating}
              />

              {membersLoading ? (
                <div className="flex py-2 text-[#52704d]">
                  <LoaderCircle aria-label="Loading members" size={20} className="animate-spin" />
                </div>
              ) : membersResult.error ? (
                <p role="alert" className="m-0 text-xs font-medium text-[#b42318]">
                  {membersResult.error}
                </p>
              ) : (
                <div role="group" aria-label="Household members" className="flex flex-wrap gap-2">
                  {membersResult.members.map((member) => {
                    const selected = selectedMemberIds.includes(member.user_id)
                    return (
                      <button
                        key={member.user_id}
                        type="button"
                        aria-pressed={selected}
                        disabled={generating}
                        onClick={() => toggleMember(member.user_id)}
                        className={`inline-flex items-center gap-2 rounded-xl border py-1.5 pl-1.5 pr-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          selected
                            ? 'border-[#36583b] bg-[#edf2e8]'
                            : 'border-[#d8dfd2] bg-[#fbfaf6] hover:bg-[#edf2e8]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f6ecc9] text-xs font-bold text-[#7a5d12]"
                        >
                          {initialsOf(member)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-[#253b2d]">
                            {member.name} {member.surname}
                          </span>
                          <span className="block truncate text-xs text-[#81867c]">
                            @{member.user_name}
                          </span>
                        </span>
                        {selected && (
                          <Check aria-hidden="true" size={16} className="shrink-0 text-[#36583b]" />
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {generateError && (
          <div
            role="alert"
            className="rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-3.5 py-2.5 text-xs font-medium text-[#b42318]"
          >
            {generateError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4f5d50]">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 accent-[#36583b]"
            />
            Make generated recipe public
          </label>

          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#36583b] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2a462e] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {generating ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{generating ? 'Generating...' : 'Generate Recipe'}</span>
          </button>
        </div>
      </form>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Recipe collections" className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All Recipes' },
              { id: 'mine', label: 'My Recipes' },
              { id: 'favorites', label: 'Favorites', icon: Heart },
            ].map((tab) => {
              const Icon = tab.icon
              const active = viewMode === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setLoading(true)
                    setViewMode(tab.id)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#36583b] bg-[#36583b] text-white'
                      : 'border-[#d8dfd2] bg-white text-[#4f5d50] hover:bg-[#edf2e8]'
                  }`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          {viewMode !== 'favorites' && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#4f5d50]">
              <input
                type="checkbox"
                checked={matchAll}
                onChange={(e) => {
                  setLoading(true)
                  setMatchAll(e.target.checked)
                }}
                className="h-4 w-4 accent-[#36583b]"
              />
              Match all selected tags
            </label>
          )}
        </div>

        {viewMode !== 'favorites' && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#e4e8de] bg-[#fbfaf6] p-3">
            <span className="mr-1 text-xs font-semibold text-[#5d6659]">
              Filter tags:
            </span>
            {RECIPE_TAG_OPTIONS.map((tag) => {
              const selected = filterTags.includes(tag.value)
              return (
                <button
                  key={tag.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setLoading(true)
                    toggleInList(setFilterTags, tag.value)
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[#36583b] bg-[#edf2e8] text-[#253b2d]'
                      : 'border-[#e2e8dc] bg-white text-[#5d6659] hover:bg-[#edf2e8]'
                  }`}
                >
                  {tag.label}
                </button>
              )
            })}
          </div>
        )}

        {listError && (
          <div
            role="alert"
            className="rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-4 py-3 text-xs font-medium text-[#b42318]"
          >
            {listError}
          </div>
        )}

        {loading ? (
          <div
            role="status"
            className="rounded-2xl border border-[#e6ebe1] bg-white py-12 text-center text-sm text-[#697065]"
          >
            Loading recipes...
          </div>
        ) : recipes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#dce3d5] bg-[#fbfaf6] px-4 py-10 text-center text-sm text-[#697065]">
            No recipes found for the current filter.
          </div>
        ) : (
          <div className="space-y-3">
            {recipes.map((recipe) => (
              <ModularRecipeCard
                key={recipe.meal_id}
                recipe={recipe}
                currentUserId={user?.id ?? null}
                favoritePending={pendingIds.has(`fav:${recipe.meal_id}`)}
                forkPending={pendingIds.has(`fork:${recipe.meal_id}`)}
                onToggleFavorite={handleToggleFavorite}
                onFork={handleFork}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default RecipeGeneratorPage