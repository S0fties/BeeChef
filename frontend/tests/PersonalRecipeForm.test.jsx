import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PersonalRecipeForm from '../src/components/recipes/PersonalRecipeForm.jsx'
import { useCatalogItems } from '../src/hooks/useCatalogItems.js'

vi.mock('../src/hooks/useCatalogItems.js', () => ({ useCatalogItems: vi.fn() }))

const CATALOG = [
  { id: 501, name: 'Red lentils', item_type: 'ingredient', default_unit: 'cup' },
  { id: 502, name: 'Lemon', item_type: 'ingredient', default_unit: 'piece' },
  { id: 503, name: 'Lemongrass', item_type: 'ingredient', default_unit: 'g' },
  { id: 504, name: 'Onion', item_type: 'ingredient', default_unit: 'piece' },
  { id: 601, name: 'Blender', item_type: 'appliance', default_unit: null },
]

const EXISTING = {
  meal_id: 'abc',
  title: 'Lentil Soup',
  total_prep_minutes: 30,
  servings: 4,
  tags: ['soup'],
  is_household_shared: false,
  required_appliances: [],
  ingredients: [
    { item_id: 501, name: 'Red lentils', quantity: 1, unit: 'cup' },
    { item_id: null, name: 'Grandma spice', quantity: null, unit: null },
  ],
  blocks: [
    {
      block_id: 'personal_instructions',
      title: 'Instructions',
      steps: [
        {
          step_order: 1,
          action: 'boil',
          target_ingredients: ['Red lentils'],
          instruction_text: 'Boil until soft.',
        },
      ],
    },
  ],
}

const renderForm = (props = {}) => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  const onCancel = vi.fn()
  render(<PersonalRecipeForm onSave={onSave} onCancel={onCancel} {...props} />)
  return { onSave, onCancel }
}

const fillBasics = async (user, title = 'Soup') => {
  await user.type(screen.getByLabelText('Recipe title'), title)
  await user.type(screen.getByLabelText('Prep time (minutes)'), '15')
}

beforeEach(() => {
  vi.resetAllMocks()
  useCatalogItems.mockReturnValue({ items: CATALOG, loading: false, error: '' })
})

describe('Ingredient search', () => {
  it('lists matching ingredients, those starting with the text first, without appliances', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'lem')

    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Lemon', 'Lemongrass'])
  })

  it('shows nothing for text that matches no ingredient', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'blender')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('picks an ingredient, fills its default unit and moves on to the amount', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'oni')
    await user.click(screen.getByRole('option', { name: 'Onion' }))

    expect(screen.getByRole('combobox', { name: 'Ingredient 1' })).toHaveValue('Onion')
    expect(screen.getByLabelText('Unit 1')).toHaveValue('piece')
    expect(screen.getByLabelText('Quantity 1')).toHaveFocus()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('links an exactly typed name without picking it from the list', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await fillBasics(user)
    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'onion')
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'chop')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        ingredients: [expect.objectContaining({ item_id: 504, name: 'Onion' })],
      }),
    )
  })

  it('closes the suggestions with Escape', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'lem')
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('never submits the form when Enter is pressed in the search box', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await fillBasics(user)
    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'zzz{Enter}')

    expect(onSave).not.toHaveBeenCalled()
  })
})

describe('Steps', () => {
  it('requires at least one step with content', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await fillBasics(user)
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one cooking step.')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('saves a typed description as written instead of the generated one', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await fillBasics(user)
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'simmer')
    await user.type(screen.getByLabelText('Instruction for step 1'), '  Simmer for 20 minutes.  ')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    const [step] = onSave.mock.calls[0][0].blocks[0].steps
    expect(step).toMatchObject({ action: 'simmer', instruction_text: 'Simmer for 20 minutes.' })
  })

  it('saves a step with only a description under a default action', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await fillBasics(user)
    await user.type(screen.getByLabelText('Instruction for step 1'), 'Serve warm.')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    const [step] = onSave.mock.calls[0][0].blocks[0].steps
    expect(step).toMatchObject({ action: 'assemble', instruction_text: 'Serve warm.' })
  })

  it('numbers the saved steps in order', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await fillBasics(user)
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'chop')
    await user.click(screen.getByRole('button', { name: 'Add step' }))
    await user.selectOptions(screen.getByLabelText('Action for step 2'), 'serve')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    const steps = onSave.mock.calls[0][0].blocks[0].steps
    expect(steps.map(({ step_order, action }) => [step_order, action])).toEqual([
      [1, 'chop'],
      [2, 'serve'],
    ])
  })

  it('drops an ingredient from a step when it is removed from the recipe', async () => {
    const user = userEvent.setup()
    renderForm({ recipe: EXISTING })

    await user.click(screen.getByRole('button', { name: 'Remove ingredient 1' }))

    const group = screen.getByRole('group', { name: 'Ingredients used in step 1' })
    expect(within(group).queryByRole('button', { name: 'Red lentils' })).not.toBeInTheDocument()
  })
})

describe('Editing an existing recipe', () => {
  it('opens with the saved values filled in', () => {
    renderForm({ recipe: EXISTING })

    expect(screen.getByRole('form', { name: 'Edit personal recipe' })).toBeInTheDocument()
    expect(screen.getByLabelText('Recipe title')).toHaveValue('Lentil Soup')
    expect(screen.getByRole('combobox', { name: 'Ingredient 1' })).toHaveValue('Red lentils')
    expect(screen.getByLabelText('Instruction for step 1')).toHaveValue('Boil until soft.')
    expect(
      within(screen.getByRole('group', { name: 'Ingredients used in step 1' })).getByRole('button', {
        name: 'Red lentils',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps an older ingredient that is not in the catalog when saving', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm({ recipe: EXISTING })

    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Lentil Soup',
        ingredients: [
          expect.objectContaining({ item_id: 501, name: 'Red lentils', quantity: 1 }),
          expect.objectContaining({ item_id: null, name: 'Grandma spice' }),
        ],
      }),
    )
  })

  it('cancels without saving', async () => {
    const user = userEvent.setup()
    const { onSave, onCancel } = renderForm({ recipe: EXISTING })

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalled()
    expect(onSave).not.toHaveBeenCalled()
  })
})

describe('Tags and visibility', () => {
  it('shows a few tags and the rest behind "Show more"', async () => {
    const user = userEvent.setup()
    renderForm()

    expect(screen.getByRole('checkbox', { name: 'Vegan' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Turkish' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show more' }))
    await user.click(screen.getByRole('checkbox', { name: 'Turkish' }))
    await user.click(screen.getByRole('button', { name: 'Show less' }))

    // A ticked tag stays visible when the list is collapsed.
    expect(screen.getByRole('checkbox', { name: 'Turkish' })).toBeChecked()
  })

  it('cannot share with a household when the user has none', () => {
    renderForm({ householdId: null })

    expect(screen.getByRole('radio', { name: /Share with/ })).toBeDisabled()
  })

  it('saves a shared recipe under the active household', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm({ householdId: 7, householdName: 'Home' })

    await fillBasics(user)
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'serve')
    await user.click(screen.getByRole('radio', { name: /Share with Home/ }))
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ household_id: 7, is_household_shared: true }),
    )
  })

  it('shows the error from the server and lets the user try again', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn().mockRejectedValue(new Error('Title already used'))
    render(<PersonalRecipeForm onSave={onSave} onCancel={vi.fn()} />)

    await fillBasics(user)
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'serve')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Title already used')
    expect(screen.getByRole('button', { name: 'Save recipe' })).toBeEnabled()
  })
})
