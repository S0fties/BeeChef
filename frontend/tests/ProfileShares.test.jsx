import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProfilePage from '../src/pages/ProfilePage.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listFriends: vi.fn(),
    listHouseholds: vi.fn(),
    listInvitations: vi.fn(),
    countMyMealPosts: vi.fn(),
    listMealPosts: vi.fn(),
  },
}))

vi.mock('../src/api/user_pp.js', () => ({
  get_my_photo: vi.fn(() => Promise.reject(new Error('no photo'))),
  add_photo: vi.fn(),
}))

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 7, user_name: 'maya', name: 'Maya', surname: 'Chen', email: 'maya@example.com' },
  }),
}))

function renderProfile() {
  render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>,
  )
  return screen.getByRole('navigation', { name: 'Profile statistics' })
}

beforeEach(() => {
  vi.resetAllMocks()
  api.listFriends.mockResolvedValue([])
  api.listHouseholds.mockResolvedValue([])
  api.listInvitations.mockResolvedValue([])
  api.countMyMealPosts.mockResolvedValue({ count: 0 })
})

describe('ProfilePage shares', () => {
  it('shows how many meals the user has published', async () => {
    api.countMyMealPosts.mockResolvedValue({ count: 27 })

    const stats = renderProfile()

    const shares = await within(stats).findByRole('link', { name: /27\s*Shares/ })
    expect(shares).toBeInTheDocument()
    // The count comes from the server, not from counting a feed page.
    expect(api.listMealPosts).not.toHaveBeenCalled()
  })

  it('opens the My posts page', async () => {
    const stats = renderProfile()

    const shares = await within(stats).findByRole('link', { name: /Shares/ })
    expect(shares).toHaveAttribute('href', '/profile/posts')
  })

  it('falls back to zero when the count cannot be loaded', async () => {
    api.countMyMealPosts.mockRejectedValue(new Error('Network down'))

    const stats = renderProfile()

    expect(await within(stats).findByRole('link', { name: /0\s*Shares/ })).toBeInTheDocument()
  })
})

describe('ProfilePage house invitations', () => {
  const housesLink = (name) =>
    within(screen.getByRole('navigation', { name: 'Profile settings' })).findByRole('link', { name })

  it('shows how many invitations are waiting for an answer', async () => {
    api.listInvitations.mockResolvedValue([{ id: 1 }, { id: 2 }])
    renderProfile()

    expect(await housesLink('Your Houses (2 invitations)')).toHaveAttribute('href', '/household')
  })

  it('shows nothing extra without invitations or when they cannot be loaded', async () => {
    api.listInvitations.mockRejectedValue(new Error('Network down'))
    renderProfile()

    expect(await housesLink('Your Houses')).toBeInTheDocument()
  })
})
