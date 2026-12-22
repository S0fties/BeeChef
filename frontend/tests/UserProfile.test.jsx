import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SocialPage from '../src/pages/SocialPage.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listMealPosts: vi.fn(),
    listFriendsMealPosts: vi.fn(),
    listComments: vi.fn(),
    fetchImage: vi.fn(),
    listFriendRequests: vi.fn(),
    listSentFriendRequests: vi.fn(),
    listFriends: vi.fn(),
    getUserProfile: vi.fn(),
    listUserPosts: vi.fn(),
    sendFriendRequest: vi.fn(),
    cancelFriendRequest: vi.fn(),
    acceptFriendRequest: vi.fn(),
    declineFriendRequest: vi.fn(),
  },
}))

const maya = { id: 3, user_name: 'maya', name: 'Maya', surname: 'Chen', has_photo: false }
const omar = { id: 9, user_name: 'omar', name: 'Omar', surname: 'Patel', has_photo: false }

const post = (id, title, author = maya) => ({
  id,
  description: null,
  created_at: new Date().toISOString(),
  author,
  recipe: {
    meal_id: `r${id}`,
    title,
    total_prep_minutes: 20,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
  },
  image_urls: [],
  reactions: { like_count: 0, dislike_count: 0, my_reaction: null },
  comment_count: 1,
})

const page = (items) => ({ items, next_before_id: null })

const profile = (friend_status = 'none', friend_request_id = null, person = maya) => ({
  ...person,
  post_count: 2,
  friend_status,
  friend_request_id,
})

const renderPage = (props) =>
  render(
    <MemoryRouter>
      <SocialPage {...props} />
    </MemoryRouter>,
  )

const sheet = (name = 'Maya Chen') => screen.findByRole('dialog', { name })

async function openProfile() {
  const user = userEvent.setup()
  renderPage()
  const card = await screen.findByRole('article', { name: 'Menemen' })
  await user.click(within(card).getByRole('button', { name: "View Maya Chen's profile" }))
  return { user, dialog: await sheet() }
}

beforeEach(() => {
  vi.resetAllMocks()
  api.listMealPosts.mockResolvedValue(page([post(1, 'Menemen')]))
  api.listFriendsMealPosts.mockResolvedValue(page([]))
  api.listFriendRequests.mockResolvedValue([])
  api.listSentFriendRequests.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
  api.getUserProfile.mockResolvedValue(profile())
  api.listUserPosts.mockResolvedValue(page([post(2, 'Carrot cake'), post(1, 'Menemen')]))
})

describe('opening a profile', () => {
  it('shows who they are and what they shared', async () => {
    const { dialog } = await openProfile()

    expect(within(dialog).getByRole('heading', { name: 'Maya Chen' })).toBeInTheDocument()
    expect(within(dialog).getAllByText('@maya')[0]).toBeInTheDocument()
    expect(await within(dialog).findByText('2 meals shared')).toBeInTheDocument()
    expect(await within(dialog).findByRole('article', { name: 'Carrot cake' })).toBeInTheDocument()
    expect(api.getUserProfile).toHaveBeenCalledWith(3)
    expect(api.listUserPosts.mock.calls[0][0]).toBe(3)
  })

  it('does not link the same profile again from its own posts', async () => {
    const { dialog } = await openProfile()
    await within(dialog).findByRole('article', { name: 'Carrot cake' })

    expect(within(dialog).queryByRole('button', { name: /^View .* profile$/ })).not.toBeInTheDocument()
  })

  it('offers another try when it cannot be loaded', async () => {
    api.getUserProfile.mockRejectedValueOnce(new Error('Network down'))
    const { user, dialog } = await openProfile()

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Network down')
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }))

    expect(await within(dialog).findByText('2 meals shared')).toBeInTheDocument()
  })

  it('opens from the friends list, and Escape goes back to the list', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([omar])
    api.getUserProfile.mockResolvedValue(profile('friends', null, omar))
    renderPage({ initialFriendsOpen: true, onCloseFriends: vi.fn() })

    await user.click(await screen.findByRole('button', { name: "View Omar Patel's profile" }))
    expect(await sheet('Omar Patel')).toBeInTheDocument()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Friends list' })).toBeInTheDocument()
  })
})

