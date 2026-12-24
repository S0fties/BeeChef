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

  const listOf = (...entries) => ({
    id: 1,
    household_id: household.id,
    created_at: '2026-12-17T10:00:00Z',
    updated_at: '2026-12-17T10:00:00Z',
    entries,
  })

  it('shows the empty state after the last item is removed', async () => {
    const user = userEvent.setup()
    api.getShoppingList
      .mockResolvedValueOnce(listOf(makeEntry(10, catalogItems[1])))
      .mockResolvedValue(null)
    api.removeShoppingListEntry.mockResolvedValue(null)
    renderShoppingPage()

    await user.click(await screen.findByRole('button', { name: /Remove Tomatoes/i }))

    expect(await screen.findByText('Nothing to buy yet')).toBeInTheDocument()
    expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
  })

  it('shows the empty state after the list is cleared', async () => {
    const user = userEvent.setup()
    api.getShoppingList.mockResolvedValue(listOf(makeEntry(10, catalogItems[1])))
    api.clearShoppingList.mockResolvedValue(null)
    renderShoppingPage()

    await user.click(await screen.findByRole('button', { name: /^Clear$/i }))
    await user.click(screen.getByRole('button', { name: 'Clear list' }))

    expect(await screen.findByText('Nothing to buy yet')).toBeInTheDocument()
  })

  it('creates an ingredient that is not in the catalog and adds it', async () => {
    const user = userEvent.setup()
    const created = { ...catalogItems[0], id: 99001, name: 'Dragon Fruit' }
    inventoryApi.createCatalogItem.mockResolvedValue(created)
    api.addShoppingListEntry.mockResolvedValue(listOf(makeEntry(10, created)))
    renderShoppingPage()

    await user.type(await screen.findByLabelText('Add an ingredient'), 'Dragon Fruit')
    await user.click(await screen.findByRole('button', { name: /Create & add "Dragon Fruit"/ }))

    await waitFor(() =>
      expect(api.addShoppingListEntry).toHaveBeenCalledWith(household.id, { item_id: 99001 }),
    )
    expect(await screen.findByText('Dragon Fruit')).toBeInTheDocument()
  })

  it('completes a trip without inventory sync and without keeping unbought items', async () => {
    const user = userEvent.setup()
    api.getShoppingList.mockResolvedValue(
      listOf(makeEntry(10, catalogItems[1], { is_bought: true }), makeEntry(11, catalogItems[2])),
    )
    api.completeShoppingList.mockResolvedValue({
      trip: {
        id: 50,
        household_id: household.id,
        completed_by_user_id: 1,
        completed_by_name: 'Bee Chef',
        synced_to_inventory: false,
        completed_at: '2026-12-17T12:30:00Z',
        items: [],
      },
      remaining_list: null,
      synced_inventory_count: 0,
    })
    renderShoppingPage()

    await user.click(await screen.findByRole('button', { name: /Complete shopping \(1 bought\)/i }))
    await user.click(
      screen.getByRole('checkbox', { name: /Add bought items to household inventory/ }),
    )
    await user.click(screen.getByRole('checkbox', { name: /Keep 1 remaining unbought item/ }))
    await user.click(screen.getByRole('button', { name: 'Complete trip' }))

    await waitFor(() =>
      expect(api.completeShoppingList).toHaveBeenCalledWith(
        household.id,
        expect.objectContaining({ sync_to_inventory: false, keep_unbought: false }),
      ),
    )
    await waitFor(() => expect(screen.queryByText('Milk')).not.toBeInTheDocument())
  })

  it('reports a lost connection and undoes the tick', async () => {
    const user = userEvent.setup()
    api.getShoppingList.mockResolvedValue(listOf(makeEntry(10, catalogItems[1])))
    api.updateShoppingListEntry.mockRejectedValue(new TypeError('Failed to fetch'))
    renderShoppingPage()

    await user.click(await screen.findByRole('checkbox', { name: 'Mark Tomatoes as bought' }))

    expect(await screen.findByText('Failed to fetch')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Mark Tomatoes as bought' })).not.toBeChecked()
  })
})
