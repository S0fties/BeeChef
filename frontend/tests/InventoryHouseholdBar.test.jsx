import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import InventoryPage from '../src/pages/InventoryPage.jsx'

// Without an AuthProvider there is no user id, so the hook uses the plain key.
const ACTIVE_HOUSEHOLD_KEY = 'beechef.activeHousehold'

const tomatoes = { id: 23001, name: 'Tomatoes', item_type: 'ingredient', category: 'VEGETABLE', default_unit: 'g' }
const milk = { id: 41001, name: 'Milk', item_type: 'ingredient', category: 'DAIRY_BREAKFAST', default_unit: 'ml' }

const entry = (id, householdId, item, quantity, unit) => ({
  id,
  household_id: householdId,
  item_id: item.id,
  is_available: true,
  quantity,
  unit,
  location: 'fridge',
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-01T10:00:00Z',
  item,
})

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
})

/**
 * Minimal fake backend: households, members, and per-household inventory.
 * Every request is recorded so tests can check what the page asked for.
 */
function createBackend({ households, inventory }) {
  const state = { households: structuredClone(households), inventory: structuredClone(inventory) }
  const fetchMock = vi.fn(async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase()
    const path = String(url)

    if (path.endsWith('/api/v1/households') && method === 'GET') {
      return jsonResponse(200, state.households)
    }
    const householdMatch = path.match(/\/api\/v1\/households\/(\d+)$/)
    if (householdMatch && method === 'PATCH') {
      const id = Number(householdMatch[1])
      const household = state.households.find((item) => item.id === id)
      Object.assign(household, JSON.parse(options.body))
      return jsonResponse(200, household)
    }
    if (householdMatch && method === 'DELETE') {
      const id = Number(householdMatch[1])
      state.households = state.households.filter((item) => item.id !== id)
      return { ok: true, status: 204, json: async () => Promise.reject(new SyntaxError('empty')) }
    }
    if (/\/api\/v1\/households\/\d+\/members$/.test(path)) {
      return jsonResponse(200, [])
    }
    if (path.includes('/api/v1/inventory') && method === 'GET') {
      const householdId = Number(new URLSearchParams(path.split('?')[1] || '').get('household_id'))
      return jsonResponse(200, state.inventory.filter((item) => item.household_id === householdId))
    }
    return jsonResponse(200, [])
  })
  return { fetchMock, state }
}

const mainHouse = { id: 10, name: 'Main House', role: 'owner', created_at: '2026-11-01T10:00:00Z' }
const summerFlat = { id: 20, name: 'Summer Flat', role: 'member', created_at: '2026-11-02T10:00:00Z' }
const defaultInventory = [entry(1, 10, tomatoes, 500, 'g'), entry(2, 20, milk, 1000, 'ml')]

function setup({ households = [mainHouse, summerFlat], inventory = defaultInventory } = {}) {
  const backend = createBackend({ households, inventory })
  vi.stubGlobal('fetch', backend.fetchMock)
  render(
    <MemoryRouter>
      <InventoryPage />
    </MemoryRouter>,
  )
  return backend
}

const selector = () => screen.getByRole('button', { name: 'Choose household' })
const requestedInventoryFor = (fetchMock, householdId) =>
  fetchMock.mock.calls.some(([url]) =>
    String(url).includes(`/api/v1/inventory?household_id=${householdId}`),
  )

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('access_token', 'fake-jwt-token')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Inventory household bar', () => {
  it('shows the active household above the inventory', async () => {
    setup()

    expect(await screen.findByText('Tomatoes')).toBeInTheDocument()
    expect(selector()).toHaveTextContent('Main House')
  })

  it('opens the household the user worked in last', async () => {
    localStorage.setItem(ACTIVE_HOUSEHOLD_KEY, '20')
    const { fetchMock } = setup()

    expect(await screen.findByText('Milk')).toBeInTheDocument()
    expect(selector()).toHaveTextContent('Summer Flat')
    expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
    expect(requestedInventoryFor(fetchMock, 10)).toBe(false)
  })

  it('switches household from the dropdown and remembers the choice', async () => {
    const user = userEvent.setup()
    setup()

    await screen.findByText('Tomatoes')
    await user.click(selector())
    await user.click(screen.getByRole('option', { name: /Summer Flat/ }))

    expect(await screen.findByText('Milk')).toBeInTheDocument()
    expect(screen.queryByText('Tomatoes')).not.toBeInTheDocument()
    expect(localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)).toBe('20')
  })

  it('shows edit and delete only while an admin household is active', async () => {
    const user = userEvent.setup()
    setup()

    await screen.findByText('Tomatoes')
    expect(screen.getByRole('button', { name: 'Edit household' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete household' })).toBeInTheDocument()

    await user.click(selector())
    await user.click(screen.getByRole('option', { name: /Summer Flat/ }))
    await screen.findByText('Milk')

    expect(screen.queryByRole('button', { name: 'Edit household' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete household' })).not.toBeInTheDocument()
  })

  it('renames the active household through the edit dialog', async () => {
    const user = userEvent.setup()
    setup()

    await screen.findByText('Tomatoes')
    await user.click(screen.getByRole('button', { name: 'Edit household' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit household' })
    const input = within(dialog).getByLabelText('Household name')
    await user.clear(input)
    await user.type(input, 'Cozy House')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(selector()).toHaveTextContent('Cozy House'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('moves to the next household after deleting the active one', async () => {
    const user = userEvent.setup()
    const { fetchMock } = setup()

    await screen.findByText('Tomatoes')
    await user.click(screen.getByRole('button', { name: 'Delete household' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete household?' })).getByRole('button', {
        name: 'Delete',
      }),
    )

    expect(await screen.findByText('Milk')).toBeInTheDocument()
    expect(selector()).toHaveTextContent('Summer Flat')
    expect(requestedInventoryFor(fetchMock, 20)).toBe(true)
  })

  it('shows the create-household onboarding after deleting the last household', async () => {
    const user = userEvent.setup()
    setup({ households: [mainHouse] })

    await screen.findByText('Tomatoes')
    await user.click(screen.getByRole('button', { name: 'Delete household' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete household?' })).getByRole('button', {
        name: 'Delete',
      }),
    )

    expect(await screen.findByText('No Household Found')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose household' })).not.toBeInTheDocument()
  })

  it('locks the household bar while the inventory is in edit mode', async () => {
    const user = userEvent.setup()
    setup()

    await screen.findByText('Tomatoes')
    await user.click(screen.getByRole('button', { name: /Edit Inventory/i }))

    expect(selector()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Edit household' })).toBeDisabled()
  })
})
