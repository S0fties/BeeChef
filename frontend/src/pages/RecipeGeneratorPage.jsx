import { useEffect, useState } from 'react'
import { useActiveHousehold } from '../context/HouseHoldContext.js'
import {
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  GitFork,
  Heart,
  History,
  LoaderCircle,
  Minus,
  Plus,
  PlusCircle,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import {
  COOKING_TIME_OPTIONS,
  DIET_FILTER_OPTIONS,
  DIET_FILTERS_SHOWN,
  MEAL_FILTER_OPTIONS,
  RECIPE_TAG_OPTIONS,
  addFavoriteMeal,
  approveRecipe,
  createPersonalRecipe,
  deleteRecipe,
  deleteRecipePhoto,
  fetchFavoriteRecipes,
  fetchPersonalRecipes,
  fetchRecipes,
  forkRecipe,
  rejectRecipe,
  removeFavoriteMeal,
  updateRecipe,
  uploadRecipePhoto,
} from '../api/recipes.js'
import {
  DeductionSummary,
  PersonalRecipeForm,
  RecipeCard,
  RecipeEditor,
} from '../components/recipes'
import { approvalStatusOf, toRecipeCardData } from '../utils/recipeAdapter.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useRecipeGeneration } from '../context/recipeGeneration.js'
import { api } from '../services/api'

const MIN_SERVINGS = 1
const MAX_SERVINGS = 12

// "In progress" holds suggestions waiting for approve / reject; personal recipes stay
// separate so creating one never implies that it has been cooked.
const TABS = [
  { id: 'progress', label: 'In progress', icon: Clock },
  { id: 'history', label: 'Recipe history', icon: History },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'personal', label: 'My recipes', icon: BookOpen },
]

const EMPTY_TEXT = {
  progress: 'No suggestions waiting. Generate recipes above to get new meal ideas.',
  history: 'No cooked meals yet. Recipes you approve appear here.',
  favorites: 'No favorites yet. Tap the heart on a recipe to save it.',
  personal: 'No personal recipes yet. Add one to keep it on your profile or share it with your household.',
}

const initialsOf = (person) =>
  `${person.name?.charAt(0) ?? ''}${person.surname?.charAt(0) ?? ''}`.toUpperCase() ||
  person.user_name.charAt(0).toUpperCase()

const toggleValue = (list, value) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value]

function SectionLabel({ children }) {
  return <p className="m-0 mb-2 text-xs font-semibold text-[#81867c]">{children}</p>
}

