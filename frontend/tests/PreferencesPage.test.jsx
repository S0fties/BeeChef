import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PreferencesPage from '../src/pages/PreferencesPage.jsx'
import * as preferencesApi from '../src/api/preferences.js'
import { useCatalogItems } from '../src/hooks/useCatalogItems.js'

vi.mock('../src/api/preferences.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchPreferences: vi.fn(),
  addItemPreferences: vi.fn(),
  deleteItemPreferences: vi.fn(),
  addAllergyItems: vi.fn(),
  deleteAllergyItems: vi.fn(),
  addAllergyLabels: vi.fn(),
  deleteAllergyLabels: vi.fn(),
}))

vi.mock('../src/hooks/useCatalogItems.js', () => ({ useCatalogItems: vi.fn() }))

const LEMON = { id: 1, name: 'Lemon', item_type: 'ingredient', category: 'FRUIT', subcategory: 'CITRUS' }
const ORANGE = { id: 2, name: 'Orange', item_type: 'ingredient', category: 'FRUIT', subcategory: 'CITRUS' }
const OVEN = { id: 3, name: 'Oven', item_type: 'appliance', category: 'APPLIANCE', subcategory: 'COOKING' }

const prefs = (overrides = {}) => ({
  preferred: [],
  restricted: [],
  allergy_items: [],
  allergy_labels: [],
  ...overrides,
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <PreferencesPage />
    </MemoryRouter>,
  )

const openSection = async (user, title) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${title}`) }))
}

beforeEach(() => {
  vi.resetAllMocks()
  useCatalogItems.mockReturnValue({ items: [LEMON, ORANGE, OVEN], loading: false, error: '' })
})

describe('PreferencesPage (FR-24)', () => {
  it('shows how many items each list holds', async () => {
    preferencesApi.fetchPreferences.mockResolvedValue(
      prefs({ preferred: [LEMON], allergy_items: [ORANGE], allergy_labels: ['peanuts'] }),
    )
    renderPage()

    expect(await screen.findByRole('button', { name: /^Preferred.*1$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Restricted.*0$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Allergic.*2$/ })).toBeInTheDocument()
  })

  it('removes a preferred ingredient instantly', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs({ preferred: [LEMON] }))
    preferencesApi.deleteItemPreferences.mockResolvedValue(prefs())
    renderPage()

    await openSection(user, 'Preferred')
    await user.click(screen.getByRole('button', { name: 'Remove Lemon' }))

    expect(preferencesApi.deleteItemPreferences).toHaveBeenCalledWith([1])
    expect(await screen.findByText('No preferred ingredients yet.')).toBeInTheDocument()
  })

  it('toggles a common allergy label on and off', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs())
    preferencesApi.addAllergyLabels.mockResolvedValue(prefs({ allergy_labels: ['peanuts'] }))
    preferencesApi.deleteAllergyLabels.mockResolvedValue(prefs())
    renderPage()

    await openSection(user, 'Allergic')
    await user.click(screen.getByRole('button', { name: 'Peanuts' }))

    expect(preferencesApi.addAllergyLabels).toHaveBeenCalledWith(['peanuts'])
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Peanuts' })).toHaveAttribute('aria-pressed', 'true'),
    )

    await user.click(screen.getByRole('button', { name: 'Peanuts' }))
    expect(preferencesApi.deleteAllergyLabels).toHaveBeenCalledWith(['peanuts'])
  })

  it('adds several restricted ingredients together from the picker', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs())
    preferencesApi.addItemPreferences.mockResolvedValue(prefs({ restricted: [LEMON, ORANGE] }))
    renderPage()

    await openSection(user, 'Restricted')
    await user.click(screen.getByRole('button', { name: 'Add restriction' }))
    await user.type(screen.getByRole('textbox', { name: 'Search catalog' }), 'o')

    expect(screen.queryByRole('checkbox', { name: 'Oven' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Lemon' }))
    await user.click(screen.getByRole('checkbox', { name: 'Orange' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(preferencesApi.addItemPreferences).toHaveBeenCalledWith([
      { item_id: 1, pref: 'restricted' },
      { item_id: 2, pref: 'restricted' },
    ])
    expect(await screen.findByRole('heading', { name: 'Food Preferences' })).toBeInTheDocument()
  })

  it('moves a preferred ingredient to allergic instead of keeping it in both lists', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs({ preferred: [LEMON] }))
    preferencesApi.deleteItemPreferences.mockResolvedValue(prefs())
    preferencesApi.addAllergyItems.mockResolvedValue(prefs({ allergy_items: [LEMON] }))
    renderPage()

    await openSection(user, 'Allergic')
    await user.click(screen.getByRole('button', { name: 'Add allergy' }))
    await user.type(screen.getByRole('textbox', { name: 'Search catalog' }), 'Lemon')
    await user.click(screen.getByRole('checkbox', { name: 'Lemon' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(preferencesApi.addAllergyItems).toHaveBeenCalledWith([1]))
    expect(preferencesApi.deleteItemPreferences).toHaveBeenCalledWith([1])
    expect(preferencesApi.deleteItemPreferences.mock.invocationCallOrder[0]).toBeLessThan(
      preferencesApi.addAllergyItems.mock.invocationCallOrder[0],
    )
  })

  it('does not let an allergic ingredient be marked as preferred', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs({ allergy_items: [LEMON] }))
    renderPage()

    await openSection(user, 'Preferred')
    await user.click(screen.getByRole('button', { name: 'Add preference' }))
    await user.type(screen.getByRole('textbox', { name: 'Search catalog' }), 'Lemon')

    const tile = screen.getByRole('checkbox', { name: 'Lemon' })
    expect(tile).toBeDisabled()
    expect(within(tile).getByText('Marked as allergic')).toBeInTheDocument()
  })

  it('stores nothing when the picker is left without saving', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs())
    renderPage()

    await openSection(user, 'Preferred')
    await user.click(screen.getByRole('button', { name: 'Add preference' }))
    await user.type(screen.getByRole('textbox', { name: 'Search catalog' }), 'Lemon')
    await user.click(screen.getByRole('checkbox', { name: 'Lemon' }))
    await user.click(screen.getByRole('button', { name: 'Discard' }))

    expect(await screen.findByRole('heading', { name: 'Food Preferences' })).toBeInTheDocument()
    expect(preferencesApi.addItemPreferences).not.toHaveBeenCalled()
  })

  it('keeps the picker open and shows the error when saving fails', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences.mockResolvedValue(prefs())
    preferencesApi.addItemPreferences.mockRejectedValue(new Error('Save failed'))
    renderPage()

    await openSection(user, 'Preferred')
    await user.click(screen.getByRole('button', { name: 'Add preference' }))
    await user.type(screen.getByRole('textbox', { name: 'Search catalog' }), 'Lemon')
    await user.click(screen.getByRole('checkbox', { name: 'Lemon' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed')
    expect(screen.getByRole('heading', { name: 'Add preference' })).toBeInTheDocument()
  })

  it('shows an error and retries when preferences cannot be loaded', async () => {
    const user = userEvent.setup()
    preferencesApi.fetchPreferences
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValue(prefs())
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: /^Preferred/ })).toBeInTheDocument()
    expect(preferencesApi.fetchPreferences).toHaveBeenCalledTimes(2)
  })
})
