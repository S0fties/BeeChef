import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HouseholdLayout from '../src/components/layout/HouseholdLayout.jsx'
import InventoryPage from '../src/pages/InventoryPage.jsx'

vi.mock('framer-motion', async () => import('./helpers/mockFramerMotion.jsx'))

const SAMPLE_CATALOG = [
  {
    id: 23001,
    name: 'Tomatoes',
    item_type: 'ingredient',
    category: 'VEGETABLE',
    subcategory: 'FRUITING_VEGETABLES',
    default_unit: 'g',
    created_at: '2026-11-01T10:00:00Z',
  },
  {
    id: 41001,
    name: 'Milk',
    item_type: 'ingredient',
    category: 'DAIRY_BREAKFAST',
    subcategory: 'MILK_YOGURT',
    default_unit: 'ml',
    created_at: '2026-11-01T10:00:00Z',
  },
  {
    id: 81001,
    name: 'Air Fryer',
    item_type: 'appliance',
    category: 'COOKING_APPLIANCE',
    subcategory: 'ELECTRIC_COOKER',
    default_unit: null,
    created_at: '2026-11-01T10:00:00Z',
  },
]

const INITIAL_INVENTORY = [
  {
    id: 1,
    household_id: 10,
    item_id: 23001,
    is_available: true,
    quantity: 500,
    unit: 'g',
    location: 'fridge',
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    item: SAMPLE_CATALOG[0],
  },
  {
    id: 2,
    household_id: 10,
    item_id: 81001,
    is_available: true,
    quantity: null,
    unit: null,
    location: 'counter',
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    item: SAMPLE_CATALOG[2],
  },
]

const DEFAULT_HOUSEHOLDS = [
  {
    id: 10,
    name: 'BeeChef House',
    role: 'owner',
    created_at: '2026-11-01T10:00:00Z',
  },
]

function mockFetchImplementation(inventoryState, householdsState = structuredClone(DEFAULT_HOUSEHOLDS)) {
  return vi.fn(async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase()
    const urlStr = String(url)

    // GET /api/v1/households
    if (urlStr.endsWith('/api/v1/households') && method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => [...householdsState],
      }
    }

    // POST /api/v1/households
    if (urlStr.endsWith('/api/v1/households') && method === 'POST') {
      const body = JSON.parse(options.body)
      const created = {
        id: 20 + householdsState.length,
        name: body.name,
        role: 'owner',
        created_at: '2026-11-02T10:00:00Z',
      }
      householdsState.push(created)
      return {
        ok: true,
        status: 201,
        json: async () => created,
      }
    }

    // GET /api/v1/inventory
    if (urlStr.includes('/api/v1/inventory') && method === 'GET') {
      const queryPart = urlStr.split('?')[1] || ''
      const params = new URLSearchParams(queryPart)
      const requestedHouseholdId = params.get('household_id')
      const filtered = requestedHouseholdId
        ? inventoryState.filter((e) => e.household_id === Number(requestedHouseholdId))
        : [...inventoryState]
      return {
        ok: true,
        status: 200,
        json: async () => filtered,
      }
    }

    // GET /api/v1/items
    if (urlStr.includes('/api/v1/items') && method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => SAMPLE_CATALOG,
      }
    }

    // POST /api/v1/inventory
    if (urlStr.endsWith('/api/v1/inventory') && method === 'POST') {
      const body = JSON.parse(options.body)
      const catalogItem = SAMPLE_CATALOG.find((c) => c.id === body.item_id)
      const created = {
        id: 99,
        household_id: body.household_id || 10,
        item_id: body.item_id,
        is_available: body.is_available,
        quantity: body.quantity,
        unit: body.unit,
        location: body.location,
        created_at: '2026-11-02T10:00:00Z',
        updated_at: '2026-11-02T10:00:00Z',
        item: catalogItem,
      }
      inventoryState.push(created)
      return {
        ok: true,
        status: 201,
        json: async () => created,
      }
    }

    // PATCH /api/v1/inventory/:id
    if (urlStr.includes('/api/v1/inventory/') && method === 'PATCH') {
      const id = Number(urlStr.split('/api/v1/inventory/')[1].split('?')[0])
      const body = JSON.parse(options.body)
      const idx = inventoryState.findIndex((e) => e.id === id)
      const updated = {
        ...inventoryState[idx],
        ...body,
      }
      inventoryState[idx] = updated
      return {
        ok: true,
        status: 200,
        json: async () => updated,
      }
    }

    // DELETE /api/v1/inventory/:id
    if (urlStr.includes('/api/v1/inventory/') && method === 'DELETE') {
      const id = Number(urlStr.split('/api/v1/inventory/')[1].split('?')[0])
      const idx = inventoryState.findIndex((e) => e.id === id)
      if (idx !== -1) inventoryState.splice(idx, 1)
      return {
        ok: true,
        status: 204,
        json: async () => null,
      }
    }

    return {
      ok: true,
      status: 200,
      json: async () => ([]),
    }
  })
}

