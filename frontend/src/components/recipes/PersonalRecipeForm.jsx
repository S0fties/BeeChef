import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { COMMON_UNITS } from '../../api/inventory.js'
import { RECIPE_TAG_OPTIONS } from '../../api/recipes.js'
import { useCatalogItems } from '../../hooks/useCatalogItems.js'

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

const fieldClass =
  'w-full rounded-lg border border-[#d8dfd2] bg-[#fafbf8] px-3 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none'
const buttonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50'

function initialValues(recipe) {
  if (!recipe) {
    return {
      title: '',
      total_prep_minutes: '',
      servings: 2,
      tags: [],
      is_household_shared: false,
      ingredients: [{ item_id: null, name: '', quantity: '', unit: '' }],
      required_appliances: [],
      steps: [{ action: 'assemble', target_ingredients: [], instruction_text: '' }],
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
  const [values, setValues] = useState(() => initialValues(recipe))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { items: catalogItems, loading: catalogLoading, error: catalogError } = useCatalogItems()
  const ingredientItems = catalogItems.filter((item) => item.item_type === 'ingredient')
  const applianceItems = catalogItems.filter((item) => item.item_type === 'appliance')
  const ingredientItemsById = new Map(ingredientItems.map((item) => [item.id, item]))
  const selectedIngredientNames = [
    ...new Set(values.ingredients.map((ingredient) => ingredient.name.trim()).filter(Boolean)),
  ]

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
  const selectIngredient = (index, itemId) =>
    setValues((current) => {
      const item = ingredientItemsById.get(Number(itemId))
      const previousName = current.ingredients[index]?.name
      const nextName = item?.name ?? ''
      return {
        ...current,
        ingredients: current.ingredients.map((ingredient, ingredientIndex) =>
          ingredientIndex === index
            ? {
                ...ingredient,
                item_id: item?.id ?? null,
                name: nextName,
                quantity: item ? ingredient.quantity : '',
                unit:
                  item && COMMON_UNITS.includes(item.default_unit)
                    ? item.default_unit
                    : '',
              }
            : ingredient,
        ),
        steps:
          previousName && previousName !== nextName
            ? current.steps.map((step) => ({
                ...step,
                target_ingredients: step.target_ingredients.filter(
                  (name) => name !== previousName,
                ),
              }))
            : current.steps,
      }
    })

  const handleSubmit = async (event) => {
    event.preventDefault()
    const title = values.title.trim()
    const steps = values.steps.filter((step) => step.instruction_text.trim())
    if (!title) {
      setError('Add a recipe title.')
      return
    }
    if (steps.length === 0) {
      setError('Add at least one cooking instruction.')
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
          steps: steps.map((step, index) => ({
            step_order: index + 1,
            action: step.action,
            target_ingredients: step.target_ingredients.filter((ingredient) =>
              ingredientNames.has(ingredient),
            ),
            parameters: {},
            instruction_text: step.instruction_text.trim(),
          })),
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
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {RECIPE_TAG_OPTIONS.map((tag) => (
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
        <div className="mb-2 flex items-center justify-between">
          <h4 className="m-0 text-sm font-bold text-[#253b2d]">Ingredients</h4>
          <button
            type="button"
            onClick={() =>
              update('ingredients', [
                ...values.ingredients,
                { item_id: null, name: '', quantity: '', unit: '' },
              ])
            }
            className={`${buttonClass} border border-[#d8dfd2] text-[#36583b]`}
          >
            <Plus size={14} aria-hidden="true" />
            Add ingredient
          </button>
        </div>
        <div className="space-y-2">
          {values.ingredients.map((ingredient, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_6rem_7rem_auto] gap-2">
              <select
                aria-label={`Ingredient ${index + 1}`}
                value={
                  ingredientItemsById.has(ingredient.item_id)
                    ? String(ingredient.item_id)
                    : ingredient.name
                      ? `legacy-${index}`
                      : ''
                }
                disabled={catalogLoading || Boolean(catalogError)}
                onChange={(event) => selectIngredient(index, event.target.value)}
                className={fieldClass}
              >
                <option value="">Select an ingredient from the catalog</option>
                {ingredient.name && !ingredientItemsById.has(ingredient.item_id) && (
                  <option value={`legacy-${index}`} disabled>
                    Existing ingredient: {ingredient.name}
                  </option>
                )}
                {ingredientItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Quantity ${index + 1}`}
                type="number"
                min="0"
                step="any"
                placeholder="Amount"
                value={ingredient.quantity}
                onChange={(event) => updateIngredient(index, { quantity: event.target.value })}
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
      </section>

      <section aria-label="Cooking instructions">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="m-0 text-sm font-bold text-[#253b2d]">Cooking instructions</h4>
          <button
            type="button"
            onClick={() =>
              update('steps', [
                ...values.steps,
                { action: 'assemble', target_ingredients: [], instruction_text: '' },
              ])
            }
            className={`${buttonClass} border border-[#d8dfd2] text-[#36583b]`}
          >
            <Plus size={14} aria-hidden="true" />
            Add step
          </button>
        </div>
        <div className="space-y-3">
          {values.steps.map((step, index) => (
            <div key={index} className="rounded-xl border border-[#e6ebe1] bg-[#fbfaf6] p-3">
              <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
                <label>
                  <span className="sr-only">Action for step {index + 1}</span>
                  <select
                    aria-label={`Action for step ${index + 1}`}
                    value={step.action}
                    onChange={(event) => updateStep(index, { action: event.target.value })}
                    className={fieldClass}
                  >
                    {ACTIONS.map((action) => (
                      <option key={action} value={action}>
                        {action.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <select
                    aria-label={`Add ingredient to step ${index + 1}`}
                    value=""
                    disabled={selectedIngredientNames.length === 0}
                    onChange={(event) => {
                      const name = event.target.value
                      if (name && !step.target_ingredients.includes(name)) {
                        updateStep(index, {
                          target_ingredients: [...step.target_ingredients, name],
                        })
                      }
                    }}
                    className={fieldClass}
                  >
                    <option value="">Select ingredients used in this step</option>
                    {selectedIngredientNames.map((name) => (
                      <option
                        key={name}
                        value={name}
                        disabled={step.target_ingredients.includes(name)}
                      >
                        {name}
                      </option>
                    ))}
                  </select>
                  {step.target_ingredients.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2 p-0">
                      {step.target_ingredients.map((name) => (
                        <li
                          key={name}
                          className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs text-[#253b2d]"
                        >
                          {name}
                          <button
                            type="button"
                            aria-label={`Remove ${name} from step ${index + 1}`}
                            onClick={() =>
                              updateStep(index, {
                                target_ingredients: step.target_ingredients.filter(
                                  (ingredient) => ingredient !== name,
                                ),
                              })
                            }
                            className="rounded-full p-0.5 text-[#697065] hover:bg-[#f2f5ee]"
                          >
                            <Trash2 size={12} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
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
                  className="rounded-lg p-2 text-[#697065] hover:bg-white"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              <textarea
                required={!recipe}
                aria-label={`Instruction for step ${index + 1}`}
                placeholder="Describe this cooking step"
                rows={2}
                value={step.instruction_text}
                onChange={(event) => updateStep(index, { instruction_text: event.target.value })}
                className={`${fieldClass} mt-2`}
              />
            </div>
          ))}
        </div>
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
