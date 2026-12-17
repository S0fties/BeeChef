import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HouseholdContext } from '../src/context/HouseHoldContext.js'
import ShoppingPage from '../src/pages/ShoppingPage.jsx'
import { api } from '../src/services/api'
import * as inventoryApi from '../src/api/inventory.js'

vi.mock('../src/services/api', () => ({
  api: {
    getShoppingList: vi.fn(),
    generateShoppingList: vi.fn(),
    addShoppingListEntry: vi.fn(),
    updateShoppingListEntry: vi.fn(),
    removeShoppingListEntry: vi.fn(),
    clearShoppingList: vi.fn(),
    completeShoppingList: vi.fn(),
    listShoppingHistory: vi.fn(),
    readdShoppingTrip: vi.fn(),
    deleteShoppingTrip: vi.fn(),
  },
}))

vi.mock('../src/api/inventory.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    fetchCatalogItems: vi.fn(),
    fetchInventoryEntries: vi.fn(),
    createCatalogItem: vi.fn(),
  }
})

const household = { id: 7, name: 'Bee Home', role: 'owner' }

const catalogItems = [
  { id: 11001, name: 'Lemon', item_type: 'ingredient', category: 'FRUIT', default_unit: 'piece' },
  { id: 23001, name: 'Tomatoes', item_type: 'ingredient', category: 'VEGETABLE', default_unit: 'g' },
  { id: 41001, name: 'Milk', item_type: 'ingredient', category: 'DAIRY_BREAKFAST', default_unit: 'ml' },
  { id: 81001, name: 'Air Fryer', item_type: 'appliance', category: 'COOKING_APPLIANCE', default_unit: null },
]

function makeEntry(id, item, { is_bought = false, is_manual = false } = {}) {
  return {
    id,
    item_id: item.id,
    quantity: null,
    unit: null,
    is_bought,
    is_manual,
    created_at: '2026-12-17T10:00:00Z',
    updated_at: '2026-12-17T10:00:00Z',
    item,
  }
}

function renderShoppingPage(activeHousehold = household) {
  return render(
    <MemoryRouter>
      <HouseholdContext.Provider
        value={{
          households: activeHousehold ? [activeHousehold] : [],
          activeHousehold,
          selectHousehold: vi.fn(),
          reload: vi.fn(),
          loading: false,
          error: '',
          setSwitchLocked: vi.fn(),
        }}
      >
        <ShoppingPage />
      </HouseholdContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  inventoryApi.fetchCatalogItems.mockResolvedValue(catalogItems)
  inventoryApi.fetchInventoryEntries.mockResolvedValue([])
  api.getShoppingList.mockResolvedValue(null)
  api.listShoppingHistory.mockResolvedValue([])
})