// InventoryPage reads the active house from HouseholdLayout, which also renders
// the household switcher, so it is always rendered inside that layout route.
function renderInventory(before = null) {
  return render(
    <>
      {before}
      <MemoryRouter>
        <Routes>
          <Route element={<HouseholdLayout />}>
            <Route path="/" element={<InventoryPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </>,
  )
}

describe('InventoryPage UI and API integration', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('access_token', 'fake-jwt-token')
  })

  it('renders existing inventory items and filters by type, search, and location', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    vi.stubGlobal('fetch', mockFetchImplementation(state))

    renderInventory()

    // Wait for initial inventory items to appear
    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
      expect(screen.getByText('Air Fryer')).toBeInTheDocument()
    })

    // Filter by Appliances tab
    await user.click(screen.getByRole('tab', { name: 'Appliances' }))
    expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
    expect(screen.getByText('Air Fryer')).toBeInTheDocument()

    // Back to All Items tab
    await user.click(screen.getByRole('tab', { name: 'All Items' }))
    expect(screen.getByText('Tomatoes')).toBeInTheDocument()

    // Filter by search input
    const searchInput = screen.getByLabelText('Search inventory items')
    await user.type(searchInput, 'tom')
    expect(screen.getByText('Tomatoes')).toBeInTheDocument()
    expect(screen.queryByText('Air Fryer')).not.toBeInTheDocument()

    await user.clear(searchInput)

    // Filter by storage location pill
    await user.click(screen.getByRole('button', { name: 'Counter' }))
    expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
    expect(screen.getByText('Air Fryer')).toBeInTheDocument()
  })

  it('does not show an out-of-stock summary, even when something has run out', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    vi.stubGlobal('fetch', mockFetchImplementation(state))

    renderInventory()
    await waitFor(() => {
      expect(screen.getByText('Air Fryer')).toBeInTheDocument()
    })
    // No stats dashboard and no note while everything is in stock
    expect(screen.queryByText('Total Items')).not.toBeInTheDocument()
    expect(screen.queryByTestId('out-of-stock-note')).not.toBeInTheDocument()

    // Running out of an item still adds no summary line
    await user.click(screen.getByRole('button', { name: 'Toggle Air Fryer availability' }))
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Toggle Air Fryer availability' }),
      ).toHaveTextContent('Out of Stock')
    })
    expect(screen.queryByTestId('out-of-stock-note')).not.toBeInTheDocument()
    expect(screen.queryByText('1 item')).not.toBeInTheDocument()
  })

  it('adds a catalog item through the in-page edit mode with collapsed categories', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    const fetchMock = mockFetchImplementation(state)
    vi.stubGlobal('fetch', fetchMock)

    renderInventory()

    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
    })

    // Enter edit mode (no dialog is opened)
    await user.click(screen.getByRole('button', { name: /Edit Inventory/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Categories are collapsed by default
    const dairyHeader = await screen.findByRole('button', { name: /Dairy & Breakfast/i })
    expect(dairyHeader).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Milk')).not.toBeInTheDocument()

    // Expand Dairy and bump Milk twice (+100 ml step)
    await user.click(dairyHeader)
    expect(dairyHeader).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Increase Milk' }))
    await user.click(screen.getByRole('button', { name: 'Increase Milk' }))
    expect(screen.getByLabelText('Milk quantity')).toHaveValue(200)
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    // Back to normal view with the new card
    await waitFor(() => {
      expect(screen.getByText('Milk')).toBeInTheDocument()
      expect(screen.getByText('200 ml')).toBeInTheDocument()
    })
    const postCall = fetchMock.mock.calls.find(
      ([url, opts]) => String(url).endsWith('/api/v1/inventory') && opts?.method === 'POST',
    )
    expect(JSON.parse(postCall[1].body)).toMatchObject({
      item_id: 41001,
      quantity: 200,
      unit: 'ml',
      is_available: true,
      location: 'fridge',
    })
  })

  it('updates existing stock in edit mode and lets search auto-expand categories', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    const fetchMock = mockFetchImplementation(state)
    vi.stubGlobal('fetch', fetchMock)

    renderInventory()
    await waitFor(() => {
      expect(screen.getByText('500 g')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Edit Inventory/i }))
    await user.type(await screen.findByLabelText('Search catalog'), 'tom')

    // Matching category opens automatically while searching
    const qtyInput = await screen.findByLabelText('Tomatoes quantity')
    expect(qtyInput).toHaveValue(500)
    await user.click(screen.getByRole('button', { name: 'Decrease Tomatoes' }))
    expect(qtyInput).toHaveValue(400)

    // Appliance toggle (search for it)
    await user.clear(screen.getByLabelText('Search catalog'))
    await user.type(screen.getByLabelText('Search catalog'), 'air')
    const toggle = await screen.findByRole('switch', { name: 'Toggle Air Fryer' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')

    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(screen.getByText('400 g')).toBeInTheDocument()
    })
    const patchBodies = fetchMock.mock.calls
      .filter(([, opts]) => opts?.method === 'PATCH')
      .map(([url, opts]) => [String(url), JSON.parse(opts.body)])
    expect(patchBodies).toEqual(
      expect.arrayContaining([
        [expect.stringContaining('/api/v1/inventory/1'), { quantity: 400, is_available: true }],
        [expect.stringContaining('/api/v1/inventory/2'), { quantity: null, is_available: false }],
      ]),
    )
  })

  it('keeps only one category expanded at a time in edit mode', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', mockFetchImplementation(structuredClone(INITIAL_INVENTORY)))

    renderInventory()
    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
    })
    await user.click(screen.getByRole('button', { name: /Edit Inventory/i }))

    const vegHeader = await screen.findByRole('button', { name: /Vegetable/i })
    const dairyHeader = screen.getByRole('button', { name: /Dairy & Breakfast/i })

    await user.click(vegHeader)
    expect(vegHeader).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByLabelText('Tomatoes quantity')).toBeInTheDocument()

    // Opening another category collapses the previous one
    await user.click(dairyHeader)
    expect(dairyHeader).toHaveAttribute('aria-expanded', 'true')
    expect(vegHeader).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Tomatoes quantity')).not.toBeInTheDocument()

    // Clicking the open category again collapses it
    await user.click(dairyHeader)
    expect(dairyHeader).toHaveAttribute('aria-expanded', 'false')
  })

  it('discards staged edit-mode changes without calling the API', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    const fetchMock = mockFetchImplementation(state)
    vi.stubGlobal('fetch', fetchMock)

    renderInventory(
      <header data-testid="main-nav-header">
        <nav aria-label="Main navigation">Nav</nav>
      </header>,
    )
    await waitFor(() => {
      expect(screen.getByText('500 g')).toBeInTheDocument()
    })

    const navHeader = screen.getByTestId('main-nav-header')
    expect(navHeader).not.toHaveStyle({ visibility: 'hidden' })

    await user.click(screen.getByRole('button', { name: /Edit Inventory/i }))
    expect(navHeader).toHaveStyle({ visibility: 'hidden', pointerEvents: 'none' })
    expect(navHeader).toHaveAttribute('aria-hidden', 'true')

    await user.click(await screen.findByRole('button', { name: /Vegetable/i }))
    await user.click(screen.getByRole('button', { name: 'Increase Tomatoes' }))
    expect(screen.getByLabelText('Tomatoes quantity')).toHaveValue(600)

    await user.click(screen.getByRole('button', { name: 'Discard' }))

    expect(navHeader).not.toHaveStyle({ visibility: 'hidden' })
    expect(navHeader).not.toHaveAttribute('aria-hidden')
    expect(screen.getByText('500 g')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([, opts]) => ['POST', 'PATCH'].includes(opts?.method)),
    ).toBe(false)
  })

  it('edits an existing item via Edit Item modal and updates its display', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    vi.stubGlobal('fetch', mockFetchImplementation(state))

    renderInventory()

    await waitFor(() => {
      expect(screen.getByText('500 g')).toBeInTheDocument()
    })

    // Click Edit on Tomatoes
    await user.click(screen.getByRole('button', { name: 'Edit Tomatoes' }))
    const editDialog = await screen.findByRole('dialog', { name: /Edit Tomatoes/i })

    const qtyInput = within(editDialog).getByLabelText('Quantity')
    await user.clear(qtyInput)
    await user.type(qtyInput, '750')

    await user.click(within(editDialog).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(screen.getByText('750 g')).toBeInTheDocument()
    })
  })

  it('asks for a valid quantity when it is cleared and keeps the old value', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetchImplementation(structuredClone(INITIAL_INVENTORY))
    vi.stubGlobal('fetch', fetchMock)
    renderInventory()

    await user.click(await screen.findByRole('button', { name: 'Edit Tomatoes' }))
    const dialog = await screen.findByRole('dialog', { name: /Edit Tomatoes/i })
    await user.clear(within(dialog).getByLabelText('Quantity'))
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Please enter a valid quantity.')
    expect(fetchMock.mock.calls.some(([, opts]) => opts?.method === 'PATCH')).toBe(false)
    expect(screen.getByText('500 g')).toBeInTheDocument()
  })

  it('changes the availability and location of an appliance', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetchImplementation(structuredClone(INITIAL_INVENTORY))
    vi.stubGlobal('fetch', fetchMock)
    renderInventory()

    await user.click(await screen.findByRole('button', { name: 'Edit Air Fryer' }))
    const dialog = await screen.findByRole('dialog', { name: /Edit Air Fryer/i })
    await user.click(within(dialog).getByRole('checkbox', { name: 'Available in household' }))
    await user.selectOptions(within(dialog).getByLabelText('Storage Location'), 'pantry')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const patch = fetchMock.mock.calls.find(([, opts]) => opts?.method === 'PATCH')
    expect(JSON.parse(patch[1].body)).toMatchObject({ is_available: false, location: 'pantry' })
  })

  it('shows the empty state on the Appliances tab of a new household', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', mockFetchImplementation([]))
    renderInventory()

    await screen.findByText('Your pantry inventory is empty')
    await user.click(screen.getByRole('tab', { name: 'Appliances' }))

    expect(screen.getByText('Your pantry inventory is empty')).toBeInTheDocument()
    expect(screen.queryByTestId('appliances-section')).not.toBeInTheDocument()
  })

  it('reports a lost connection while saving and keeps the saved quantity', async () => {
    const user = userEvent.setup()
    const online = mockFetchImplementation(structuredClone(INITIAL_INVENTORY))
    vi.stubGlobal(
      'fetch',
      vi.fn((url, options) =>
        options?.method === 'PATCH'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : online(url, options),
      ),
    )
    renderInventory()

    await user.click(await screen.findByRole('button', { name: 'Edit Tomatoes' }))
    const dialog = await screen.findByRole('dialog', { name: /Edit Tomatoes/i })
    await user.clear(within(dialog).getByLabelText('Quantity'))
    await user.type(within(dialog).getByLabelText('Quantity'), '750')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Failed to fetch')
    expect(screen.getByText('500 g')).toBeInTheDocument()
    expect(screen.queryByText('750 g')).not.toBeInTheDocument()
  })

  it('deletes an item via Delete Item confirmation modal', async () => {
    const user = userEvent.setup()
    const state = structuredClone(INITIAL_INVENTORY)
    vi.stubGlobal('fetch', mockFetchImplementation(state))

    renderInventory()

    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
    })

    // Click Delete on Tomatoes
    await user.click(screen.getByRole('button', { name: 'Delete Tomatoes' }))
    const deleteDialog = await screen.findByRole('dialog', { name: /Remove Tomatoes\?/i })

    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete Item' }))

    await waitFor(() => {
      expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
    })
  })

  it('shows household creation onboarding when user has no household and creates one', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetchImplementation([], [])
    vi.stubGlobal('fetch', fetchMock)

    renderInventory()

    await waitFor(() => {
      expect(screen.getByText('No Household Found')).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /Edit Inventory/i })).toBeDisabled()

    await user.type(screen.getByLabelText('Household name'), 'My Cozy Kitchen')
    await user.click(screen.getByRole('button', { name: 'Create Household' }))

    await waitFor(() => {
      expect(screen.getByText('My Cozy Kitchen')).toBeInTheDocument()
      expect(screen.getByText('Your pantry inventory is empty')).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /Edit Inventory/i })).toBeEnabled()

    const createHouseholdCall = fetchMock.mock.calls.find(
      ([url, opts]) => String(url).endsWith('/api/v1/households') && opts?.method === 'POST',
    )
    expect(createHouseholdCall).toBeDefined()
    expect(JSON.parse(createHouseholdCall[1].body)).toEqual({ name: 'My Cozy Kitchen' })
  })

  it('allows switching between multiple households and reloads inventory', async () => {
    const user = userEvent.setup()
    const households = [
      { id: 10, name: 'Main House', role: 'owner', created_at: '2026-11-01T10:00:00Z' },
      { id: 20, name: 'Summer Flat', role: 'member', created_at: '2026-11-02T10:00:00Z' },
    ]
    const state = [
      ...structuredClone(INITIAL_INVENTORY),
      {
        id: 3,
        household_id: 20,
        item_id: 41001,
        is_available: true,
        quantity: 1000,
        unit: 'ml',
        location: 'fridge',
        created_at: '2026-11-02T10:00:00Z',
        updated_at: '2026-11-02T10:00:00Z',
        item: SAMPLE_CATALOG[1],
      },
    ]
    const fetchMock = mockFetchImplementation(state, households)
    vi.stubGlobal('fetch', fetchMock)

    renderInventory()

    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
    })
    expect(screen.queryByText('Milk')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Choose household' }))
    await user.click(screen.getByRole('option', { name: /Summer Flat/ }))

    await waitFor(() => {
      expect(screen.getByText('Milk')).toBeInTheDocument()
    })
    expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/api/v1/inventory?household_id=20')),
    ).toBe(true)
  })

  it('groups ingredients by category or location and keeps appliances in a bottom section', async () => {
    const user = userEvent.setup()
    const lemonItem = {
      id: 11001,
      name: 'Lemon',
      item_type: 'ingredient',
      category: 'FRUIT',
      subcategory: 'CITRUS',
      default_unit: 'piece',
      created_at: '2026-11-01T10:00:00Z',
    }
    const state = [
      ...structuredClone(INITIAL_INVENTORY),
      {
        id: 3,
        household_id: 10,
        item_id: 11001,
        is_available: true,
        quantity: 4,
        unit: 'piece',
        location: 'counter',
        created_at: '2026-11-01T10:00:00Z',
        updated_at: '2026-11-01T10:00:00Z',
        item: lemonItem,
      },
    ]
    vi.stubGlobal('fetch', mockFetchImplementation(state))

    renderInventory()

    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
      expect(screen.getByText('Lemon')).toBeInTheDocument()
    })

    // Default grouping: By Category for ingredients, Appliances separated at bottom
    const fruitGroup = screen.getByTestId('inventory-group-FRUIT')
    expect(within(fruitGroup).getByRole('heading', { name: 'Fruit' })).toBeInTheDocument()
    expect(within(fruitGroup).getByText('Lemon')).toBeInTheDocument()

    const vegGroup = screen.getByTestId('inventory-group-VEGETABLE')
    expect(within(vegGroup).getByRole('heading', { name: 'Vegetable' })).toBeInTheDocument()
    expect(within(vegGroup).getByText('Tomatoes')).toBeInTheDocument()
    expect(within(vegGroup).queryByText('Air Fryer')).not.toBeInTheDocument()

    const appliancesSection = screen.getByTestId('appliances-section')
    expect(
      within(appliancesSection).getByRole('heading', { name: /Kitchen Appliances & Tools/i }),
    ).toBeInTheDocument()
    expect(within(appliancesSection).getByText('Air Fryer')).toBeInTheDocument()
    const airFryerImg = within(appliancesSection).getByRole('img', { name: 'Air Fryer' })
    expect(airFryerImg).toHaveAttribute('src', '/images/appliances/air-fryer.svg')

    // Switch to By Location grouping
    await user.click(screen.getByRole('button', { name: 'By Location' }))

    const fridgeGroup = screen.getByTestId('inventory-group-fridge')
    expect(within(fridgeGroup).getByRole('heading', { name: 'Fridge' })).toBeInTheDocument()
    expect(within(fridgeGroup).getByText('Tomatoes')).toBeInTheDocument()

    const counterGroup = screen.getByTestId('inventory-group-counter')
    expect(within(counterGroup).getByRole('heading', { name: 'Counter' })).toBeInTheDocument()
    expect(within(counterGroup).getByText('Lemon')).toBeInTheDocument()
    expect(within(counterGroup).queryByText('Air Fryer')).not.toBeInTheDocument()
  })

  it('shows the household switcher on top and locks it while editing the inventory', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', mockFetchImplementation(structuredClone(INITIAL_INVENTORY)))

    renderInventory()
    await waitFor(() => {
      expect(screen.getByText('Tomatoes')).toBeInTheDocument()
    })

    const switcher = screen.getByRole('button', { name: 'Choose household' })
    expect(switcher).toHaveTextContent('BeeChef House')
    expect(switcher).toBeEnabled()

    // Switching house mid-edit would save the staged changes into the wrong house.
    await user.click(screen.getByRole('button', { name: /Edit Inventory/i }))
    expect(screen.getByRole('button', { name: 'Choose household' })).toBeDisabled()

  })
})