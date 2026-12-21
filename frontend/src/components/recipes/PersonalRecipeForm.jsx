import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { COMMON_UNITS } from '../../api/inventory.js'
import { RECIPE_TAG_OPTIONS } from '../../api/recipes.js'
import { useCatalogItems } from '../../hooks/useCatalogItems.js'
import IngredientSearchInput from './IngredientSearchInput.jsx'

const ACTIONS = [
  'chop',
  'slice',
  'dice',
  'mix',
  'stir',
  'saute',
  'pan_fry',
  'boil',
  'simmer',
  'bake',
  'roast',
  'grill',
  'serve',
  'assemble',
]

// Tags shown before "Show more"; the first ones are the common diet tags.
const TAGS_SHOWN = 6

const fieldClass =
  'w-full rounded-lg border border-[#d8dfd2] bg-[#fafbf8] px-3 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none'
const buttonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50'

const emptyIngredient = () => ({ item_id: null, name: '', quantity: '', unit: '', legacy: false })
// A new step starts without an action, so an untouched step can be told apart and skipped.
const emptyStep = () => ({ action: '', target_ingredients: [], instruction_text: '' })

const actionLabel = (action) => {
  const text = action.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const listNames = (names) => {
  const lower = names.map((name) => name.toLowerCase())
  if (lower.length <= 1) return lower.join('')
  return `${lower.slice(0, -1).join(', ')} and ${lower.at(-1)}`
}

/**
 * The sentence saved for a step whose instruction was left empty, built from
 * its action and ingredients (e.g. "Chop onion and tomato."). The backend
 * requires instruction text, but typing it for every step is optional.
 */
function describeStep(step) {
  const ingredients = listNames(step.target_ingredients)
  if (step.action) {
    return ingredients ? `${actionLabel(step.action)} ${ingredients}.` : `${actionLabel(step.action)}.`
  }
  return ingredients ? `Use ${ingredients}.` : ''
}

const isEmptyStep = (step) =>
  !step.action && !step.instruction_text.trim() && step.target_ingredients.length === 0

function initialValues(recipe) {
  if (!recipe) {
    return {
      title: '',
      total_prep_minutes: '',
      servings: 2,
      tags: [],
      is_household_shared: false,
      ingredients: [emptyIngredient()],
      required_appliances: [],
      steps: [emptyStep()],
    }
  }

  return {
    title: recipe.title ?? '',
    total_prep_minutes: recipe.total_prep_minutes ?? '',
    servings: recipe.servings ?? 2,
    tags: recipe.tags ?? [],
    is_household_shared: Boolean(recipe.is_household_shared),
    ingredients: (recipe.ingredients ?? []).map((ingredient) => ({
      ...ingredient,
      quantity: ingredient.quantity ?? '',
      unit: ingredient.unit ?? '',
      // Older recipes may hold ingredients that are not in the catalog; they are kept as they are.
      legacy: ingredient.item_id == null && Boolean(ingredient.name),
    })),
    required_appliances: recipe.required_appliances ?? [],
    steps: (recipe.blocks ?? []).flatMap((block) =>
      (block.steps ?? []).map((step) => ({
        ...step,
        target_ingredients: step.target_ingredients ?? [],
      })),
    ),
  }
}

function PersonalRecipeForm({
  recipe = null,
  householdId = null,
  householdName = '',
  onSave,
  onCancel,
}) {
  const formId = useId()
  const [values, setValues] = useState(() => initialValues(recipe))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showAllTags, setShowAllTags] = useState(false)
  // Collapsed, the list keeps the first few tags plus any other tag that is ticked,
  // so a choice never disappears from view (same as the generator's diet shortcuts).
  const visibleTags = showAllTags
    ? RECIPE_TAG_OPTIONS
    : RECIPE_TAG_OPTIONS.filter(
        (tag, index) => index < TAGS_SHOWN || values.tags.includes(tag.value),
      )
  const hiddenTagCount = RECIPE_TAG_OPTIONS.length - visibleTags.length
  // Field to focus after the next render, e.g. the search box of a row just added.
  const pendingFocusId = useRef(null)
  const { items: catalogItems, loading: catalogLoading, error: catalogError } = useCatalogItems()
  const ingredientItems = catalogItems.filter((item) => item.item_type === 'ingredient')
  const applianceItems = catalogItems.filter((item) => item.item_type === 'appliance')
  const ingredientItemsById = new Map(ingredientItems.map((item) => [item.id, item]))
  const isLinked = (ingredient) =>
    ingredientItemsById.has(ingredient.item_id) || ingredient.legacy
  // Only picked ingredients can be attached to steps, not half-typed searches.
  const selectedIngredientNames = [
    ...new Set(
      values.ingredients
        .filter(isLinked)
        .map((ingredient) => ingredient.name.trim())
        .filter(Boolean),
    ),
  ]

  const ingredientFieldId = (index) => `${formId}-ingredient-${index}`
  const quantityFieldId = (index) => `${formId}-quantity-${index}`

  useEffect(() => {
    if (!pendingFocusId.current) return
    document.getElementById(pendingFocusId.current)?.focus()
    pendingFocusId.current = null
  })

  const update = (key, value) => setValues((current) => ({ ...current, [key]: value }))
  const updateIngredient = (index, patch) =>
    setValues((current) => ({
      ...current,
      ingredients: current.ingredients.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    }))
  const updateStep = (index, patch) =>
    setValues((current) => ({
      ...current,
      steps: current.steps.map((step, stepIndex) =>
        stepIndex === index ? { ...step, ...patch } : step,
      ),
    }))
  const toggleStepIngredient = (index, name) =>
    setValues((current) => ({
      ...current,
      steps: current.steps.map((step, stepIndex) =>
        stepIndex === index
          ? {
              ...step,
              target_ingredients: step.target_ingredients.includes(name)
                ? step.target_ingredients.filter((ingredient) => ingredient !== name)
                : [...step.target_ingredients, name],
            }
          : step,
      ),
    }))
  const addIngredient = () => {
    pendingFocusId.current = ingredientFieldId(values.ingredients.length)
    update('ingredients', [...values.ingredients, emptyIngredient()])
  }
  const addStep = () => update('steps', [...values.steps, emptyStep()])
  const removeIngredient = (index) =>
    setValues((current) => {
      const removedName = current.ingredients[index]?.name
      return {
        ...current,
        ingredients: current.ingredients.filter((_, itemIndex) => itemIndex !== index),
        steps: current.steps.map((step) => ({
          ...step,
          target_ingredients: step.target_ingredients.filter((name) => name !== removedName),
        })),
      }
    })

  // Sets what an ingredient row holds: a catalog item, or the text typed so far
  // (item = null). A step that used the old name drops it.
  const setIngredient = (index, name, item) =>
    setValues((current) => {
      const previous = current.ingredients[index]
      return {
        ...current,
        ingredients: current.ingredients.map((ingredient, ingredientIndex) =>
          ingredientIndex === index
            ? {
                ...ingredient,
                item_id: item?.id ?? null,
                name,
                legacy: false,
                unit:
                  item && !ingredient.unit && COMMON_UNITS.includes(item.default_unit)
                    ? item.default_unit
                    : ingredient.unit,
              }
            : ingredient,
        ),
        steps:
          previous?.name && previous.name !== name
            ? current.steps.map((step) => ({
                ...step,
                target_ingredients: step.target_ingredients.filter(
                  (ingredientName) => ingredientName !== previous.name,
                ),
              }))
            : current.steps,
      }
    })
  const typeIngredient = (index, text) => {
    const lower = text.trim().toLowerCase()
    const exact = lower
      ? ingredientItems.find((item) => item.name.trim().toLowerCase() === lower)
      : null
    setIngredient(index, exact ? exact.name : text, exact ?? null)
  }
  const chooseIngredient = (index, item) => {
    pendingFocusId.current = quantityFieldId(index)
    setIngredient(index, item.name, item)
  }
  // Enter in an amount moves on to the next ingredient, adding a row after the last one.
  const handleQuantityKeyDown = (event, index) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (index === values.ingredients.length - 1) addIngredient()
    else document.getElementById(ingredientFieldId(index + 1))?.focus()
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const title = values.title.trim()
    const steps = values.steps.filter((step) => !isEmptyStep(step))
    if (!title) {
      setError('Add a recipe title.')
      return
    }
    const unpicked = values.ingredients.find(
      (ingredient) => ingredient.name.trim() && !isLinked(ingredient),
    )
    if (unpicked) {
      setError(`Choose "${unpicked.name.trim()}" from the ingredient suggestions.`)
      return
    }
    if (steps.length === 0) {
      setError('Add at least one cooking step.')
      return
    }

    const ingredients = values.ingredients
      .filter((ingredient) => ingredient.name.trim())
      .map((ingredient) => {
        const catalogItem = ingredientItemsById.get(ingredient.item_id)
        const unit = COMMON_UNITS.includes(ingredient.unit) ? ingredient.unit : null
        return {
          item_id: catalogItem?.id ?? null,
          name: catalogItem?.name ?? ingredient.name.trim(),
          quantity: ingredient.quantity === '' ? null : Number(ingredient.quantity),
          unit,
          missing: false,
        }
      })
    const ingredientNames = new Set(ingredients.map((ingredient) => ingredient.name))
    const payload = {
      title,
      household_id: values.is_household_shared ? householdId : null,
      is_household_shared: values.is_household_shared,
      total_prep_minutes: Number(values.total_prep_minutes),
      servings: Number(values.servings),
      tags: values.tags,
      ingredients,
      required_appliances: values.required_appliances,
      blocks: [
        {
          block_id: 'personal_instructions',
          title: 'Instructions',
          is_assembly: false,
          steps: steps.map((step, index) => {
            const targetIngredients = step.target_ingredients.filter((ingredient) =>
              ingredientNames.has(ingredient),
            )
            return {
              step_order: index + 1,
              action: step.action || 'assemble',
              target_ingredients: targetIngredients,
              parameters: {},
              instruction_text:
                step.instruction_text.trim() ||
                describeStep({ ...step, target_ingredients: targetIngredients }) ||
                'Assemble.',
            }
          }),
        },
      ],
    }

    setSaving(true)
    setError('')
    try {
      await onSave(payload)
    } catch (err) {
      setError(err?.message || 'Could not save this recipe.')
      setSaving(false)
    }
  }

  return (
    <form
      aria-label={recipe ? 'Edit personal recipe' : 'Create personal recipe'}
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-[#e4e8de] bg-white p-5 shadow-2xs"
    >
      <div>
        <h3 className="m-0 text-lg font-bold text-[#253b2d]">
          {recipe ? 'Edit personal recipe' : 'Create personal recipe'}
        </h3>
      </div>

      {error && (
        <p role="alert" className="m-0 rounded-xl bg-[#fdf2f2] px-3 py-2 text-sm text-[#b42318]">
          {error}
        </p>
      )}
      {catalogError && (
        <p role="alert" className="m-0 rounded-xl bg-[#fdf2f2] px-3 py-2 text-sm text-[#b42318]">
          Could not load the ingredient and appliance catalog: {catalogError}
        </p>
      )}
      {catalogLoading && (
        <p role="status" className="m-0 text-sm text-[#697065]">
          Loading ingredients and appliances…
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="sm:col-span-3">
          <span className="mb-1 block text-xs font-semibold text-[#5d6659]">Recipe title</span>
          <input
            required
            maxLength={200}
            value={values.title}
            onChange={(event) => update('title', event.target.value)}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs font-semibold text-[#5d6659]">Prep time (minutes)</span>
          <input
            required
            type="number"
            min="1"
            value={values.total_prep_minutes}
            onChange={(event) => update('total_prep_minutes', event.target.value)}
            className={fieldClass}
          />
        </label>
        <label>
          <span className="mb-1 block text-xs font-semibold text-[#5d6659]">Servings</span>
          <input
            required
            type="number"
            min="1"
            max="12"
            value={values.servings}
            onChange={(event) => update('servings', event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="sm:col-span-3">
          <span className="mb-1 block text-xs font-semibold text-[#5d6659]">
            Required appliances
          </span>
          <select
            aria-label="Add appliance"
            value=""
            disabled={catalogLoading || Boolean(catalogError)}
            onChange={(event) => {
              const item = applianceItems.find(
                (appliance) => String(appliance.id) === event.target.value,
              )
              if (
                item &&
                !values.required_appliances.some(
                  (name) => name.toLowerCase() === item.name.toLowerCase(),
                )
              ) {
                update('required_appliances', [...values.required_appliances, item.name])
              }
            }}
            className={fieldClass}
          >
            <option value="">Select an appliance from the catalog</option>
            {applianceItems
              .filter(
                (item) =>
                  !values.required_appliances.some(
                    (name) => name.toLowerCase() === item.name.toLowerCase(),
                  ),
              )
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
          {values.required_appliances.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2 p-0">
              {values.required_appliances.map((appliance, index) => (
                <li
                  key={`${appliance}-${index}`}
                  className="flex items-center gap-1 rounded-full bg-[#f2f5ee] px-3 py-1 text-xs text-[#253b2d]"
                >
                  {appliance}
                  <button
                    type="button"
                    aria-label={`Remove appliance ${appliance}`}
                    onClick={() =>
                      update(
                        'required_appliances',
                        values.required_appliances.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                    className="rounded-full p-0.5 text-[#697065] hover:bg-white"
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </label>
      </div>

      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-xs font-semibold text-[#5d6659]">Tags</legend>
        <div id={`${formId}-tags`} className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {visibleTags.map((tag) => (
            <label key={tag.value} className="inline-flex items-center gap-1.5 text-xs text-[#253b2d]">
              <input
                type="checkbox"
                checked={values.tags.includes(tag.value)}
                onChange={() =>
                  update(
                    'tags',
                    values.tags.includes(tag.value)
                      ? values.tags.filter((value) => value !== tag.value)
                      : [...values.tags, tag.value],
                  )
                }
                className="h-4 w-4 accent-[#36583b]"
              />
              {tag.label}
            </label>
          ))}
        </div>
        {(showAllTags || hiddenTagCount > 0) && (
          <button
            type="button"
            aria-expanded={showAllTags}
            aria-controls={`${formId}-tags`}
            onClick={() => setShowAllTags((open) => !open)}
            className="mt-2 inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
          >
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform ${showAllTags ? 'rotate-180' : ''}`}
            />
            {showAllTags ? 'Show less' : 'Show more'}
          </button>
        )}
      </fieldset>

      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-xs font-semibold text-[#5d6659]">Who can see this recipe?</legend>
        <div className="space-y-2">
          <label className="flex items-start gap-2 text-sm text-[#253b2d]">
            <input
              type="radio"
              name="recipe-visibility"
              checked={!values.is_household_shared}
              onChange={() => update('is_household_shared', false)}
              className="mt-0.5 h-4 w-4 accent-[#36583b]"
            />
            <span>
              <span className="block font-medium">Only me</span>
              <span className="block text-xs text-[#697065]">Keep it on your profile.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-[#253b2d]">
            <input
              type="radio"
              name="recipe-visibility"
              disabled={householdId == null}
              checked={values.is_household_shared}
              onChange={() => update('is_household_shared', true)}
              className="mt-0.5 h-4 w-4 accent-[#36583b]"
            />
            <span>
              <span className="block font-medium">
                Share with {householdName || 'my household'}
              </span>
              <span className="block text-xs text-[#697065]">
                Household members can view and favorite it.
                {householdId == null && ' Join a household to share recipes.'}
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <section aria-label="Recipe ingredients">
        <h4 className="m-0 mb-2 text-sm font-bold text-[#253b2d]">Ingredients</h4>
        <div className="space-y-3 sm:space-y-2">
          {values.ingredients.map((ingredient, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_auto]"
            >
              <div className="col-span-3 sm:col-span-1">
                <IngredientSearchInput
                  id={ingredientFieldId(index)}
                  label={`Ingredient ${index + 1}`}
                  value={ingredient.name}
                  linked={isLinked(ingredient)}
                  items={ingredientItems}
                  disabled={catalogLoading || Boolean(catalogError)}
                  className={fieldClass}
                  onChange={(text) => typeIngredient(index, text)}
                  onSelect={(item) => chooseIngredient(index, item)}
                />
              </div>
              <input
                id={quantityFieldId(index)}
                aria-label={`Quantity ${index + 1}`}
                type="number"
                inputMode="decimal"
                enterKeyHint="next"
                min="0"
                step="any"
                placeholder="Amount"
                value={ingredient.quantity}
                onChange={(event) => updateIngredient(index, { quantity: event.target.value })}
                onKeyDown={(event) => handleQuantityKeyDown(event, index)}
                className={fieldClass}
              />
              <select
                aria-label={`Unit ${index + 1}`}
                value={ingredient.unit}
                onChange={(event) => updateIngredient(index, { unit: event.target.value })}
                className={fieldClass}
              >
                <option value="">Unit</option>
                {COMMON_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={`Remove ingredient ${index + 1}`}
                onClick={() => removeIngredient(index)}
                className="rounded-lg p-2 text-[#697065] hover:bg-[#f2f5ee]"
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={addIngredient}
          className={`${buttonClass} mt-3 w-full border border-dashed border-[#c9d3c2] py-2.5 text-[#36583b] hover:bg-[#f6f8f3] sm:w-auto`}
        >
          <Plus size={14} aria-hidden="true" />
          Add ingredient
        </button>
      </section>

      <section aria-label="Cooking instructions">
        <h4 className="m-0 mb-2 text-sm font-bold text-[#253b2d]">Cooking steps</h4>
        <div className="space-y-3">
          {values.steps.map((step, index) => {
            const generated = describeStep(step)
            return (
              <div key={index} className="rounded-xl border border-[#e6ebe1] bg-[#fbfaf6] p-3">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#36583b] text-xs font-bold text-white"
                  >
                    {index + 1}
                  </span>
                  <select
                    aria-label={`Action for step ${index + 1}`}
                    value={step.action}
                    onChange={(event) => updateStep(index, { action: event.target.value })}
                    className={fieldClass}
                  >
                    <option value="">Choose an action</option>
                    {ACTIONS.map((action) => (
                      <option key={action} value={action}>
                        {actionLabel(action)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove step ${index + 1}`}
                    disabled={values.steps.length === 1}
                    onClick={() =>
                      update(
                        'steps',
                        values.steps.filter((_, stepIndex) => stepIndex !== index),
                      )
                    }
                    className="shrink-0 rounded-lg p-2 text-[#697065] hover:bg-white disabled:opacity-40"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>

                {selectedIngredientNames.length > 0 && (
                  <div
                    role="group"
                    aria-label={`Ingredients used in step ${index + 1}`}
                    className="mt-2 flex flex-wrap gap-1.5"
                  >
                    {selectedIngredientNames.map((name) => {
                      const selected = step.target_ingredients.includes(name)
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleStepIngredient(index, name)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-[#36583b] bg-[#36583b] text-white'
                              : 'border-[#d8dfd2] bg-white text-[#253b2d] hover:bg-[#f2f5ee]'
                          }`}
                        >
                          {selected && <Check size={12} aria-hidden="true" />}
                          {name}
                        </button>
                      )
                    })}
                  </div>
                )}

                <textarea
                  aria-label={`Instruction for step ${index + 1}`}
                  placeholder={
                    generated
                      ? `Optional. Saved as "${generated}" if left empty.`
                      : 'Optional details, e.g. "until golden, about 5 minutes"'
                  }
                  rows={2}
                  value={step.instruction_text}
                  onChange={(event) => updateStep(index, { instruction_text: event.target.value })}
                  className={`${fieldClass} mt-2`}
                />
              </div>
            )
          })}
        </div>
        <button
          type="button"
          onClick={addStep}
          className={`${buttonClass} mt-3 w-full border border-dashed border-[#c9d3c2] py-2.5 text-[#36583b] hover:bg-[#f6f8f3] sm:w-auto`}
        >
          <Plus size={14} aria-hidden="true" />
          Add step
        </button>
      </section>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className={`${buttonClass} border border-[#d8dfd2] bg-white text-[#36583b]`}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || catalogLoading || Boolean(catalogError)}
          className={`${buttonClass} bg-[#36583b] text-white hover:bg-[#2a462e]`}
        >
          {saving ? 'Saving…' : 'Save recipe'}
        </button>
      </div>
    </form>
  )
}

export default PersonalRecipeForm
