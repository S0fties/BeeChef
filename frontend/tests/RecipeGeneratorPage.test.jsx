import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HouseholdLayout from '../src/components/layout/HouseholdLayout.jsx'
import RecipeGeneratorPage from '../src/pages/RecipeGeneratorPage.jsx'
import RecipeGenerationToast from '../src/components/layout/RecipeGenerationToast.jsx'
import { RecipeGenerationProvider } from '../src/context/RecipeGenerationContext.jsx'
import * as recipesApi from '../src/api/recipes.js'
import { useHouseholds } from '../src/hooks/useHouseholds.js'
import { useCatalogItems } from '../src/hooks/useCatalogItems.js'
import { api } from '../src/services/api'
import { get_user_photo } from '../src/api/user_pp.js'

vi.mock('framer-motion', async () => import('./helpers/mockFramerMotion.jsx'))

vi.mock('../src/context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 1, email: 'chef@example.com', name: 'Bee', surname: 'Chef', user_name: 'beechef' },
  }),
}))

vi.mock('../src/hooks/useHouseholds.js', () => ({
  useHouseholds: vi.fn(),
}))

vi.mock('../src/hooks/useCatalogItems.js', () => ({
  useCatalogItems: vi.fn(),
}))

vi.mock('../src/services/api', () => ({
  api: { listHouseholdMembers: vi.fn(), fetchImage: vi.fn() },
}))

vi.mock('../src/api/user_pp.js', () => ({
  get_user_photo: vi.fn(),
}))

vi.mock('../src/api/recipes.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    generateRecipe: vi.fn(),
    approveRecipe: vi.fn(),
    rejectRecipe: vi.fn(),
    fetchRecipes: vi.fn(),
    fetchFavoriteRecipes: vi.fn(),
    fetchPersonalRecipes: vi.fn(),
    createPersonalRecipe: vi.fn(),
    forkRecipe: vi.fn(),
    updateRecipe: vi.fn(),
    uploadRecipePhoto: vi.fn(),
    deleteRecipePhoto: vi.fn(),
    deleteRecipe: vi.fn(),
    addFavoriteMeal: vi.fn(),
    removeFavoriteMeal: vi.fn(),
  }
})

const HOUSE = { id: 10, name: 'Home', role: 'member' }
const OTHER_HOUSE = { id: 20, name: 'Cabin', role: 'member' }
const CATALOG_ITEMS = [
  { id: 501, name: 'Red lentils', item_type: 'ingredient', default_unit: 'cup' },
  { id: 601, name: 'Blender', item_type: 'appliance', default_unit: null },
]

const HOUSE_MEMBERS = [
  { user_id: 1, name: 'Bee', surname: 'Chef', user_name: 'beechef', role: 'admin' },
  { user_id: 2, name: 'Sam', surname: 'Cook', user_name: 'samcook', role: 'member' },
]
const OTHER_HOUSE_MEMBERS = [
  { user_id: 2, name: 'Sam', surname: 'Cook', user_name: 'samcook', role: 'member' },
  { user_id: 3, name: 'Ada', surname: 'Baker', user_name: 'adabaker', role: 'member' },
]

function mockHouseholds(active = HOUSE, households = active ? [active] : []) {
  useHouseholds.mockReturnValue({
    households,
    activeHousehold: active,
    loading: false,
    error: '',
    reload: vi.fn(),
    selectHousehold: vi.fn(),
    addHousehold: vi.fn(),
    updateHousehold: vi.fn(),
    removeHousehold: vi.fn(),
  })
}

// The page reads the active house from HouseholdLayout, which gets it from the
// mocked useHouseholds hook above.
function renderPage() {
  // A new element each time: re-rendering the identical element object would
  // make React skip the update, and the mocked hook is not state-driven.
  const ui = () => (
    <MemoryRouter>
      <RecipeGenerationProvider>
        <Routes>
          <Route element={<HouseholdLayout />}>
            <Route path="/" element={<RecipeGeneratorPage />} />
          </Route>
        </Routes>
      </RecipeGenerationProvider>
    </MemoryRouter>
  )
  const result = render(ui())
  return { ...result, rerenderPage: () => result.rerender(ui()) }
}

const BLOCKS = [
  {
    block_id: 'prep_chickpeas',
    title: 'Crisp Chickpeas',
    is_assembly: false,
    steps: [
      {
        step_order: 1,
        action: 'saute',
        target_ingredients: ['chickpeas'],
        parameters: { duration_sec: 600 },
        instruction_text: 'Fry the chickpeas until crisp.',
      },
    ],
  },
]

const GROUP = '99999999-9999-9999-9999-999999999999'

