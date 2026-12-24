import { useEffect, useState } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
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
  SlidersHorizontal,
  Sparkles,
  Timer,
  Users,
  X,
} from 'lucide-react'
import {
  COOKING_TIME_OPTIONS,
  DIET_FILTER_OPTIONS,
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
import MealTypePicker from '../components/recipes/MealTypePicker.jsx'
import {
  CollapsibleSection,
  DietChip,
  FormStep,
  GeneratorHero,
  SectionLabel,
  ToggleOption,
} from '../components/recipes/GeneratorFormParts.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useRecipeGeneration } from '../context/recipeGeneration.js'
import { api } from '../services/api'

// Same spring as the meal cards, so everything below them moves in step.
const LAYOUT_SPRING = { type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }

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

// "Surprise me" leaves the kind of meal to the AI (no meal-type filter).
const SURPRISE_MEAL = 'surprise'


// The meal type chosen last time; an older request without one was a surprise.
const initialMealType = (request) => {
  if (!request) return ''
  return request.meal_types?.[0] ?? SURPRISE_MEAL
}

const toggleValue = (list, value) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value]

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
  // Required: a meal type, or "Surprise me".
  const [mealType, setMealType] = useState(() => initialMealType(lastRequest))
  const [mealTypeError, setMealTypeError] = useState(false)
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
  const [editingId, setEditingId] = useState(null) // recipe open in the RecipeEditor
  const [personalFormOpen, setPersonalFormOpen] = useState(false)
  const [personalEditingId, setPersonalEditingId] = useState(null)

  const { activeHousehold, loading: householdsLoading, setSwitchLocked } = useActiveHousehold()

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
  // The form keeps its place but stays invisible until the first member list is there;
  // otherwise "Cook for" would push the meal types down while the user reaches for them.
  const formReady = !householdsLoading && (membersKey === null || membersResult.key !== null)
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
    if (!mealType) {
      setMealTypeError(true)
      return
    }
    startGeneration({
      household_id: householdId,
      member_ids: selectedMemberIds,
      diets,
      meal_types: mealType === SURPRISE_MEAL ? [] : [mealType],
      allow_missing_ingredients: allowMissing,
      allow_missing_appliances: allowMissingAppliances,
      servings,
      max_prep_minutes: cookingTime ? Number(cookingTime) : null,
    })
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

  // Save the editor. The photo goes first: it is the part that can be refused (moderation),
  // and then the editor stays open with the other changes still unsaved.
  const handleSaveEdit = async (recipe, payload, photo) => {
    const id = recipe.meal_id
    if (photo) replaceInList(await uploadRecipePhoto(id, photo))
    else if (photo === null) replaceInList(await deleteRecipePhoto(id))
    replaceInList(await updateRecipe(id, payload))
    setEditingId(null)
  }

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

  const EmptyIcon = TABS.find((tab) => tab.id === viewMode)?.icon ?? Sparkles

  return (
    <section className="w-full space-y-10">
      <div>
        <GeneratorHero />

        <form
          onSubmit={handleGenerate}
          aria-label="Recipe request"
          className="relative mx-2 -mt-12 rounded-3xl border border-[#e4e8de] bg-white p-5 shadow-[0_18px_45px_-20px_rgba(37,59,45,0.35)] sm:mx-5 sm:p-7"
        >
          {!formReady && (
            <div className="absolute inset-x-0 top-16 flex justify-center text-[#52704d]">
              <LoaderCircle aria-label="Loading the form" size={26} className="animate-spin" />
            </div>
          )}
          <fieldset
            disabled={generating}
            className="m-0 min-w-0 border-0 p-0"
            style={formReady ? undefined : { visibility: 'hidden' }}
          >
            {/* One layout group: when the meal cards fold or unfold, the parts below glide. */}
            <LayoutGroup>
            {activeHousehold && (
              <FormStep title="Cook for">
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
                          className={`inline-flex items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                            selected
                              ? 'border-[#36583b] bg-[#36583b] text-white shadow-sm'
                              : 'border-[#dfe5d9] bg-white text-[#253b2d] hover:-translate-y-0.5 hover:border-[#cfdac8] hover:shadow-sm'
                          }`}
                        >
                          <span className="relative">
                            <UserAvatar
                              userId={member.user_id}
                              userName={member.user_name}
                              hasPhoto={member.has_photo}
                              className={`h-9 w-9 rounded-full ring-2 ${selected ? 'ring-[#f6d77a]' : 'ring-[#edf2e8]'}`}
                            />
                            {selected && (
                              <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#f6d77a] text-[#253b2d] ring-2 ring-[#36583b]">
                                <Check aria-hidden="true" className="h-2.5 w-2.5" strokeWidth={3.5} />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 truncate text-sm font-semibold">
                            {member.user_name}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </FormStep>
            )}

            <FormStep title="What are you in the mood for?" required>
              <MealTypePicker
                value={mealType}
                surpriseValue={SURPRISE_MEAL}
                invalid={mealTypeError}
                errorId="meal-type-error"
                onChange={(value) => {
                  setMealType(value)
                  setMealTypeError(false)
                }}
              />
              {mealTypeError && (
                <p id="meal-type-error" role="alert" className="m-0 mt-2 text-xs font-medium text-[#b42318]">
                  Choose a meal type, or “Surprise me”, to generate recipes.
                </p>
              )}
            </FormStep>

            <motion.div layout={formReady ? 'position' : false} transition={LAYOUT_SPRING}>
            <FormStep title="Fine-tune" last>
              <div className="space-y-5">
                <CollapsibleSection
                  id="diet-section"
                  title="Diets"
                  icon={SlidersHorizontal}
                  selectedCount={diets.length}
                >
                  <div
                    role="group"
                    aria-label="Diet shortcuts"
                    className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
                  >
                    {DIET_FILTER_OPTIONS.map((option) => (
                      <DietChip
                        key={option.value}
                        label={option.label}
                        checked={diets.includes(option.value)}
                        onChange={() => setDiets((prev) => toggleValue(prev, option.value))}
                      />
                    ))}
                  </div>
                </CollapsibleSection>

                <div role="group" aria-label="Inventory constraints">
                  <SectionLabel>Inventory constraints</SectionLabel>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <ToggleOption
                      label="Ignore missing ingredients"
                      checked={allowMissing}
                      onChange={setAllowMissing}
                    />
                    <ToggleOption
                      label="Ignore missing appliances"
                      checked={allowMissingAppliances}
                      onChange={setAllowMissingAppliances}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <SectionLabel>Servings</SectionLabel>
                    <div className="flex items-center gap-2 rounded-2xl border border-[#e4e8de] bg-[#fbfaf6] p-1.5">
                      <button
                        type="button"
                        aria-label="Fewer servings"
                        disabled={servings <= MIN_SERVINGS}
                        onClick={() => setServings((n) => Math.max(MIN_SERVINGS, n - 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#36583b] shadow-sm ring-1 ring-[#e4e8de] transition-colors hover:bg-[#edf2e8] disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span className="flex flex-1 items-center justify-center gap-2 text-[#253b2d]">
                        <Users className="h-4 w-4 text-[#5f7a61]" aria-hidden="true" />
                        <output aria-label="Servings" className="text-base font-bold">
                          {servings}
                        </output>
                      </span>
                      <button
                        type="button"
                        aria-label="More servings"
                        disabled={servings >= MAX_SERVINGS}
                        onClick={() => setServings((n) => Math.min(MAX_SERVINGS, n + 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#36583b] shadow-sm ring-1 ring-[#e4e8de] transition-colors hover:bg-[#edf2e8] disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <label className="block">
                    <span className="mb-2 block text-[11px] font-bold tracking-wider text-[#81867c] uppercase">
                      Cooking time
                    </span>
                    <span className="relative block">
                      <Timer
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5f7a61]"
                      />
                      <select
                        value={cookingTime}
                        onChange={(e) => setCookingTime(e.target.value)}
                        className="h-[50px] w-full appearance-none rounded-2xl border border-[#e4e8de] bg-[#fbfaf6] pr-10 pl-10 text-sm font-semibold text-[#253b2d] focus:border-[#36583b] focus:outline-none"
                      >
                        {COOKING_TIME_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#5d6659]"
                      />
                    </span>
                  </label>
                </div>
              </div>
            </FormStep>
            </motion.div>

            <motion.div
              layout="position"
              transition={LAYOUT_SPRING}
              className="mt-7 space-y-3 rounded-2xl bg-linear-to-br from-[#f6f8f3] to-[#fbf6e6] p-4 sm:p-5">
              {generateError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-3.5 py-2.5 text-xs font-medium text-[#b42318]"
                >
                  {generateError}
                </div>
              )}

              <button
                type="submit"
                disabled={generating || noHousehold}
                title={noHousehold ? 'Join or create a house first: meals come from its storage.' : undefined}
                className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-linear-to-r from-[#e8b84a] via-[#f3cd68] to-[#e2a93a] px-5 py-3.5 text-base font-bold text-[#253b2d] shadow-[0_10px_24px_-10px_rgba(200,140,30,0.9)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-10px_rgba(200,140,30,0.95)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/4 -skew-x-12 bg-white/35 transition-transform duration-700 group-hover:translate-x-[520%]"
                />
                {generating ? (
                  <LoaderCircle className="relative h-5 w-5 animate-spin" aria-hidden="true" />
                ) : hasOpenSuggestions ? (
                  <RefreshCw className="relative h-5 w-5" aria-hidden="true" />
                ) : (
                  <Sparkles className="relative h-5 w-5" aria-hidden="true" />
                )}
                <span className="relative">
                  {generating
                    ? 'Thinking of meals… you can use other pages meanwhile'
                    : hasOpenSuggestions
                      ? 'Regenerate recipes'
                      : 'Generate recipes'}
                </span>
              </button>
            </motion.div>
            </LayoutGroup>
          </fieldset>
        </form>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="m-0 text-2xl font-bold tracking-[-0.5px] text-[#253b2d]">Your recipes</h2>

          {viewMode === 'personal' && (
            <button
              type="button"
              onClick={openPersonalForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#36583b] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#2a462e]"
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

        <div
          role="tablist"
          aria-label="Recipe collections"
          className="flex gap-1 overflow-x-auto rounded-2xl border border-[#dfe5d9] bg-[#f4f7f1] p-1"
        >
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
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all sm:text-sm ${
                  active
                    ? 'bg-white text-[#253b2d] shadow-sm ring-1 ring-[#e4e8de]'
                    : 'text-[#5d6659] hover:bg-white/60 hover:text-[#253b2d]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? 'text-[#c8901f]' : 'text-[#81867c]'}`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </button>
            )
          })}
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
            className="flex items-center justify-center gap-2 rounded-3xl border border-[#e6ebe1] bg-white py-12 text-sm text-[#697065]"
          >
            <LoaderCircle className="h-4 w-4 animate-spin text-[#36583b]" aria-hidden="true" />
            Loading recipes...
          </div>
        ) : recipes.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-[#dce3d5] bg-[#fbfaf6] px-6 py-12 text-center">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 rotate-3 items-center justify-center rounded-2xl bg-linear-to-br from-[#fdf3c8] to-[#f6dc8f] text-[#8c6a00] shadow-sm"
            >
              <EmptyIcon className="h-6 w-6" />
            </span>
            <p className="m-0 max-w-sm text-sm text-[#697065]">
              {viewMode === 'history' && filterTags.length > 0
                ? 'No cooked meals match these tags.'
                : EMPTY_TEXT[viewMode]}
            </p>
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
              const inPersonalTab = viewMode === 'personal'
              // "In progress" shows a photo only on "Cook again" copies, which, unlike
              // AI suggestions, belong to no suggestion batch.
              const hidePhoto = viewMode === 'progress' && recipe.suggestion_group_id != null
              const forking = pendingIds.has(`fork:${id}`)
              return (
                <div key={id} className="space-y-2">
                  <RecipeCard
                    recipe={toRecipeCardData(hidePhoto ? { ...recipe, image_url: null } : recipe)}
                    hideEmptyCover={!inPersonalTab && (hidePhoto || !recipe.image_url)}
                    isFavorite={Boolean(recipe.is_favorite)}
                    favoritePending={pendingIds.has(`fav:${id}`)}
                    onToggleFavorite={() => handleToggleFavorite(recipe)}
                    approvalStatus={approvalStatusOf(recipe)}
                    approving={pendingIds.has(`approve:${id}`)}
                    rejecting={pendingIds.has(`reject:${id}`)}
                    onApprove={canDecide ? () => handleApprove(recipe) : undefined}
                    onReject={canDecide ? () => handleReject(recipe) : undefined}
                    onEdit={
                      isOwner && inPersonalTab
                        ? () => {
                            setPersonalEditingId(id)
                            setPersonalFormOpen(true)
                          }
                        : isOwner
                          ? () => setEditingId(id)
                          : undefined
                    }
                    // A suggestion waiting for a decision is turned down with Reject
                    // (the AI then avoids it), so it gets no Remove button.
                    onDelete={isOwner && !canDecide ? () => handleDelete(recipe) : undefined}
                    // Elsewhere the photo is changed in the editor.
                    onUploadPhoto={
                      isOwner && inPersonalTab ? (file) => handleUploadPhoto(recipe, file) : undefined
                    }
                    onDeletePhoto={
                      isOwner && inPersonalTab ? () => handleDeletePhoto(recipe) : undefined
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
                  {editingId === id && !inPersonalTab && (
                    <RecipeEditor
                      recipe={recipe}
                      onCancel={() => setEditingId(null)}
                      heading={viewMode === 'progress' ? undefined : 'Edit recipe'}
                      withPhoto={viewMode !== 'progress'}
                      onSave={(payload, photo) => handleSaveEdit(recipe, payload, photo)}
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
