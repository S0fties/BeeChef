import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RecipeGeneratorPage from '../src/pages/RecipeGeneratorPage.jsx'
import * as recipesApi from '../src/api/recipes.js'
import { useHouseholds } from '../src/hooks/useHouseholds.js'
import { api } from '../src/services/api'

vi.mock('../src/context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 1, email: 'chef@example.com', name: 'Bee', surname: 'Chef', user_name: 'beechef' },
  }),
}))

vi.mock('../src/hooks/useHouseholds.js', () => ({
  useHouseholds: vi.fn(),
}))

vi.mock('../src/services/api', () => ({
  api: { listHouseholdMembers: vi.fn() },
}))

vi.mock('../src/api/recipes.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    generateRecipe: vi.fn(),
    fetchRecipes: vi.fn(),
    fetchFavoriteRecipes: vi.fn(),
    forkRecipe: vi.fn(),
    updateRecipe: vi.fn(),
    deleteRecipe: vi.fn(),
    addFavoriteMeal: vi.fn(),
    removeFavoriteMeal: vi.fn(),
  }
})

const HOUSE = { id: 10, name: 'Home', role: 'member' }
const OTHER_HOUSE = { id: 20, name: 'Cabin', role: 'member' }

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

function renderPage() {
  // A new element each time: re-rendering the identical element object would
  // make React skip the update, and the mocked hook is not state-driven.
  const ui = () => (
    <MemoryRouter>
      <RecipeGeneratorPage />
    </MemoryRouter>
  )
  const result = render(ui())
  return { ...result, rerenderPage: () => result.rerender(ui()) }
}

const sampleModularRecipe = {
  meal_id: '11111111-1111-1111-1111-111111111111',
  user_id: 2,
  title: 'Mediterranean Chickpea Bowl',
  total_prep_minutes: 20,
  tags: ['vegan', 'quick'],
  is_public: true,
  is_favorite: false,
  created_at: '2026-12-02T12:00:00Z',
  blocks: [
    {
      block_id: 'prep_chickpeas',
      title: 'Crisp Chickpeas',
      is_assembly: false,
      steps: [
        {
          step_order: 1,
          action: 'roast',
          target_ingredients: ['chickpeas', 'olive oil'],
          parameters: { duration_sec: 900, heat_level: 'high', thickness_cm: null, target_block_ids: null },
          instruction_text: 'Roast chickpeas until crisp.',
        },
      ],
    },
    {
      block_id: 'assemble_bowl',
      title: 'Assemble Bowl',
      is_assembly: true,
      steps: [
        {
          step_order: 1,
          action: 'assemble',
          target_ingredients: ['greens', 'tahini'],
          parameters: { target_block_ids: ['prep_chickpeas'], duration_sec: 60 },
          instruction_text: 'Toss greens with tahini and top with roasted chickpeas.',
        },
      ],
    },
  ],
}

const generatedRecipe = {
  ...sampleModularRecipe,
  meal_id: '22222222-2222-2222-2222-222222222222',
  user_id: 1,
  title: 'Garlic Lemon Pasta',
  tags: ['vegetarian', 'pasta'],
  is_public: false,
}

beforeEach(() => {
  vi.resetAllMocks()
  recipesApi.fetchRecipes.mockResolvedValue([sampleModularRecipe])
  recipesApi.fetchFavoriteRecipes.mockResolvedValue([])
  mockHouseholds()
  api.listHouseholdMembers.mockImplementation(async (householdId) =>
    householdId === OTHER_HOUSE.id ? OTHER_HOUSE_MEMBERS : HOUSE_MEMBERS,
  )
})