function CheckOption({ label, checked, onChange, hint }) {
  return (
    <label className="flex items-start gap-2 text-sm text-[#253b2d]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#36583b]"
      />
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-[#81867c]">{hint}</span>}
      </span>
    </label>
  )
}

function RecipeGeneratorPage() {
  const { user } = useAuth()

  // The generation itself lives above the routes, so it keeps running (and its result
  // is kept) while the user is on another page.
  const {
    running: generating,
    result: generation,
    lastRequest,
    start: startGeneration,
    markSeen,
  } = useRecipeGeneration()

  // Generation form (UI-05). Coming back to the page shows the last request's options.
  const [diets, setDiets] = useState(() => lastRequest?.diets ?? [])
  const [showAllDiets, setShowAllDiets] = useState(false)
  // Collapsed, the list keeps the first few diets plus any other diet that is ticked,
  // so a choice never disappears from view.
  const visibleDiets = showAllDiets
    ? DIET_FILTER_OPTIONS
    : DIET_FILTER_OPTIONS.filter(
        (option, index) => index < DIET_FILTERS_SHOWN || diets.includes(option.value),
      )
  const hiddenDietCount = DIET_FILTER_OPTIONS.length - visibleDiets.length
  const [mealTypes, setMealTypes] = useState(() => lastRequest?.meal_types ?? [])
  // AI may suggest a few items to buy
  const [allowMissing, setAllowMissing] = useState(
    () => lastRequest?.allow_missing_ingredients ?? false,
  )
  const [allowMissingAppliances, setAllowMissingAppliances] = useState(
    () => lastRequest?.allow_missing_appliances ?? false,
  )
  const [servings, setServings] = useState(() => lastRequest?.servings ?? 2)
  // '' = any time
  const [cookingTime, setCookingTime] = useState(() =>
    lastRequest?.max_prep_minutes ? String(lastRequest.max_prep_minutes) : '',
  )

  // Collections
  const [viewMode, setViewMode] = useState('progress') // 'progress' | 'history' | 'favorites' | 'personal'
  const [filterTags, setFilterTags] = useState([])
  const [matchAll, setMatchAll] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [notice, setNotice] = useState(null) // { text, result? } after approve / reject / fork
  const [pendingIds, setPendingIds] = useState(() => new Set())
  const [photoErrors, setPhotoErrors] = useState({})
  const [editingId, setEditingId] = useState(null) // recipe being edited before cooking
  const [personalFormOpen, setPersonalFormOpen] = useState(false)
  const [personalEditingId, setPersonalEditingId] = useState(null)

const { activeHousehold, setSwitchLocked } = useActiveHousehold()

  // Members of the active house. The result remembers which request it answers,
  // so a stale list is never shown for another house while the new one loads.
  // eslint-disable-next-line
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

  useEffect(() => {
    setSwitchLocked(generating)
    return () => setSwitchLocked(false)
  }, [generating, setSwitchLocked])

  const toggleMember = (userId) => {
    setSelection({ householdId, ids: toggleValue(selectedMemberIds, userId) })
  }

  useEffect(() => {
    let active = true
    let request
    if (viewMode === 'favorites') {
      request = fetchFavoriteRecipes()
    } else if (viewMode === 'personal') {
      request = fetchPersonalRecipes(householdId)
    } else if (viewMode === 'history') {
      request = fetchRecipes({ tags: filterTags, matchAll, onlyMine: true, statuses: ['approved'] })
    } else {
      request = fetchRecipes({
        onlyMine: true,
        excludePersonal: true,
        statuses: ['suggested'],
      })
    }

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
  }, [viewMode, filterTags, matchAll, reloadKey, householdId])

  const showTab = (tab) => {
    if (tab === viewMode) return
    setLoading(true)
    setEditingId(null)
    setPersonalFormOpen(false)
    setPersonalEditingId(null)
    setViewMode(tab)
  }

  const openPersonalForm = () => {
    if (viewMode !== 'personal') showTab('personal')
    setPersonalEditingId(null)
    setPersonalFormOpen(true)
  }

  // The user's own suggestions in this house that nobody approved or rejected yet.
  // The backend replaces them on the next generation ("Regenerate").
  const isOpenSuggestion = (recipe) =>
    recipe.status === 'suggested' &&
    recipe.suggestion_group_id != null &&
    recipe.user_id === user?.id &&
    recipe.household_id === householdId
  const hasOpenSuggestions = viewMode === 'progress' && recipes.some(isOpenSuggestion)

  // Asks the AI for different meals made from the active household's storage.
  // The request keeps going if the user leaves the page.
  const handleGenerate = (event) => {
    event.preventDefault()
    if (householdId === null || generating) return
    startGeneration(
      {
        household_id: householdId,
        member_ids: selectedMemberIds,
        diets,
        meal_types: mealTypes,
        allow_missing_ingredients: allowMissing,
        allow_missing_appliances: allowMissingAppliances,
        servings,
        max_prep_minutes: cookingTime ? Number(cookingTime) : null,
      },
      { replaced: hasOpenSuggestions },
    )
  }

  // A generation finished (maybe while the user was on another page): its suggestions
  // are in "In progress", so show that tab, freshly loaded. Done during render, once
  // per result, as React recommends for state that follows a changed value.
  const [handledGenerationId, setHandledGenerationId] = useState(null)
  if (generation && !generation.seen && generation.id !== handledGenerationId) {
    setHandledGenerationId(generation.id)
    if (!generation.error && generation.suggestions.length > 0) {
      setNotice(null)
      setEditingId(null)
      setLoading(true)
      setViewMode('progress')
      setReloadKey((current) => current + 1)
    }
  }
  // The page has shown it: the navigation dot and the toast on other pages go away.
  useEffect(() => {
    if (generation && !generation.seen) markSeen()
  }, [generation, markSeen])

  const generateError = generation?.error ?? ''
  const generateInfo =
    generation && !generation.error && generation.suggestions.length > 0
      ? (generation.replaced
          ? 'New ideas! Your previous suggestions were replaced. '
          : 'Here are some meal ideas in “In progress”. ') +
        'Open one to see the details, then approve the one you want to cook or reject ' +
        'the ones you do not want.'
      : ''

  const markPending = (key, on) =>
    setPendingIds((prev) => {
      const next = new Set(prev)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })

  // Runs one card action while marking it pending (e.g. "approve:<id>").
  const runPending = async (key, action, fallbackMessage) => {
    markPending(key, true)
    try {
      await action()
    } catch (err) {
      setListError(err?.message || fallbackMessage)
    } finally {
      markPending(key, false)
    }
  }

  const removeFromList = (ids) => {
    const gone = new Set(ids)
    setRecipes((prev) => prev.filter((item) => !gone.has(item.meal_id)))
    if (editingId !== null && gone.has(editingId)) setEditingId(null)
    if (personalEditingId !== null && gone.has(personalEditingId)) {
      setPersonalEditingId(null)
      setPersonalFormOpen(false)
    }
  }

  // Swap in a recipe returned by approve / reject / edit.
  const replaceInList = (updated) => {
    setRecipes((prev) =>
      prev.map((item) => (item.meal_id === updated.meal_id ? updated : item)),
    )
  }

  const handleToggleFavorite = (recipe) =>
    runPending(
      `fav:${recipe.meal_id}`,
      async () => {
        const id = recipe.meal_id
        if (recipe.is_favorite) {
          await removeFavoriteMeal(id)
          if (viewMode === 'favorites') removeFromList([id])
          else replaceInList({ ...recipe, is_favorite: false })
        } else {
          await addFavoriteMeal(id)
          replaceInList({ ...recipe, is_favorite: true })
        }
      },
      'Could not update favorite status.',
    )

  // "Cook again": a fresh, editable copy of a cooked recipe goes to "In progress".
  const handleFork = (recipe) =>
    runPending(
      `fork:${recipe.meal_id}`,
      async () => {
        const forked = await forkRecipe(recipe.meal_id)
        setNotice({ text: `A copy of “${recipe.title}” is waiting in “In progress”.` })
        if (forked && viewMode === 'progress') setRecipes((prev) => [forked, ...prev])
      },
      'Could not copy the recipe.',
    )

  const handleApprove = (recipe) =>
    runPending(
      `approve:${recipe.meal_id}`,
      async () => {
        const result = await approveRecipe(recipe.meal_id)
        // The other meals suggested together were deleted by the backend.
        const notChosen = result.not_chosen_ids ?? []
        if (viewMode === 'progress') {
          removeFromList([recipe.meal_id, ...notChosen]) // it moved to "Recipe history"
        } else {
          replaceInList(result.recipe)
          removeFromList(notChosen)
        }
        setNotice({
          text: result.already_processed
            ? `“${recipe.title}” was already approved.`
            : `“${recipe.title}” was approved and moved to “Recipe history”.`,
          result,
        })
        if (editingId === recipe.meal_id) setEditingId(null)
      },
      'Could not approve the recipe. Your inventory was not changed.',
    )

  const handleReject = (recipe) =>
    runPending(
      `reject:${recipe.meal_id}`,
      async () => {
        const updated = await rejectRecipe(recipe.meal_id)
        if (viewMode === 'progress') removeFromList([recipe.meal_id])
        else replaceInList(updated)
        setNotice({ text: `“${recipe.title}” was rejected. Your inventory was not changed.` })
        if (editingId === recipe.meal_id) setEditingId(null)
      },
      'Could not reject the recipe.',
    )

  const handleDelete = (recipe) =>
    runPending(
      `delete:${recipe.meal_id}`,
      async () => {
        await deleteRecipe(recipe.meal_id)
        removeFromList([recipe.meal_id])
      },
      'Could not delete recipe.',
    )

  const handleUploadPhoto = async (recipe, file) => {
    const id = recipe.meal_id
    const key = `photo:${id}`
    setPhotoErrors((prev) => ({ ...prev, [id]: '' }))
    setPendingIds((prev) => new Set(prev).add(key))
    try {
      const updated = await uploadRecipePhoto(id, file)
      replaceInList(updated)
    } catch (err) {
      setPhotoErrors((prev) => ({
        ...prev,
        [id]: err?.message || 'Could not upload recipe photo.',
      }))
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }

  const handleDeletePhoto = async (recipe) => {
    const id = recipe.meal_id
    const key = `photo:${id}`
    setPhotoErrors((prev) => ({ ...prev, [id]: '' }))
    setPendingIds((prev) => new Set(prev).add(key))
    try {
      const updated = await deleteRecipePhoto(id)
      replaceInList(updated)
    } catch (err) {
      setPhotoErrors((prev) => ({
        ...prev,
        [id]: err?.message || 'Could not remove recipe photo.',
      }))
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }

  const noHousehold = householdId === null

  return (
    <section className="w-full space-y-8">
      <header>
        <h1 className="m-0 text-[clamp(32px,5vw,48px)] font-bold tracking-[-1.5px] text-[#253b2d]">
          Recipe Generator
        </h1>
      </header>

      <form
        onSubmit={handleGenerate}
        aria-label="Recipe request"
        className="rounded-2xl border border-[#e4e8de] bg-white p-5 shadow-2xs"
      >
        <fieldset disabled={generating} className="m-0 min-w-0 space-y-5 border-0 p-0">

          {activeHousehold && (
            <div>
              <SectionLabel>Cook for (uses their saved dietary preferences and allergies)</SectionLabel>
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
            </div>
          )}

          <div className="space-y-4 border-t border-[#eef1ea] pt-4">
            <div role="group" aria-label="Diet shortcuts">
              <SectionLabel>Diet shortcuts</SectionLabel>
              <div id="diet-shortcut-list" className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
                {visibleDiets.map((option) => (
                  <CheckOption
                    key={option.value}
                    label={option.label}
                    checked={diets.includes(option.value)}
                    onChange={() => setDiets((prev) => toggleValue(prev, option.value))}
                  />
                ))}
              </div>
              {(showAllDiets || hiddenDietCount > 0) && (
                <button
                  type="button"
                  aria-expanded={showAllDiets}
                  aria-controls="diet-shortcut-list"
                  onClick={() => setShowAllDiets((open) => !open)}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
                >
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 transition-transform ${showAllDiets ? 'rotate-180' : ''}`}
                  />
                  {showAllDiets ? 'Show less' : 'Show more'}
                </button>
              )}
            </div>

            <div role="group" aria-label="Meal shortcuts">
              <SectionLabel>Meal shortcuts</SectionLabel>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
                {MEAL_FILTER_OPTIONS.map((option) => (
                  <CheckOption
                    key={option.value}
                    label={option.label}
                    checked={mealTypes.includes(option.value)}
                    onChange={() => setMealTypes((prev) => toggleValue(prev, option.value))}
                  />
                ))}
              </div>
            </div>

            <div role="group" aria-label="Inventory constraints">
              <SectionLabel>Inventory constraints</SectionLabel>
              <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                <CheckOption
                  label="Ignore missing ingredients"
                  hint="Allow a few ingredients you would need to buy. They are marked “Missing”."
                  checked={allowMissing}
                  onChange={setAllowMissing}
                />
                <CheckOption
                  label="Ignore missing appliances"
                  hint="Allow recipes that need an appliance you don’t have."
                  checked={allowMissingAppliances}
                  onChange={setAllowMissingAppliances}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <SectionLabel>Servings</SectionLabel>
                <div className="flex items-stretch overflow-hidden rounded-xl border border-[#d8dfd2] bg-[#fbfaf6]">
                  <button
                    type="button"
                    aria-label="Fewer servings"
                    disabled={servings <= MIN_SERVINGS}
                    onClick={() => setServings((n) => Math.max(MIN_SERVINGS, n - 1))}
                    className="px-3 text-[#4f5d50] hover:bg-[#edf2e8] disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <output
                    aria-label="Servings"
                    className="flex-1 border-x border-[#d8dfd2] py-2 text-center text-sm font-semibold text-[#253b2d]"
                  >
                    {servings}
                  </output>
                  <button
                    type="button"
                    aria-label="More servings"
                    disabled={servings >= MAX_SERVINGS}
                    onClick={() => setServings((n) => Math.min(MAX_SERVINGS, n + 1))}
                    className="px-3 text-[#4f5d50] hover:bg-[#edf2e8] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-[#81867c]">Cooking time</span>
                <select
                  value={cookingTime}
                  onChange={(e) => setCookingTime(e.target.value)}
                  className="w-full rounded-xl border border-[#d8dfd2] bg-[#fbfaf6] px-3 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none"
                >
                  {COOKING_TIME_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {generateError && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-3.5 py-2.5 text-xs font-medium text-[#b42318]"
            >
              {generateError}
            </div>
          )}

          {generateInfo && (
            <div
              role="status"
              className="rounded-xl border border-[#dce4d5] bg-[#f4f7f0] px-3.5 py-2.5 text-xs font-medium text-[#253b2d]"
            >
              {generateInfo}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="submit"
              disabled={generating || noHousehold}
              title={noHousehold ? 'Join or create a house first: meals come from its storage.' : undefined}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e8b84a] px-4 py-2.5 text-sm font-semibold text-[#253b2d] transition-colors hover:bg-[#dcaa38] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generating ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : hasOpenSuggestions ? (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {generating
                  ? 'Thinking of meals… you can use other pages meanwhile'
                  : hasOpenSuggestions
                    ? 'Regenerate recipes'
                    : 'Generate recipes'}
              </span>
            </button>
          </div>
        </fieldset>
      </form>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Recipe collections" className="flex flex-wrap gap-2">
            {TABS.map((tab) => {
              const Icon = tab.icon
              const active = viewMode === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => showTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#36583b] bg-[#36583b] text-white'
                      : 'border-[#d8dfd2] bg-white text-[#4f5d50] hover:bg-[#edf2e8]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          {viewMode === 'personal' && (
            <button
              type="button"
              onClick={openPersonalForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e8b84a] px-3.5 py-1.5 text-xs font-semibold text-[#253b2d] transition-colors hover:bg-[#dcaa38]"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Add recipe
            </button>
          )}

          {viewMode === 'history' && (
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

        {viewMode === 'history' && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#e4e8de] bg-[#fbfaf6] p-3">
            <span className="mr-1 text-xs font-semibold text-[#5d6659]">Filter tags:</span>
            {RECIPE_TAG_OPTIONS.map((tag) => {
              const selected = filterTags.includes(tag.value)
              return (
                <button
                  key={tag.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setLoading(true)
                    setFilterTags((prev) => toggleValue(prev, tag.value))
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

        {notice && (
          <div className="space-y-2">
            <div
              role="status"
              className="flex items-start justify-between gap-3 rounded-xl border border-[#dce4d5] bg-[#f4f7f0] px-4 py-2.5 text-xs font-medium text-[#253b2d]"
            >
              <span>{notice.text}</span>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setNotice(null)}
                className="text-[#697065] hover:text-[#253b2d]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {notice.result && <DeductionSummary result={notice.result} />}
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

        {viewMode === 'personal' && personalFormOpen && (
          <PersonalRecipeForm
            key={personalEditingId ?? 'new'}
            recipe={recipes.find((recipe) => recipe.meal_id === personalEditingId) ?? null}
            householdId={householdId}
            householdName={activeHousehold?.name ?? ''}
            onCancel={() => {
              setPersonalFormOpen(false)
              setPersonalEditingId(null)
            }}
            onSave={async (payload) => {
              if (personalEditingId) {
                replaceInList(await updateRecipe(personalEditingId, payload))
                setNotice({ text: 'Your personal recipe was updated.' })
              } else {
                const created = await createPersonalRecipe(payload)
                setRecipes((current) => [created, ...current])
                setLoading(true)
                setReloadKey((current) => current + 1)
                setNotice({ text: 'Your recipe was saved to My recipes.' })
              }
              setPersonalFormOpen(false)
              setPersonalEditingId(null)
            }}
          />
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
            {viewMode === 'history' && filterTags.length > 0
              ? 'No cooked meals match these tags.'
              : EMPTY_TEXT[viewMode]}
          </div>
        ) : (
          <div className="space-y-3">
            {recipes.map((recipe) => {
              const id = recipe.meal_id
              const isOwner = user?.id != null && recipe.user_id === user.id
              const pending = (recipe.status ?? 'suggested') === 'suggested'
              const canDecide =
                pending && recipe.household_id != null && !recipe.is_personal
              const cooked = recipe.status === 'approved'
              const forking = pendingIds.has(`fork:${id}`)
              return (
                <div key={id} className="space-y-2">
                  <RecipeCard
                    recipe={toRecipeCardData(recipe)}
                    isFavorite={Boolean(recipe.is_favorite)}
                    favoritePending={pendingIds.has(`fav:${id}`)}
                    onToggleFavorite={() => handleToggleFavorite(recipe)}
                    approvalStatus={approvalStatusOf(recipe)}
                    approving={pendingIds.has(`approve:${id}`)}
                    rejecting={pendingIds.has(`reject:${id}`)}
                    onApprove={canDecide ? () => handleApprove(recipe) : undefined}
                    onReject={canDecide ? () => handleReject(recipe) : undefined}
                    onEdit={
                      isOwner && recipe.is_personal && viewMode === 'personal'
                        ? () => {
                            setPersonalEditingId(id)
                            setPersonalFormOpen(true)
                          }
                        : isOwner && pending
                          ? () => setEditingId(id)
                          : undefined
                    }
                    // A suggestion waiting for a decision is turned down with Reject
                    // (the AI then avoids it), so it gets no Remove button.
                    onDelete={isOwner && !canDecide ? () => handleDelete(recipe) : undefined}
                    onUploadPhoto={
                      isOwner ? (file) => handleUploadPhoto(recipe, file) : undefined
                    }
                    onDeletePhoto={
                      isOwner ? () => handleDeletePhoto(recipe) : undefined
                    }
                    photoUploading={pendingIds.has(`photo:${id}`)}
                    photoError={photoErrors[id] || ''}
                    actions={
                      cooked && (recipe.is_public || isOwner)
                        ? [
                            {
                              key: 'fork',
                              label: forking ? 'Copying…' : 'Cook again',
                              ariaLabel: `Cook ${recipe.title} again`,
                              icon: GitFork,
                              disabled: forking,
                              onClick: () => handleFork(recipe),
                            },
                          ]
                        : []
                    }
                  />
                  {editingId === id && !recipe.is_personal && (
                    <RecipeEditor
                      recipe={recipe}
                      onCancel={() => setEditingId(null)}
                      onSave={async (payload) => {
                        replaceInList(await updateRecipe(id, payload))
                        setEditingId(null)
                      }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

export default RecipeGeneratorPage
