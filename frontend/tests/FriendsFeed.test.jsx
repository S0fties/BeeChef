import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SocialPage from '../src/pages/SocialPage.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listMealPosts: vi.fn(),
    listFriendsMealPosts: vi.fn(),
    fetchImage: vi.fn(),
    deleteMealPost: vi.fn(),
    listFriendRequests: vi.fn(),
    listSentFriendRequests: vi.fn(),
    listFriends: vi.fn(),
    removeFriend: vi.fn(),
    acceptFriendRequest: vi.fn(),
    searchUsers: vi.fn(),
  },
}))

// The viewer is the author of makePost(1, ...), so that post is their own.
vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 101 } }),
}))

const makePost = (id, title) => ({
  id,
  description: null,
  created_at: new Date().toISOString(),
  author: { id: 100 + id, user_name: `cook${id}`, name: 'Cook', surname: `${id}` },
  recipe: {
    meal_id: `recipe-${id}`,
    title,
    total_prep_minutes: 20,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
  },
  image_urls: [],
})

const page = (items, nextBeforeId = null) => ({ items, next_before_id: nextBeforeId })

const friendsPanel = () => screen.getByRole('tabpanel', { name: 'friends feed' })
const postTitles = (panel) =>
  within(panel)
    .queryAllByRole('article')
    .map((article) => article.getAttribute('aria-label'))
    // The recipe card inside a post is an unlabelled article of its own.
    .filter(Boolean)

function renderPage() {
  return render(
    <MemoryRouter>
      <SocialPage />
    </MemoryRouter>,
  )
}

async function openFriendsTab(user) {
  await user.click(screen.getByRole('tab', { name: 'Friends' }))
  return friendsPanel()
}

beforeEach(() => {
  vi.resetAllMocks()
  api.listMealPosts.mockResolvedValue(page([]))
  api.listFriendsMealPosts.mockResolvedValue(page([]))
  api.listFriendRequests.mockResolvedValue([])
  api.listSentFriendRequests.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
})

describe('SocialPage friends feed', () => {
  it('loads only when the Friends tab is opened', async () => {
    const user = userEvent.setup()
    api.listFriendsMealPosts.mockResolvedValue(
      page([makePost(3, 'Lentil soup'), makePost(2, 'Menemen')]),
    )
    renderPage()
    await screen.findByText('No meals shared yet')
    expect(api.listFriendsMealPosts).not.toHaveBeenCalled()

    const panel = await openFriendsTab(user)

    expect(await within(panel).findByRole('article', { name: 'Lentil soup' })).toBeInTheDocument()
    expect(postTitles(panel)).toEqual(['Lentil soup', 'Menemen'])
    expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(1)
    expect(api.listFriendsMealPosts).toHaveBeenCalledWith()
  })

  it('keeps both feeds loaded when switching tabs', async () => {
    const user = userEvent.setup()
    api.listMealPosts.mockResolvedValue(page([makePost(5, 'Global meal')]))
    api.listFriendsMealPosts.mockResolvedValue(page([makePost(2, 'Friend meal')]))
    renderPage()
    await screen.findByRole('article', { name: 'Global meal' })

    await within(await openFriendsTab(user)).findByRole('article', { name: 'Friend meal' })
    await user.click(screen.getByRole('tab', { name: 'Global' }))
    expect(screen.getByRole('article', { name: 'Global meal' })).toBeInTheDocument()
    await openFriendsTab(user)
    expect(within(friendsPanel()).getByRole('article', { name: 'Friend meal' })).toBeInTheDocument()

    expect(api.listMealPosts).toHaveBeenCalledTimes(1)
    expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(1)
  })

  it('suggests finding friends when the feed is empty', async () => {
    const user = userEvent.setup()
    renderPage()

    const panel = await openFriendsTab(user)

    expect(await within(panel).findByText('No posts from your friends yet')).toBeInTheDocument()
    expect(within(panel).queryByText('No meals shared yet')).not.toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Find friends' }))
    expect(screen.getByRole('dialog', { name: 'Add a friend' })).toBeInTheDocument()
  })

  it('reports a failed load and retries', async () => {
    const user = userEvent.setup()
    api.listFriendsMealPosts
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(page([makePost(2, 'Menemen')]))
    renderPage()

    const panel = await openFriendsTab(user)
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Network down')

    await user.click(within(panel).getByRole('button', { name: 'Try again' }))

    expect(await within(panel).findByRole('article', { name: 'Menemen' })).toBeInTheDocument()
  })

  it('loads older friend posts on demand', async () => {
    const user = userEvent.setup()
    api.listFriendsMealPosts
      .mockResolvedValueOnce(page([makePost(4, 'Four')], 4))
      .mockResolvedValueOnce(page([makePost(3, 'Three')]))
    renderPage()

    const panel = await openFriendsTab(user)
    await within(panel).findByRole('article', { name: 'Four' })
    await user.click(within(panel).getByRole('button', { name: 'Load more' }))

    expect(await within(panel).findByRole('article', { name: 'Three' })).toBeInTheDocument()
    expect(api.listFriendsMealPosts).toHaveBeenLastCalledWith({ beforeId: 4 })
  })
})