describe('RecipeGeneratorPage', () => {
  it('renders modular blocks and step parameters when expanded', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Mediterranean Chickpea Bowl')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Inspect blocks/i }))

    const card = screen.getByTestId(`modular-recipe-card-${sampleModularRecipe.meal_id}`)
    expect(within(card).getByText('#prep_chickpeas')).toBeInTheDocument()
    expect(within(card).getByText('Prep Block')).toBeInTheDocument()
    expect(within(card).getByText('Assembly Block')).toBeInTheDocument()
    expect(within(card).getByText('roast')).toBeInTheDocument()
    expect(within(card).getByText('15m')).toBeInTheDocument()
    expect(within(card).getByText('high')).toBeInTheDocument()
    expect(within(card).getByText('Uses: prep_chickpeas')).toBeInTheDocument()
  })

  it('lists household members as unselected toggle buttons', async () => {
    renderPage()

    const bee = await screen.findByRole('button', { name: /Bee Chef/ })
    const sam = screen.getByRole('button', { name: /Sam Cook/ })

    expect(api.listHouseholdMembers).toHaveBeenCalledWith(HOUSE.id)
    expect(bee).toHaveAttribute('aria-pressed', 'false')
    expect(sam).toHaveAttribute('aria-pressed', 'false')
  })

  it('generates without preferences when no member is selected', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue(generatedRecipe)

    renderPage()
    await screen.findByText('Mediterranean Chickpea Bowl')

    await user.type(screen.getByLabelText('Recipe prompt'), 'Make a garlic lemon pasta')
    await user.click(screen.getByRole('button', { name: 'Generate Recipe' }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        prompt: 'Make a garlic lemon pasta',
        household_id: null,
        member_ids: [],
        is_public: false,
      })
    })
    expect(await screen.findByText('Garlic Lemon Pasta')).toBeInTheDocument()
  })

  it('sends the household and the selected member ids when generating', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue(generatedRecipe)

    renderPage()
    const sam = await screen.findByRole('button', { name: /Sam Cook/ })
    await user.click(sam)
    expect(sam).toHaveAttribute('aria-pressed', 'true')

    await user.type(screen.getByLabelText('Recipe prompt'), 'Make a garlic lemon pasta')
    await user.click(screen.getByRole('button', { name: 'Generate Recipe' }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        prompt: 'Make a garlic lemon pasta',
        household_id: HOUSE.id,
        member_ids: [2],
        is_public: false,
      })
    })
    expect(await screen.findByText('Garlic Lemon Pasta')).toBeInTheDocument()
  })

  it('lets a selected member be deselected again', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue(generatedRecipe)

    renderPage()
    const bee = await screen.findByRole('button', { name: /Bee Chef/ })
    await user.click(bee)
    await user.click(bee)
    expect(bee).toHaveAttribute('aria-pressed', 'false')

    await user.type(screen.getByLabelText('Recipe prompt'), 'Soup please')
    await user.click(screen.getByRole('button', { name: 'Generate Recipe' }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        prompt: 'Soup please',
        household_id: null,
        member_ids: [],
        is_public: false,
      })
    })
  })

  it('clears the selection when the active household changes', async () => {
    const user = userEvent.setup()
    recipesApi.generateRecipe.mockResolvedValue(generatedRecipe)

    const { rerenderPage } = renderPage()
    await user.click(await screen.findByRole('button', { name: /Sam Cook/ }))

    mockHouseholds(OTHER_HOUSE, [HOUSE, OTHER_HOUSE])
    rerenderPage()

    // Sam is a member of both houses, but the selection belongs to the first one.
    const sam = await screen.findByRole('button', { name: /Sam Cook/ })
    await screen.findByRole('button', { name: /Ada Baker/ })
    expect(api.listHouseholdMembers).toHaveBeenCalledWith(OTHER_HOUSE.id)
    expect(sam).toHaveAttribute('aria-pressed', 'false')

    await user.type(screen.getByLabelText('Recipe prompt'), 'Stew')
    await user.click(screen.getByRole('button', { name: 'Generate Recipe' }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        prompt: 'Stew',
        household_id: null,
        member_ids: [],
        is_public: false,
      })
    })
  })

  it('points to the household page and still generates when the user has no house', async () => {
    const user = userEvent.setup()
    mockHouseholds(null, [])
    recipesApi.generateRecipe.mockResolvedValue(generatedRecipe)

    renderPage()
    await screen.findByText('Mediterranean Chickpea Bowl')

    expect(screen.getByRole('link', { name: 'Create or join a house' })).toHaveAttribute(
      'href',
      '/household',
    )
    expect(api.listHouseholdMembers).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Recipe prompt'), 'Make a garlic lemon pasta')
    await user.click(screen.getByRole('button', { name: 'Generate Recipe' }))

    await waitFor(() => {
      expect(recipesApi.generateRecipe).toHaveBeenCalledWith({
        prompt: 'Make a garlic lemon pasta',
        household_id: null,
        member_ids: [],
        is_public: false,
      })
    })
  })

  it('no longer offers tag chips for generation, only for filtering', async () => {
    renderPage()
    await screen.findByText('Mediterranean Chickpea Bowl')

    expect(screen.queryByText('Target tags (optional)')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Vegan' })).toHaveLength(1)
  })

  it('filters by tags with match_all toggle, forks, and favorites recipes', async () => {
    const user = userEvent.setup()
    recipesApi.addFavoriteMeal.mockResolvedValue({
      meal_id: sampleModularRecipe.meal_id,
      user_id: 1,
      is_favorite: true,
    })
    recipesApi.forkRecipe.mockResolvedValue({
      ...sampleModularRecipe,
      meal_id: '33333333-3333-3333-3333-333333333333',
      user_id: 1,
      is_public: false,
    })

    renderPage()
    await screen.findByText('Mediterranean Chickpea Bowl')

    // Toggle tag filter & match all (the filter row is now the only set of tag buttons)
    await user.click(screen.getByRole('button', { name: 'Vegan' }))
    await user.click(screen.getByLabelText('Match all selected tags'))

    await waitFor(() => {
      expect(recipesApi.fetchRecipes).toHaveBeenLastCalledWith({
        tags: ['vegan'],
        matchAll: true,
        onlyMine: false,
      })
    })

    // Favorite and fork
    await user.click(screen.getByRole('button', { name: 'Favorite' }))
    expect(recipesApi.addFavoriteMeal).toHaveBeenCalledWith(sampleModularRecipe.meal_id)

    await user.click(screen.getByRole('button', { name: 'Fork recipe' }))
    expect(recipesApi.forkRecipe).toHaveBeenCalledWith(sampleModularRecipe.meal_id)
  })
})