function suggestion(id, title, extra = {}) {
  return {
    meal_id: id,
    user_id: 1,
    household_id: HOUSE.id,
    suggestion_group_id: GROUP,
    title,
    total_prep_minutes: 20,
    servings: 2,
    tags: ['vegan', 'quick'],
    ingredients: [{ item_id: 5, name: 'Eggs', quantity: 2, unit: 'piece', missing: false }],
    required_appliances: [],
    missing_appliances: [],
    is_public: false,
    is_favorite: false,
    status: 'suggested',
    created_at: '2026-12-02T12:00:00Z',
    blocks: BLOCKS,
    ...extra,
  }
}

const BOWL = suggestion('11111111-1111-1111-1111-111111111111', 'Chickpea Bowl')
const PASTA = suggestion('22222222-2222-2222-2222-222222222222', 'Garlic Lemon Pasta')
const SOUP = suggestion('33333333-3333-3333-3333-333333333333', 'Tomato Soup')
const COOKED = suggestion('44444444-4444-4444-4444-444444444444', 'Menemen', {
  status: 'approved',
  decided_at: '2026-12-03T12:00:00Z',
})

const IN_PROGRESS_QUERY = {
  onlyMine: true,
  excludePersonal: true,
  statuses: ['suggested'],
}

beforeEach(() => {
  vi.resetAllMocks()
  recipesApi.fetchRecipes.mockImplementation(async ({ statuses } = {}) =>
    statuses?.includes('approved') ? [COOKED] : [BOWL, PASTA, SOUP],
  )
  recipesApi.fetchFavoriteRecipes.mockResolvedValue([])
  recipesApi.fetchPersonalRecipes.mockResolvedValue([])
  useCatalogItems.mockReturnValue({ items: CATALOG_ITEMS, loading: false, error: '' })
  mockHouseholds()
  api.listHouseholdMembers.mockImplementation(async (householdId) =>
    householdId === OTHER_HOUSE.id ? OTHER_HOUSE_MEMBERS : HOUSE_MEMBERS,
  )
})

const DEFAULT_PAYLOAD = {
  household_id: HOUSE.id,
  member_ids: [],
  diets: [],
  meal_types: [],
  allow_missing_ingredients: false,
  allow_missing_appliances: false,
  servings: 2,
  max_prep_minutes: null,
}

// The meal type is required; "Surprise me" sends no meal-type filter.
const chooseMeal = (user, name = /^Surprise me/) => user.click(screen.getByRole('radio', { name }))

// The diets start closed.
const openSection = (user, name) => user.click(screen.getByRole('button', { name }))

