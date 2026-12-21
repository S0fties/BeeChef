import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DietsPage from '../src/pages/DietsPage.jsx'
import { addDiet, deleteDiet, fetchDiets } from '../src/api/diet.js'

vi.mock('../src/api/diet.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchDiets: vi.fn(),
  addDiet: vi.fn(),
  deleteDiet: vi.fn(),
}))

const renderPage = () =>
  render(
    <MemoryRouter>
      <DietsPage />
    </MemoryRouter>,
  )

const dietButton = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) })

beforeEach(() => {
  vi.resetAllMocks()
})

describe('DietsPage (FR-24)', () => {
  it('lists every diet and marks the saved ones as selected', async () => {
    fetchDiets.mockResolvedValue([{ id: 5, diet_type: 1 }])
    renderPage()

    expect(await screen.findByRole('button', { name: /^Vegan/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(dietButton('Vegetarian')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getAllByRole('button', { pressed: false }).length + 1).toBe(18)
  })

  it('saves a diet when an unselected one is chosen', async () => {
    const user = userEvent.setup()
    fetchDiets.mockResolvedValue([])
    addDiet.mockResolvedValue({ id: 9, diet_type: 9 })
    renderPage()

    await user.click(await screen.findByRole('button', { name: /^Vegetarian/ }))

    expect(addDiet).toHaveBeenCalledWith(9)
    await waitFor(() => expect(dietButton('Vegetarian')).toHaveAttribute('aria-pressed', 'true'))
  })

  it('removes a saved diet by its record id', async () => {
    const user = userEvent.setup()
    fetchDiets.mockResolvedValue([{ id: 5, diet_type: 1 }])
    deleteDiet.mockResolvedValue(null)
    renderPage()

    await user.click(await screen.findByRole('button', { name: /^Vegan/ }))

    expect(deleteDiet).toHaveBeenCalledWith(5)
    await waitFor(() => expect(dietButton('Vegan')).toHaveAttribute('aria-pressed', 'false'))
  })

  it('disables a diet while its change is being saved', async () => {
    const user = userEvent.setup()
    let finish
    fetchDiets.mockResolvedValue([])
    addDiet.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    renderPage()

    await user.click(await screen.findByRole('button', { name: /^Paleo/ }))

    expect(dietButton('Paleo')).toBeDisabled()
    finish({ id: 3, diet_type: 6 })
    await waitFor(() => expect(dietButton('Paleo')).toBeEnabled())
  })

  it('keeps the selection and shows the error when saving fails', async () => {
    const user = userEvent.setup()
    fetchDiets.mockResolvedValue([])
    addDiet.mockRejectedValue(new Error('Diet service unavailable'))
    renderPage()

    await user.click(await screen.findByRole('button', { name: /^Keto/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Diet service unavailable')
    expect(dietButton('Keto')).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows an error and retries when the diets cannot be loaded', async () => {
    const user = userEvent.setup()
    fetchDiets
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValue([{ id: 5, diet_type: 1 }])
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: /^Vegan/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(fetchDiets).toHaveBeenCalledTimes(2)
  })

  it('links back to the profile', async () => {
    fetchDiets.mockResolvedValue([])
    renderPage()

    expect(await screen.findByRole('link', { name: 'Back to profile' })).toHaveAttribute(
      'href',
      '/profile',
    )
  })
})