describe('SocialPage friends feed stays in step with friendships', () => {
  const friend = { id: 102, user_name: 'cook2', name: 'Cook', surname: '2' }

  it('refreshes after a friend is removed', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([friend])
    api.removeFriend.mockResolvedValue(null)
    api.listFriendsMealPosts
      .mockResolvedValueOnce(page([makePost(2, 'Friend meal')]))
      .mockResolvedValueOnce(page([]))
    renderPage()
    const panel = await openFriendsTab(user)
    await within(panel).findByRole('article', { name: 'Friend meal' })

    await user.click(screen.getByRole('button', { name: 'My friends' }))
    const list = screen.getByRole('region', { name: 'Friends list' })
    await user.click(await within(list).findByRole('button', { name: 'Remove @cook2 from friends' }))
    await user.click(within(list).getByRole('button', { name: 'Yes, remove' }))

    expect(await within(friendsPanel()).findByText('No posts from your friends yet')).toBeInTheDocument()
    expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(2)
  })

  it('refreshes after a friend request is accepted', async () => {
    const user = userEvent.setup()
    api.listFriendRequests.mockResolvedValue([
      { id: 9, user_id: 102, user_name: 'cook2', name: 'Cook', surname: '2', status: 'pending' },
    ])
    api.acceptFriendRequest.mockResolvedValue({ id: 9, status: 'accepted' })
    api.listFriendsMealPosts
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(page([makePost(2, 'New friend meal')]))
    renderPage()
    await within(await openFriendsTab(user)).findByText('No posts from your friends yet')

    await user.click(screen.getByRole('button', { name: 'My friends' }))
    const list = screen.getByRole('region', { name: 'Friends list' })
    await user.click(await within(list).findByRole('button', { name: /^Friend requests/ }))
    await user.click(screen.getByRole('button', { name: 'Accept request from @cook2' }))

    expect(
      await within(friendsPanel()).findByRole('article', { name: 'New friend meal' }),
    ).toBeInTheDocument()
  })

  it('does not load the friends feed for friendship changes before it was opened', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([friend])
    api.removeFriend.mockResolvedValue(null)
    renderPage()

    await user.click(screen.getByRole('button', { name: 'My friends' }))
    const list = screen.getByRole('region', { name: 'Friends list' })
    await user.click(await within(list).findByRole('button', { name: 'Remove @cook2 from friends' }))
    await user.click(within(list).getByRole('button', { name: 'Yes, remove' }))

    expect(api.removeFriend).toHaveBeenCalledWith(102)
    expect(api.listFriendsMealPosts).not.toHaveBeenCalled()
  })

  it('removes a deleted own post from both feeds', async () => {
    const user = userEvent.setup()
    const ownPost = makePost(1, 'My menemen')
    api.listMealPosts.mockResolvedValue(page([ownPost]))
    api.listFriendsMealPosts.mockResolvedValue(page([ownPost]))
    api.deleteMealPost.mockResolvedValue(null)
    renderPage()
    const panel = await openFriendsTab(user)
    const card = await within(panel).findByRole('article', { name: 'My menemen' })

    await user.click(within(card).getByRole('button', { name: 'Delete post' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await within(panel).findByText('No posts from your friends yet')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Global' }))
    expect(screen.queryByRole('article', { name: 'My menemen' })).not.toBeInTheDocument()
  })
})