describe('RecipeGeneratorPage', () => {
  it('opens on "In progress" with the suggestions waiting for a decision', async () => {
    renderPage()

    expect(await screen.findByText('Chickpea Bowl')).toBeInTheDocument()
    expect(screen.getByText('Garlic Lemon Pasta')).toBeInTheDocument()
    expect(screen.getByText('Tomato Soup')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'In progress' })).toHaveAttribute('aria-selected', 'true')
    expect(recipesApi.fetchRecipes).toHaveBeenCalledWith(IN_PROGRESS_QUERY)
    // The tag filter belongs to the history only, and there is no free-text prompt.
    expect(screen.queryByText('Filter tags:')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add recipe' })).not.toBeInTheDocument()
    // Suggestions are turned down with Reject: no Remove or Publish, and no public toggle.
    expect(screen.getByRole('button', { name: 'Reject Chickpea Bowl' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Chickpea Bowl' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/public/i)).not.toBeInTheDocument()
  })

  it('shows the form in one go once the house and its members are loaded', async () => {
    let resolveMembers
    api.listHouseholdMembers.mockReturnValue(
      new Promise((resolve) => {
        resolveMembers = resolve
      }),
    )
    mockHouseholds(null)
    useHouseholds.mockReturnValue({ ...useHouseholds(), loading: true })
    const { rerenderPage } = renderPage()
    const form = () => screen.queryByRole('radio', { name: /^Surprise me/ })

    expect(screen.getByLabelText('Loading the form')).toBeInTheDocument()
    expect(form()).not.toBeInTheDocument()

    mockHouseholds()
    rerenderPage()
    expect(form()).not.toBeInTheDocument()

    resolveMembers(HOUSE_MEMBERS)
    expect(await screen.findByRole('radio', { name: /^Surprise me/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'samcook' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Loading the form')).not.toBeInTheDocument()
  })

  it('shows the form when the members cannot be loaded or there is no house', async () => {
    api.listHouseholdMembers.mockRejectedValue(new Error('No members today.'))
    const { unmount } = renderPage()
    expect(await screen.findByText('No members today.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Surprise me/ })).toBeInTheDocument()
    unmount()

    mockHouseholds(null)
    renderPage()
    expect(await screen.findByRole('radio', { name: /^Surprise me/ })).toBeInTheDocument()
  })

  it('offers Remove, not Reject, on cooked recipes in the history', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chickpea Bowl')
    await user.click(screen.getByRole('tab', { name: 'Recipe history' }))

    expect(await screen.findByRole('button', { name: 'Remove Menemen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reject Menemen' })).not.toBeInTheDocument()
  })

  it('lists household members as unselected toggle buttons', async () => {
    renderPage()

    const bee = await screen.findByRole('button', { name: /beechef/ })
    const sam = screen.getByRole('button', { name: /samcook/ })

    expect(api.listHouseholdMembers).toHaveBeenCalledWith(HOUSE.id)
    expect(bee).toHaveAttribute('aria-pressed', 'false')
    expect(sam).toHaveAttribute('aria-pressed', 'false')
    // Only the user name is shown, not the full name.
    expect(bee).toHaveTextContent('beechef')
    expect(screen.queryByText(/Bee Chef/)).not.toBeInTheDocument()
  })

  it('shows profile photos of members who have one, and an initial for the rest', async () => {
    api.listHouseholdMembers.mockResolvedValue([
      { ...HOUSE_MEMBERS[0], has_photo: false },
      { ...HOUSE_MEMBERS[1], has_photo: true },
    ])
    get_user_photo.mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:sam'), revokeObjectURL: vi.fn() })

    renderPage()
    const sam = await screen.findByRole('button', { name: /samcook/ })

    await waitFor(() => expect(sam.querySelector('img')).toHaveAttribute('src', 'blob:sam'))
    expect(get_user_photo).toHaveBeenCalledTimes(1)
    expect(get_user_photo).toHaveBeenCalledWith(2)
    const bee = screen.getByRole('button', { name: /beechef/ })
    expect(bee.querySelector('img')).toBeNull()
    expect(bee).toHaveTextContent('B')
    vi.unstubAllGlobals()
  })

  it('requires a meal type card before generating, with "Surprise me" as one choice', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue([SOUP])
    renderPage()
    await screen.findByText('Chickpea Bowl')

    const group = screen.getByRole('radiogroup', { name: 'Meal type' })
    const cards = within(group).getAllByRole('radio')
    expect(cards).toHaveLength(13) // "Surprise me" + 12 meal types
    expect(cards.every((card) => !card.checked)).toBe(true)

    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a meal type')
    expect(group).toHaveAttribute('aria-invalid', 'true')
    expect(recipesApi.generateRecipe).not.toHaveBeenCalled()

    await chooseMeal(user, 'Breakfast')
    expect(screen.getByRole('group', { name: 'Meal type' })).toHaveTextContent('Breakfast')
    expect(screen.queryByText(/Choose a meal type,/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))
    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        ...DEFAULT_PAYLOAD,
        meal_types: ['breakfast'],
      })
    })
  })

  it('folds the cards into the chosen one, and "Change" brings them all back', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chickpea Bowl')

    await chooseMeal(user, 'Dessert only')

    // Only the chosen meal is left, shown big, with a way back to the cards.
    const chosen = screen.getByRole('group', { name: 'Meal type' })
    expect(chosen).toHaveTextContent('You picked')
    expect(chosen).toHaveTextContent('Dessert only')
    expect(screen.queryByRole('radiogroup', { name: 'Meal type' })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    const change = screen.getByRole('button', { name: 'Change meal type' })
    expect(change).toHaveFocus()

    await user.click(change)

    const group = screen.getByRole('radiogroup', { name: 'Meal type' })
    expect(within(group).getAllByRole('radio')).toHaveLength(13)
    expect(screen.getByRole('radio', { name: 'Dessert only' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Dessert only' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Change meal type' })).not.toBeInTheDocument()
  })

  it('keeps the cards open while moving through them with the arrow keys; Enter picks', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chickpea Bowl')

    screen.getByRole('radio', { name: /^Surprise me/ }).focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('radiogroup', { name: 'Meal type' })).toBeInTheDocument()
    const checked = screen.getAllByRole('radio').find((radio) => radio.checked)
    expect(checked).toBeDefined()

    await user.keyboard('{Enter}')
    expect(screen.queryByRole('radiogroup', { name: 'Meal type' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change meal type' })).toHaveFocus()
    expect(recipesApi.generateRecipe).not.toHaveBeenCalled() // Enter did not submit
  })

  it('shows the members first and the meal types right below them', async () => {
    renderPage()
    const members = await screen.findByRole('group', { name: 'Household members' })
    const mealTypes = screen.getByRole('radiogroup', { name: 'Meal type' })

    expect(members.compareDocumentPosition(mealTypes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('labels the steps plainly, with no request summary above the button', async () => {
    renderPage()
    await screen.findByText('Chickpea Bowl')

    expect(screen.getByRole('heading', { name: 'Cook for' })).toBeInTheDocument()
    expect(screen.queryByText(/saved dietary preferences/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Your request' })).not.toBeInTheDocument()
    expect(screen.queryByText('No meal type yet')).not.toBeInTheDocument()
  })

  it('keeps the inventory constraints open, without descriptions, and the diets closed', async () => {
    renderPage()
    await screen.findByText('Chickpea Bowl')

    const constraints = screen.getByRole('group', { name: 'Inventory constraints' })
    expect(within(constraints).getByLabelText('Ignore missing ingredients')).toBeInTheDocument()
    expect(within(constraints).getByLabelText('Ignore missing appliances')).toBeInTheDocument()
    expect(screen.queryByText(/marked “Missing”/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Inventory constraints/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Diets/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('generates with the default options when only "Surprise me" is chosen', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue([BOWL, PASTA, SOUP])

    renderPage()
    await screen.findByText('Chickpea Bowl')
    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith(DEFAULT_PAYLOAD)
    })
    // The new suggestions are reloaded into "In progress".
    await waitFor(() => expect(recipesApi.fetchRecipes).toHaveBeenCalledTimes(2))
    expect(recipesApi.fetchRecipes).toHaveBeenLastCalledWith(IN_PROGRESS_QUERY)
  })

  it('sends the quick filters, servings and cooking time', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue([SOUP])

    renderPage()
    const sam = await screen.findByRole('button', { name: /samcook/ })
    await user.click(sam)

    await openSection(user, /^Diets/)
    await user.click(screen.getByLabelText('Vegan'))
    await user.click(screen.getByLabelText('Gluten-free'))
    await user.click(screen.getByLabelText(/Ignore missing ingredients/))
    await user.click(screen.getByLabelText(/Ignore missing appliances/))
    await user.click(screen.getByRole('button', { name: 'More servings' }))
    await user.click(screen.getByRole('button', { name: 'More servings' }))
    await user.selectOptions(screen.getByLabelText('Cooking time'), '30')

    await chooseMeal(user, 'Soup only')
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        ...DEFAULT_PAYLOAD,
        member_ids: [2],
        diets: ['vegan', 'gluten_free'],
        meal_types: ['soup'],
        allow_missing_ingredients: true,
        allow_missing_appliances: true,
        servings: 4,
        max_prep_minutes: 30,
      })
    })
  })

  it('opens every diet at once when the diets are expanded', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue([SOUP])
    renderPage()
    await screen.findByText('Chickpea Bowl')

    // The diets start closed.
    expect(screen.queryByLabelText('Ketogenic')).not.toBeInTheDocument()
    await openSection(user, /^Diets/)
    expect(screen.getByLabelText('Ketogenic')).toBeInTheDocument()
    expect(screen.getByLabelText('Pescatarian')).toBeInTheDocument()
    expect(screen.getByLabelText('Low FODMAP')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show more/ })).not.toBeInTheDocument()

    await user.click(screen.getByLabelText('Pescatarian'))
    await user.click(screen.getByLabelText('Low FODMAP'))
    await openSection(user, /^Diets/)
    expect(screen.getByRole('button', { name: /^Diets/ })).toHaveTextContent('2 selected')

    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))
    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        ...DEFAULT_PAYLOAD,
        diets: ['pescatarian', 'low_fodmap'],
      })
    })
  })

  it('locks the household switcher while recipes are being generated', async () => {
    const user = userEvent.setup()
    let finish
    recipesApi.generateRecipe.mockImplementation(
      () => new Promise((resolve) => {
        finish = resolve
      }),
    )

    renderPage()
    await screen.findByText('Chickpea Bowl')
    expect(screen.getByRole('button', { name: 'Choose household' })).toBeEnabled()

    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Choose household' })).toBeDisabled(),
    )

    finish([SOUP])
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Choose household' })).toBeEnabled(),
    )
  })

  it('shows the error and keeps the list when generation fails', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockRejectedValue(
      new Error('Recipe suggestions could not be generated. Your inventory was not changed.'),
    )

    renderPage()
    await screen.findByText('Chickpea Bowl')
    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Your inventory was not changed.')
    expect(screen.getByText('Chickpea Bowl')).toBeInTheDocument()
  })

  it('clears the member selection when the active household changes', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue([SOUP])

    const { rerenderPage } = renderPage()
    await user.click(await screen.findByRole('button', { name: /samcook/ }))

    mockHouseholds(OTHER_HOUSE, [HOUSE, OTHER_HOUSE])
    rerenderPage()

    // Sam is a member of both houses, but the selection belongs to the first one.
    const sam = await screen.findByRole('button', { name: /samcook/ })
    await screen.findByRole('button', { name: /adabaker/ })
    expect(api.listHouseholdMembers).toHaveBeenCalledWith(OTHER_HOUSE.id)
    expect(sam).toHaveAttribute('aria-pressed', 'false')

    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Generate recipes/ }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        ...DEFAULT_PAYLOAD,
        household_id: OTHER_HOUSE.id,
      })
    })
  })

  it('points to the household page and cannot generate without a house', async () => {
    mockHouseholds(null, [])

    renderPage()
    await screen.findByText('Chickpea Bowl')

    // The "not in a house yet" message now comes from the household layout.
    expect(screen.queryByRole('button', { name: 'Choose household' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Create or join a house' })[0]).toHaveAttribute(
      'href',
      '/household',
    )
    expect(api.listHouseholdMembers).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Generate recipes/ })).toBeDisabled()
  })

  it('approving moves the recipe to history and removes the other suggestions', async () => {
    const user = userEvent.setup()
    recipesApi.approveRecipe.mockResolvedValue({
      recipe: { ...BOWL, status: 'approved' },
      already_processed: false,
      not_chosen_ids: [PASTA.meal_id, SOUP.meal_id],
      deductions: [
        { item_id: 5, name: 'Eggs', requested: 2, unit: 'piece', deducted: 2, remaining: 0, status: 'deducted' },
      ],
    })

    renderPage()
    await screen.findByText('Garlic Lemon Pasta')
    await user.click(screen.getAllByRole('button', { name: 'Approve Chickpea Bowl' })[0])

    expect(recipesApi.approveRecipe).toHaveBeenCalledWith(BOWL.meal_id)
    expect(
      await screen.findByText('“Chickpea Bowl” was approved and moved to “Recipe history”.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/used up, removed from inventory/)).toBeInTheDocument()
    expect(screen.queryByText('Garlic Lemon Pasta')).not.toBeInTheDocument()
    expect(screen.queryByText('Tomato Soup')).not.toBeInTheDocument()
    expect(screen.getByText('No suggestions waiting. Generate recipes above to get new meal ideas.')).toBeInTheDocument()
  })

  it('rejecting removes only that suggestion and leaves inventory unchanged', async () => {
    const user = userEvent.setup()
    recipesApi.rejectRecipe.mockResolvedValue({ ...PASTA, status: 'rejected' })

    renderPage()
    await screen.findByText('Garlic Lemon Pasta')
    await user.click(screen.getAllByRole('button', { name: 'Reject Garlic Lemon Pasta' })[0])

    expect(recipesApi.rejectRecipe).toHaveBeenCalledWith(PASTA.meal_id)
    expect(
      await screen.findByText('“Garlic Lemon Pasta” was rejected. Your inventory was not changed.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Garlic Lemon Pasta')).not.toBeInTheDocument()
    expect(screen.getByText('Chickpea Bowl')).toBeInTheDocument()
    expect(screen.getByText('Tomato Soup')).toBeInTheDocument()
  })

  it('shows empty states for a new user without history or favorites', async () => {
    const user = userEvent.setup()
    recipesApi.fetchRecipes.mockResolvedValue([])
    renderPage()

    await user.click(await screen.findByRole('tab', { name: 'Recipe history' }))
    expect(
      await screen.findByText('No cooked meals yet. Recipes you approve appear here.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Favorites' }))
    expect(
      await screen.findByText('No favorites yet. Tap the heart on a recipe to save it.'),
    ).toBeInTheDocument()
  })

  it('shows approved recipes in history with a tag filter, and favorites separately', async () => {
    const user = userEvent.setup()
    recipesApi.fetchFavoriteRecipes.mockResolvedValue([{ ...COOKED, is_favorite: true }])

    renderPage()
    await screen.findByText('Chickpea Bowl')

    await user.click(screen.getByRole('tab', { name: 'Recipe history' }))
    expect(await screen.findByText('Menemen')).toBeInTheDocument()
    expect(screen.queryByText('Chickpea Bowl')).not.toBeInTheDocument()
    expect(recipesApi.fetchRecipes).toHaveBeenLastCalledWith({
      tags: [],
      matchAll: false,
      onlyMine: true,
      statuses: ['approved'],
    })

    await user.click(screen.getByRole('button', { name: 'Vegan' }))
    await user.click(screen.getByLabelText('Match all selected tags'))
    await waitFor(() => {
      expect(recipesApi.fetchRecipes).toHaveBeenLastCalledWith({
        tags: ['vegan'],
        matchAll: true,
        onlyMine: true,
        statuses: ['approved'],
      })
    })

    await user.click(screen.getByRole('tab', { name: 'Favorites' }))
    await waitFor(() => expect(recipesApi.fetchFavoriteRecipes).toHaveBeenCalled())
    expect(await screen.findByText('Menemen')).toBeInTheDocument()
  })

  it('creates a personal recipe without putting it in cooking history', async () => {
    const user = userEvent.setup()
    const personalRecipe = suggestion(
      '55555555-5555-5555-5555-555555555555',
      'Homemade Lentil Soup',
      {
        suggestion_group_id: null,
        is_personal: true,
        is_household_shared: true,
        ingredients: [{ item_id: null, name: 'Red lentils', quantity: 1, unit: 'cup' }],
        blocks: [
          {
            block_id: 'personal_instructions',
            title: 'Instructions',
            is_assembly: false,
            steps: [
              {
                step_order: 1,
                action: 'boil',
                target_ingredients: ['Red lentils'],
                parameters: {},
                instruction_text: 'Simmer until tender.',
              },
            ],
          },
        ],
      },
    )
    recipesApi.createPersonalRecipe.mockResolvedValue(personalRecipe)
    recipesApi.fetchPersonalRecipes
      .mockResolvedValueOnce([])
      .mockResolvedValue([personalRecipe])

    renderPage()
    await screen.findByText('Chickpea Bowl')
    await user.click(screen.getByRole('tab', { name: 'My recipes' }))
    await user.click(screen.getByRole('button', { name: 'Add recipe' }))

    const form = await screen.findByRole('form', { name: 'Create personal recipe' })
    await user.type(screen.getByLabelText('Recipe title'), 'Homemade Lentil Soup')
    await user.clear(screen.getByLabelText('Prep time (minutes)'))
    await user.type(screen.getByLabelText('Prep time (minutes)'), '35')
    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'lent')
    await user.click(await screen.findByRole('option', { name: 'Red lentils' }))
    expect(screen.getByLabelText('Quantity 1')).toHaveFocus()
    await user.type(screen.getByLabelText('Instruction for step 1'), 'Simmer until tender.')
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'boil')
    await user.selectOptions(screen.getByLabelText('Add appliance'), '601')
    await user.click(
      within(screen.getByRole('group', { name: 'Ingredients used in step 1' })).getByRole(
        'button',
        { name: 'Red lentils' },
      ),
    )
    await user.click(screen.getByRole('radio', { name: /Share with Home/ }))
    await user.click(within(form).getByRole('button', { name: 'Save recipe' }))

    await waitFor(() => {
      expect(recipesApi.createPersonalRecipe).toHaveBeenCalledWith(
        expect.objectContaining({
          household_id: HOUSE.id,
          is_household_shared: true,
          title: 'Homemade Lentil Soup',
          total_prep_minutes: 35,
          ingredients: [
            {
              item_id: 501,
              name: 'Red lentils',
              quantity: null,
              unit: 'cup',
              missing: false,
            },
          ],
          required_appliances: ['Blender'],
          blocks: [
            expect.objectContaining({
              steps: [
                expect.objectContaining({
                  target_ingredients: ['Red lentils'],
                }),
              ],
            }),
          ],
        }),
      )
    })
    expect(await screen.findByText('Homemade Lentil Soup')).toBeInTheDocument()
    expect(recipesApi.fetchRecipes).not.toHaveBeenCalledWith(
      expect.objectContaining({ statuses: ['approved'] }),
    )
    expect(screen.getByText('Your recipe was saved to My recipes.')).toBeInTheDocument()
  })

  it('saves steps without a description and adds ingredient rows from the keyboard', async () => {
    const user = userEvent.setup()
    recipesApi.createPersonalRecipe.mockResolvedValue(
      suggestion('66666666-6666-6666-6666-666666666666', 'Quick Lentils', {
        suggestion_group_id: null,
        is_personal: true,
      }),
    )
    renderPage()
    await screen.findByText('Chickpea Bowl')
    await user.click(screen.getByRole('tab', { name: 'My recipes' }))
    await user.click(screen.getByRole('button', { name: 'Add recipe' }))

    const form = await screen.findByRole('form', { name: 'Create personal recipe' })
    await user.type(screen.getByLabelText('Recipe title'), 'Quick Lentils')
    await user.type(screen.getByLabelText('Prep time (minutes)'), '20')

    // Arrow keys and Enter pick a suggestion; Enter in the amount opens the next row.
    await user.type(screen.getByRole('combobox', { name: 'Ingredient 1' }), 'lent')
    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}')
    expect(screen.getByRole('combobox', { name: 'Ingredient 1' })).toHaveValue('Red lentils')
    await user.type(screen.getByLabelText('Quantity 1'), '2{Enter}')
    expect(screen.getByRole('combobox', { name: 'Ingredient 2' })).toHaveFocus()

    // A typed name that is not picked from the list is not saved.
    await user.type(screen.getByRole('combobox', { name: 'Ingredient 2' }), 'unicorn dust')
    await user.selectOptions(screen.getByLabelText('Action for step 1'), 'boil')
    await user.click(
      within(screen.getByRole('group', { name: 'Ingredients used in step 1' })).getByRole(
        'button',
        { name: 'Red lentils' },
      ),
    )
    expect(screen.getByLabelText('Instruction for step 1')).toHaveAttribute(
      'placeholder',
      'Optional. Saved as "Boil red lentils." if left empty.',
    )
    await user.click(within(form).getByRole('button', { name: 'Save recipe' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'Choose "unicorn dust" from the ingredient suggestions.',
    )
    expect(recipesApi.createPersonalRecipe).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Remove ingredient 2' }))
    // An untouched extra step is skipped instead of blocking the save.
    await user.click(within(form).getByRole('button', { name: 'Add step' }))
    await user.click(within(form).getByRole('button', { name: 'Save recipe' }))

    await waitFor(() => {
      expect(recipesApi.createPersonalRecipe).toHaveBeenCalledWith(
        expect.objectContaining({
          ingredients: [expect.objectContaining({ item_id: 501, quantity: 2 })],
          blocks: [
            expect.objectContaining({
              steps: [
                expect.objectContaining({
                  step_order: 1,
                  action: 'boil',
                  target_ingredients: ['Red lentils'],
                  instruction_text: 'Boil red lentils.',
                }),
              ],
            }),
          ],
        }),
      )
    })
  })

  it('"Cook again" copies a cooked recipe into "In progress"', async () => {
    const user = userEvent.setup()
    recipesApi.forkRecipe.mockResolvedValue({
      ...COOKED,
      meal_id: '55555555-5555-5555-5555-555555555555',
      status: 'suggested',
      suggestion_group_id: null,
    })

    renderPage()
    await screen.findByText('Chickpea Bowl')
    await user.click(screen.getByRole('tab', { name: 'Recipe history' }))
    await screen.findByText('Menemen')

    await user.click(screen.getAllByRole('button', { name: 'Cook Menemen again' })[0])

    expect(recipesApi.forkRecipe).toHaveBeenCalledWith(COOKED.meal_id)
    expect(
      await screen.findByText('A copy of “Menemen” is waiting in “In progress”.'),
    ).toBeInTheDocument()
  })

  it('shows a photo in "In progress" only on "Cook again" copies', async () => {
    api.fetchImage.mockReturnValue(new Promise(() => {}))
    const again = suggestion('55555555-5555-5555-5555-555555555555', 'Menemen', {
      suggestion_group_id: null,
      image_url: '/api/recipes/copy/photo?v=1',
    })
    recipesApi.fetchRecipes.mockResolvedValue([
      again,
      { ...BOWL, image_url: '/api/recipes/bowl/photo?v=1' },
      PASTA,
    ])
    renderPage()
    await screen.findByText('Chickpea Bowl')

    expect(screen.getAllByTestId('recipe-cover-placeholder')).toHaveLength(1)
    expect(api.fetchImage).toHaveBeenCalledTimes(1)
    expect(api.fetchImage).toHaveBeenCalledWith(again.image_url)
    expect(screen.queryByRole('button', { name: 'Add cover photo' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Edit Chickpea Bowl' }))
    expect(screen.queryByRole('group', { name: 'Photo' })).not.toBeInTheDocument()
  })

  it.each(['Recipe history', 'Favorites'])('edits a recipe and adds a photo in %s', async (tab) => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    const user = userEvent.setup()
    api.fetchImage.mockResolvedValue(new Blob(['png']))
    recipesApi.fetchFavoriteRecipes.mockResolvedValue([COOKED])
    const withPhoto = { ...COOKED, image_url: '/api/recipes/x/photo?v=1' }
    recipesApi.uploadRecipePhoto.mockRejectedValueOnce(new Error('Not suitable'))
    recipesApi.uploadRecipePhoto.mockResolvedValue(withPhoto)
    recipesApi.updateRecipe.mockResolvedValue({ ...withPhoto, title: 'Best Menemen' })
    renderPage()
    await screen.findByText('Chickpea Bowl')
    await user.click(screen.getByRole('tab', { name: tab }))
    await user.click(await screen.findByRole('button', { name: 'Edit Menemen' }))
    expect(screen.queryByRole('img', { name: 'Menemen' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('recipe-cover-placeholder')).not.toBeInTheDocument()

    const photo = new File(['png'], 'dish.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText('Recipe photo file'), photo)
    expect(screen.getByAltText('Recipe photo preview')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Best Menemen')

    // A refused photo keeps the editor open and saves nothing.
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not suitable')
    expect(recipesApi.updateRecipe).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('img', { name: 'Best Menemen' })).toBeInTheDocument()
    expect(recipesApi.uploadRecipePhoto).toHaveBeenLastCalledWith(COOKED.meal_id, photo)
    expect(recipesApi.updateRecipe).toHaveBeenCalledWith(COOKED.meal_id, {
      title: 'Best Menemen',
      ingredients: COOKED.ingredients,
    })
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('removes the photo of a cooked recipe in the editor', async () => {
    const user = userEvent.setup()
    api.fetchImage.mockReturnValue(new Promise(() => {}))
    recipesApi.fetchRecipes.mockImplementation(async ({ statuses } = {}) =>
      statuses?.includes('approved') ? [{ ...COOKED, image_url: '/api/recipes/x/photo?v=1' }] : [],
    )
    recipesApi.deleteRecipePhoto.mockResolvedValue(COOKED)
    recipesApi.updateRecipe.mockResolvedValue(COOKED)
    renderPage()
    await user.click(screen.getByRole('tab', { name: 'Recipe history' }))
    await user.click(await screen.findByRole('button', { name: 'Edit Menemen' }))
    await user.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(recipesApi.deleteRecipePhoto).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(recipesApi.updateRecipe).toHaveBeenCalled())
    expect(recipesApi.deleteRecipePhoto).toHaveBeenCalledWith(COOKED.meal_id)
    await waitFor(() =>
      expect(screen.queryByTestId('recipe-cover-placeholder')).not.toBeInTheDocument(),
    )
  })

  it('keeps generating while the user is on another page and shows the result later', async () => {
    const user = userEvent.setup()
    let finish
    recipesApi.generateRecipe.mockImplementation(
      () => new Promise((resolve) => {
        finish = resolve
      }),
    )
    renderWithOtherPage()
    await screen.findByText('Chickpea Bowl')

    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))
    expect(await screen.findByText(/Thinking of meals/)).toBeInTheDocument()

    // Leave and come back: still generating, and no second request is sent.
    await user.click(screen.getByRole('link', { name: 'Go to inventory' }))
    expect(screen.getByText('Inventory page')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Go to recipes' }))
    expect(await screen.findByText(/Thinking of meals/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Thinking of meals/ })).toBeDisabled()

    // It finishes while the user is on another page: a toast says so.
    await user.click(screen.getByRole('link', { name: 'Go to inventory' }))
    finish([SOUP])
    expect(await screen.findByText('1 new recipe idea is ready.')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'View' }))
    // The page just shows the new suggestions, without a message about them.
    expect(await screen.findByRole('tab', { name: 'In progress' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Chickpea Bowl')).toBeInTheDocument()
    expect(screen.queryByText(/approve the one you want/)).not.toBeInTheDocument()
    expect(screen.queryByText('1 new recipe idea is ready.')).not.toBeInTheDocument()
    expect(recipesApi.generateRecipe).toHaveBeenCalledTimes(1)
  })

  it('keeps a failure that happened on another page until the user comes back', async () => {
    const user = userEvent.setup()
    let fail
    recipesApi.generateRecipe.mockImplementation(
      () => new Promise((_, reject) => {
        fail = reject
      }),
    )
    renderWithOtherPage()
    await screen.findByText('Chickpea Bowl')
    await chooseMeal(user)
    await user.click(screen.getByRole('button', { name: /Regenerate recipes/ }))
    await user.click(screen.getByRole('link', { name: 'Go to inventory' }))

    fail(new Error('The recipe service is busy right now. Your inventory was not changed.'))
    expect(await screen.findByText('Recipe generation failed.')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Details' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The recipe service is busy right now.',
    )
  })
})

function renderWithOtherPage() {
  return render(
    <MemoryRouter initialEntries={['/recipes']}>
      <RecipeGenerationProvider>
        <Routes>
          <Route element={<HouseholdLayout />}>
            <Route path="/recipes" element={<RecipeGeneratorPage />} />
          </Route>
          <Route path="/inventory" element={<p>Inventory page</p>} />
        </Routes>
        <Link to="/inventory">Go to inventory</Link>
        <Link to="/recipes">Go to recipes</Link>
        <RecipeGenerationToast />
      </RecipeGenerationProvider>
    </MemoryRouter>,
  )
}
