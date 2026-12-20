import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SocialPage from '../src/pages/SocialPage.jsx'
import { fetchFavoriteRecipes, fetchRecipes } from '../src/api/recipes.js'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listMealPosts: vi.fn(),
    listFriendsMealPosts: vi.fn(),
    fetchImage: vi.fn(),
    publishMealPost: vi.fn(),
    listFriendRequests: vi.fn(),
    listSentFriendRequests: vi.fn(),
    listFriends: vi.fn(),
    searchUsers: vi.fn(),
  },
}))

// Only the network calls are faked; helpers such as formatTagLabel stay real.
vi.mock('../src/api/recipes.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchRecipes: vi.fn(),
  fetchFavoriteRecipes: vi.fn(),
}))

// Each post is labelled with the title of the recipe it shares.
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

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const globalPanel = () => screen.getByRole('tabpanel', { name: 'global feed' })
const postTitles = () =>
  within(globalPanel())
    .queryAllByRole('article')
    .map((article) => article.getAttribute('aria-label'))
    // The recipe card inside a post is an unlabelled article of its own.
    .filter(Boolean)

beforeEach(() => {
  vi.resetAllMocks()
  api.listFriendRequests.mockResolvedValue([])
  api.listSentFriendRequests.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
  api.listFriendsMealPosts.mockResolvedValue(page([]))
})