describe('sheets on top of each other', () => {
  it('Escape closes the profile first, then the comments under it', async () => {
    const user = userEvent.setup()
    api.getUserProfile.mockResolvedValue(profile('none', null, omar))
    api.listComments.mockResolvedValue(
      page([
        {
          id: 5,
          body: 'Yum',
          created_at: new Date().toISOString(),
          author: omar,
          can_delete: false,
        },
      ]),
    )
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Comments 1' }))
    const comments = await screen.findByRole('dialog', { name: 'Comments' })
    await user.click(
      await within(comments).findByRole('button', { name: "View Omar Patel's profile" }),
    )
    expect(await sheet('Omar Patel')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Omar Patel' })).not.toBeInTheDocument()
    expect(comments).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  it('Escape closes a recipe opened from the profile, not the profile', async () => {
    const { user, dialog } = await openProfile()
    const card = await within(dialog).findByRole('article', { name: 'Carrot cake' })
    await user.click(within(card).getByRole('button', { name: /View details/ }))
    expect(screen.getByRole('dialog', { name: 'Carrot cake' })).toBeInTheDocument()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Carrot cake' })).not.toBeInTheDocument()
    expect(dialog).toBeInTheDocument()
  })
})

describe('friendship on a profile', () => {
  it('sends a friend request, which can be taken back', async () => {
    api.sendFriendRequest.mockResolvedValue({ id: 40, status: 'pending' })
    api.cancelFriendRequest.mockResolvedValue(null)
    const { user, dialog } = await openProfile()

    await user.click(await within(dialog).findByRole('button', { name: 'Add friend' }))
    expect(api.sendFriendRequest).toHaveBeenCalledWith(3)
    expect(await within(dialog).findByText('Request sent')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel request' }))
    expect(api.cancelFriendRequest).toHaveBeenCalledWith(40)
    expect(await within(dialog).findByRole('button', { name: 'Add friend' })).toBeInTheDocument()
  })

  it('accepts a received request and updates the page behind it', async () => {
    api.listFriendRequests.mockResolvedValue([
      { ...maya, id: 41, user_id: 3, status: 'pending', created_at: new Date().toISOString() },
    ])
    api.getUserProfile.mockResolvedValue(profile('request_received', 41))
    api.acceptFriendRequest.mockResolvedValue({ id: 41, status: 'accepted' })
    const user = userEvent.setup()
    renderPage()
    // Open the Friends feed once, so it has something to refresh.
    await user.click(await screen.findByRole('tab', { name: 'Friends' }))
    await waitFor(() => expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('tab', { name: 'Global' }))
    expect(screen.getByRole('button', { name: 'My friends (1 friend request)' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: "View Maya Chen's profile" }))
    const dialog = await sheet()

    await user.click(await within(dialog).findByRole('button', { name: 'Accept' }))

    expect(api.acceptFriendRequest).toHaveBeenCalledWith(41)
    expect(await within(dialog).findByText('Friends')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Add friend' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'My friends' })).toBeInTheDocument()
    expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(2)
  })

  it('declines a received request', async () => {
    api.getUserProfile.mockResolvedValue(profile('request_received', 41))
    api.declineFriendRequest.mockResolvedValue(null)
    const { user, dialog } = await openProfile()

    await user.click(await within(dialog).findByRole('button', { name: 'Decline' }))

    expect(api.declineFriendRequest).toHaveBeenCalledWith(41)
    expect(await within(dialog).findByRole('button', { name: 'Add friend' })).toBeInTheDocument()
  })

  it('has no friend button on your own profile', async () => {
    api.getUserProfile.mockResolvedValue(profile('self'))
    const { dialog } = await openProfile()

    expect(await within(dialog).findByText('This is your profile')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Add friend' })).not.toBeInTheDocument()
  })

  it('says what went wrong and shows the real state when a request fails', async () => {
    // They sent a request in the meantime.
    api.getUserProfile
      .mockResolvedValueOnce(profile())
      .mockResolvedValueOnce(profile('request_received', 42))
    api.sendFriendRequest.mockRejectedValue(new Error('A pending friend request already exists'))
    const { user, dialog } = await openProfile()

    await user.click(await within(dialog).findByRole('button', { name: 'Add friend' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'A pending friend request already exists',
    )
    expect(await within(dialog).findByRole('button', { name: 'Accept' })).toBeInTheDocument()
  })
})