describe('ShoppingPage UX overhaul', () => {
  it('quick-adds an ingredient via search without a quantity dialog', async () => {
    const user = userEvent.setup()
    api.addShoppingListEntry.mockResolvedValue({
      id: 1,
      household_id: household.id,
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:00:00Z',
      entries: [makeEntry(10, catalogItems[1], { is_manual: true })],
    })

    renderShoppingPage()

    const searchInput = await screen.findByLabelText('Add an ingredient')
    await user.type(searchInput, 'Tom')

    const option = await screen.findByRole('option', { name: /Tomatoes/i })
    await user.click(option)

    await waitFor(() => {
      expect(api.addShoppingListEntry).toHaveBeenCalledWith(household.id, { item_id: 23001 })
    })
    expect(await screen.findByText('Tomatoes')).toBeInTheDocument()
    expect(screen.queryByText(/Amount not set/i)).not.toBeInTheDocument()
  })

  it('copies the shopping list line by line and shows Copied feedback', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    api.getShoppingList.mockResolvedValue({
      id: 1,
      household_id: household.id,
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:00:00Z',
      entries: [
        makeEntry(10, catalogItems[1], { is_manual: false }),
        makeEntry(11, catalogItems[2], { is_manual: true }),
      ],
    })

    renderShoppingPage()

    const copyBtn = await screen.findByRole('button', { name: /Copy/i })
    await user.click(copyBtn)

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('- Milk\n- Tomatoes')
    })
    expect(screen.getByRole('button', { name: /Copied!/i })).toBeInTheDocument()
  })

  it('shows confirmation dialog on Clear when unbought items exist, but clears directly when all items are bought', async () => {
    const user = userEvent.setup()
    api.clearShoppingList.mockResolvedValue(null)
    api.getShoppingList.mockResolvedValue({
      id: 1,
      household_id: household.id,
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:00:00Z',
      entries: [makeEntry(10, catalogItems[1], { is_bought: false })],
    })

    const { unmount } = renderShoppingPage()

    await user.click(await screen.findByRole('button', { name: /^Clear$/i }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(api.clearShoppingList).not.toHaveBeenCalled()

    unmount()

    api.getShoppingList.mockResolvedValue({
      id: 1,
      household_id: household.id,
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:00:00Z',
      entries: [makeEntry(10, catalogItems[1], { is_bought: true })],
    })

    renderShoppingPage()

    await user.click(await screen.findByRole('button', { name: /^Clear$/i }))
    await waitFor(() => {
      expect(api.clearShoppingList).toHaveBeenCalledWith(household.id)
    })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('completes a shopping trip with optional inventory sync and updates Past trips', async () => {
    const user = userEvent.setup()
    api.getShoppingList.mockResolvedValue({
      id: 1,
      household_id: household.id,
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:00:00Z',
      entries: [
        makeEntry(10, catalogItems[1], { is_bought: true }),
        makeEntry(11, catalogItems[2], { is_bought: false, is_manual: true }),
      ],
    })
    api.completeShoppingList.mockResolvedValue({
      trip: {
        id: 50,
        household_id: household.id,
        completed_by_user_id: 1,
        completed_by_name: 'Yasir Goktepe',
        synced_to_inventory: true,
        completed_at: '2026-12-17T12:30:00Z',
        items: [
          {
            id: 90,
            item_id: 23001,
            item_name: 'Tomatoes',
            category: 'VEGETABLE',
            quantity: null,
            unit: null,
            added_to_inventory: true,
            item: catalogItems[1],
          },
        ],
      },
      remaining_list: {
        id: 1,
        household_id: household.id,
        created_at: '2026-12-17T10:00:00Z',
        updated_at: '2026-12-17T12:30:00Z',
        entries: [makeEntry(11, catalogItems[2], { is_bought: false, is_manual: true })],
      },
      synced_inventory_count: 1,
    })

    renderShoppingPage()

    await user.click(await screen.findByRole('button', { name: /Complete shopping \(1 bought\)/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Complete & add 1 to inventory/i }))

    await waitFor(() => {
      expect(api.completeShoppingList).toHaveBeenCalledWith(household.id, {
        sync_to_inventory: true,
        keep_unbought: true,
        items: [
          {
            entry_id: 10,
            add_to_inventory: true,
            quantity: null,
            unit: null,
            location: null,
          },
        ],
      })
    })

    expect(await screen.findByText(/1 item added to your inventory/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View inventory/i })).toHaveAttribute('href', '/inventory')

    await user.click(screen.getByRole('tab', { name: /Past trips/i }))
    expect(await screen.findByText(/Completed by Yasir Goktepe/i)).toBeInTheDocument()
    expect(screen.getByText(/Added to inventory/i)).toBeInTheDocument()
  })

  it('re-adds items from a past trip back to the active list', async () => {
    const user = userEvent.setup()
    api.listShoppingHistory.mockResolvedValue([
      {
        id: 50,
        household_id: household.id,
        completed_by_user_id: 1,
        completed_by_name: 'Yasir Goktepe',
        synced_to_inventory: false,
        completed_at: '2026-12-17T12:30:00Z',
        items: [
          {
            id: 90,
            item_id: 11001,
            item_name: 'Lemon',
            category: 'FRUIT',
            quantity: null,
            unit: null,
            added_to_inventory: false,
            item: catalogItems[0],
          },
        ],
      },
    ])
    api.readdShoppingTrip.mockResolvedValue({
      id: 2,
      household_id: household.id,
      created_at: '2026-12-17T13:00:00Z',
      updated_at: '2026-12-17T13:00:00Z',
      entries: [makeEntry(20, catalogItems[0], { is_manual: true })],
    })

    renderShoppingPage()

    await user.click(await screen.findByRole('tab', { name: /Past trips/i }))
    await user.click(await screen.findByRole('button', { name: /Add to list/i }))

    await waitFor(() => {
      expect(api.readdShoppingTrip).toHaveBeenCalledWith(household.id, 50)
    })
    expect(await screen.findByText('Lemon')).toBeInTheDocument()
  })
})