describe('SocialPage global feed', () => {
  it('shows a loader, then the posts in the order the server returns them', async () => {
    const request = deferred()
    api.listMealPosts.mockReturnValue(request.promise)

    render(<SocialPage />)

    expect(within(globalPanel()).getByLabelText('Loading feed')).toBeInTheDocument()

    request.resolve(page([makePost(3, 'Dinner'), makePost(2, 'Lunch'), makePost(1, 'Breakfast')]))

    expect(await within(globalPanel()).findByRole('article', { name: 'Dinner' })).toBeInTheDocument()
    expect(postTitles()).toEqual(['Dinner', 'Lunch', 'Breakfast'])
    expect(within(globalPanel()).queryByLabelText('Loading feed')).not.toBeInTheDocument()
    expect(api.listMealPosts).toHaveBeenCalledTimes(1)
    expect(api.listMealPosts).toHaveBeenCalledWith()
  })

  it('shows an empty state when nobody has shared a meal yet', async () => {
    api.listMealPosts.mockResolvedValue(page([]))

    render(<SocialPage />)

    expect(await within(globalPanel()).findByText('No meals shared yet')).toBeInTheDocument()
    expect(within(globalPanel()).queryByRole('article')).not.toBeInTheDocument()
    expect(within(globalPanel()).queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('tells the user when the feed cannot be loaded and lets them retry', async () => {
    const user = userEvent.setup()
    api.listMealPosts
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(page([makePost(1, 'Menemen')]))

    render(<SocialPage />)

    const alert = await within(globalPanel()).findByRole('alert')
    expect(alert).toHaveTextContent('Network down')
    expect(within(globalPanel()).queryByText('No meals shared yet')).not.toBeInTheDocument()

    await user.click(within(globalPanel()).getByRole('button', { name: 'Try again' }))

    expect(await within(globalPanel()).findByRole('article', { name: 'Menemen' })).toBeInTheDocument()
    expect(within(globalPanel()).queryByRole('alert')).not.toBeInTheDocument()
    expect(api.listMealPosts).toHaveBeenCalledTimes(2)
  })

  it('falls back to a generic message when the error has none', async () => {
    api.listMealPosts.mockRejectedValue(new Error(''))

    render(<SocialPage />)

    expect(await within(globalPanel()).findByRole('alert')).toHaveTextContent(
      'Could not load the feed.',
    )
  })

  it('loads older posts on demand and hides the button on the last page', async () => {
    const user = userEvent.setup()
    api.listMealPosts
      .mockResolvedValueOnce(page([makePost(5, 'Five'), makePost(4, 'Four')], 4))
      .mockResolvedValueOnce(page([makePost(3, 'Three')]))

    render(<SocialPage />)

    await within(globalPanel()).findByRole('article', { name: 'Four' })
    await user.click(within(globalPanel()).getByRole('button', { name: 'Load more' }))

    expect(await within(globalPanel()).findByRole('article', { name: 'Three' })).toBeInTheDocument()
    expect(postTitles()).toEqual(['Five', 'Four', 'Three'])
    expect(api.listMealPosts).toHaveBeenLastCalledWith({ beforeId: 4 })
    expect(within(globalPanel()).queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps the loaded posts when loading more fails', async () => {
    const user = userEvent.setup()
    api.listMealPosts
      .mockResolvedValueOnce(page([makePost(2, 'Two')], 2))
      .mockRejectedValueOnce(new Error('Timeout'))

    render(<SocialPage />)

    await within(globalPanel()).findByRole('article', { name: 'Two' })
    await user.click(within(globalPanel()).getByRole('button', { name: 'Load more' }))

    expect(await within(globalPanel()).findByRole('alert')).toHaveTextContent('Timeout')
    expect(postTitles()).toEqual(['Two'])
    expect(within(globalPanel()).getByRole('button', { name: 'Load more' })).toBeEnabled()
  })

  it('disables the load more button while the next page is loading', async () => {
    const user = userEvent.setup()
    const nextPage = deferred()
    api.listMealPosts
      .mockResolvedValueOnce(page([makePost(2, 'Two')], 2))
      .mockReturnValueOnce(nextPage.promise)

    render(<SocialPage />)

    await within(globalPanel()).findByRole('article', { name: 'Two' })
    await user.click(within(globalPanel()).getByRole('button', { name: 'Load more' }))

    expect(within(globalPanel()).getByRole('button', { name: 'Loading...' })).toBeDisabled()

    nextPage.resolve(page([makePost(1, 'One')]))
    expect(await within(globalPanel()).findByRole('article', { name: 'One' })).toBeInTheDocument()
  })

  it('does not reload the global feed when switching back from Friends', async () => {
    const user = userEvent.setup()
    api.listMealPosts.mockResolvedValue(page([makePost(1, 'Menemen')]))

    render(<SocialPage />)
    await within(globalPanel()).findByRole('article', { name: 'Menemen' })

    await user.click(screen.getByRole('tab', { name: 'Friends' }))
    expect(screen.getByRole('tabpanel', { name: 'friends feed' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Global' }))
    expect(within(globalPanel()).getByRole('article', { name: 'Menemen' })).toBeInTheDocument()
    expect(api.listMealPosts).toHaveBeenCalledTimes(1)
  })
})

describe('SocialPage sharing a meal', () => {
  const renderPage = () =>
    render(
      <MemoryRouter>
        <SocialPage />
      </MemoryRouter>,
    )

  beforeEach(() => {
    fetchRecipes.mockResolvedValue([{ meal_id: 'r-1', title: 'Menemen', status: 'approved' }])
    fetchFavoriteRecipes.mockResolvedValue([])
  })

  const publishFromDialog = async (user) => {
    await user.click(screen.getByRole('button', { name: 'Share a meal' }))
    const dialog = screen.getByRole('dialog', { name: 'Share a meal' })
    await user.click(await within(dialog).findByRole('radio', { name: 'Menemen' }))
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }))
  }

  it('does not load recipes until the user starts sharing', async () => {
    api.listMealPosts.mockResolvedValue(page([]))
    renderPage()

    await within(globalPanel()).findByText('No meals shared yet')
    expect(fetchRecipes).not.toHaveBeenCalled()
  })

  it('puts the published meal at the top of the feed and confirms it', async () => {
    const user = userEvent.setup()
    api.listMealPosts.mockResolvedValue(page([makePost(1, 'Older meal')]))
    api.publishMealPost.mockResolvedValue(makePost(2, 'Menemen'))
    renderPage()
    await within(globalPanel()).findByRole('article', { name: 'Older meal' })

    await publishFromDialog(user)

    expect(await screen.findByRole('status')).toHaveTextContent('Your meal was published.')
    expect(screen.queryByRole('dialog', { name: 'Share a meal' })).not.toBeInTheDocument()
    expect(postTitles()).toEqual(['Menemen', 'Older meal'])
    expect(api.listMealPosts).toHaveBeenCalledTimes(1)
  })

  it('replaces the empty state with the first published meal', async () => {
    const user = userEvent.setup()
    api.listMealPosts.mockResolvedValue(page([]))
    api.publishMealPost.mockResolvedValue(makePost(1, 'Menemen'))
    renderPage()
    await within(globalPanel()).findByText('No meals shared yet')

    await publishFromDialog(user)

    expect(await within(globalPanel()).findByRole('article', { name: 'Menemen' })).toBeInTheDocument()
    expect(within(globalPanel()).queryByText('No meals shared yet')).not.toBeInTheDocument()
  })

  it('reloads a feed that had failed once a meal is published', async () => {
    const user = userEvent.setup()
    api.listMealPosts
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(page([makePost(5, 'Menemen'), makePost(4, 'Older meal')]))
    api.publishMealPost.mockResolvedValue(makePost(5, 'Menemen'))
    renderPage()
    await within(globalPanel()).findByRole('alert')

    await publishFromDialog(user)

    expect(await within(globalPanel()).findByRole('article', { name: 'Older meal' })).toBeInTheDocument()
    expect(postTitles()).toEqual(['Menemen', 'Older meal'])
    expect(api.listMealPosts).toHaveBeenCalledTimes(2)
  })

  it('leaves the feed untouched when the user cancels', async () => {
    const user = userEvent.setup()
    api.listMealPosts.mockResolvedValue(page([makePost(1, 'Older meal')]))
    renderPage()
    await within(globalPanel()).findByRole('article', { name: 'Older meal' })

    await user.click(screen.getByRole('button', { name: 'Share a meal' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog', { name: 'Share a meal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(postTitles()).toEqual(['Older meal'])
    expect(api.publishMealPost).not.toHaveBeenCalled()
  })
})
