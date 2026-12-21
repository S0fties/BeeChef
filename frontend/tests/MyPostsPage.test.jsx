import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MyPostsPage from '../src/pages/MyPostsPage.jsx'
import { fetchFavoriteRecipes, fetchRecipes } from '../src/api/recipes.js'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listMyMealPosts: vi.fn(),
    publishMealPost: vi.fn(),
    deleteMealPost: vi.fn(),
    updateMealPost: vi.fn(),
    setPostReaction: vi.fn(),
    removePostReaction: vi.fn(),
    fetchImage: vi.fn(),
  },
}))

vi.mock('../src/api/recipes.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchRecipes: vi.fn(),
  fetchFavoriteRecipes: vi.fn(),
}))

const makePost = (id, title, description = null) => ({
  id,
  description,
  created_at: new Date().toISOString(),
  author: { id: 7, user_name: 'maya', name: 'Maya', surname: 'Chen' },
  recipe: {
    meal_id: `recipe-${id}`,
    title,
    total_prep_minutes: 20,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
    photo_url: null,
  },
  image_urls: [],
  reactions: { like_count: 0, dislike_count: 0, my_reaction: null },
})

const page = (items, nextBeforeId = null) => ({ items, next_before_id: nextBeforeId })

function renderPage() {
  return render(
    <MemoryRouter>
      <MyPostsPage />
    </MemoryRouter>,
  )
}

const postTitles = () =>
  screen
    .queryAllByRole('article')
    .map((article) => article.getAttribute('aria-label'))
    .filter(Boolean)

beforeEach(() => {
  vi.resetAllMocks()
  api.listMyMealPosts.mockResolvedValue(page([]))
})

describe('MyPostsPage', () => {
  it('lists the user’s own posts under a My posts heading', async () => {
    api.listMyMealPosts.mockResolvedValue(page([makePost(2, 'Lentil soup'), makePost(1, 'Menemen')]))

    renderPage()

    expect(screen.getByRole('heading', { name: 'My posts' })).toBeInTheDocument()
    expect(await screen.findByRole('article', { name: 'Lentil soup' })).toBeInTheDocument()
    expect(postTitles()).toEqual(['Lentil soup', 'Menemen'])
    expect(api.listMyMealPosts).toHaveBeenCalledWith()
  })

  it('links back to the profile', () => {
    renderPage()

    expect(screen.getByRole('link', { name: /Back to profile/ })).toHaveAttribute('href', '/profile')
  })

  it('shows an empty state with a way to share a first meal', async () => {
    renderPage()

    expect(await screen.findByText("You haven't shared any meals yet")).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Share a meal' }).length).toBeGreaterThan(0)
  })

  it('reports a failed load and retries', async () => {
    const user = userEvent.setup()
    api.listMyMealPosts
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(page([makePost(1, 'Menemen')]))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('article', { name: 'Menemen' })).toBeInTheDocument()
  })

  it('lets the author edit and delete posts here', async () => {
    api.listMyMealPosts.mockResolvedValue(page([makePost(1, 'Menemen')]))
    renderPage()

    const card = await screen.findByRole('article', { name: 'Menemen' })

    expect(within(card).getByRole('button', { name: 'Edit post' })).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Delete post' })).toBeInTheDocument()
  })

  it('removes a deleted post and confirms it', async () => {
    const user = userEvent.setup()
    api.listMyMealPosts.mockResolvedValue(page([makePost(2, 'Lentil soup'), makePost(1, 'Menemen')]))
    api.deleteMealPost.mockResolvedValue(null)
    renderPage()
    const card = await screen.findByRole('article', { name: 'Menemen' })

    await user.click(within(card).getByRole('button', { name: 'Delete post' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(api.deleteMealPost).toHaveBeenCalledWith(1)
    expect(await screen.findByRole('status')).toHaveTextContent('Your post was deleted.')
    expect(postTitles()).toEqual(['Lentil soup'])
  })

  it('keeps the post and shows the reason when deleting fails', async () => {
    const user = userEvent.setup()
    api.listMyMealPosts.mockResolvedValue(page([makePost(1, 'Menemen')]))
    api.deleteMealPost.mockRejectedValue(new Error('Could not delete the post. Please try again.'))
    renderPage()
    const card = await screen.findByRole('article', { name: 'Menemen' })

    await user.click(within(card).getByRole('button', { name: 'Delete post' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Could not delete the post. Please try again.')).toBeInTheDocument()
    expect(postTitles()).toEqual(['Menemen'])
  })

  it('opens the edit form for a post', async () => {
    const user = userEvent.setup()
    api.listMyMealPosts.mockResolvedValue(page([makePost(1, 'Menemen', 'Old caption')]))
    renderPage()
    const card = await screen.findByRole('article', { name: 'Menemen' })

    await user.click(within(card).getByRole('button', { name: 'Edit post' }))

    expect(screen.getByRole('dialog')).toHaveTextContent('Edit')
  })

  it('lets the author react to their own post', async () => {
    const user = userEvent.setup()
    api.listMyMealPosts.mockResolvedValue(page([makePost(1, 'Menemen')]))
    api.setPostReaction.mockResolvedValue({ like_count: 1, dislike_count: 0, my_reaction: 'like' })
    renderPage()
    const card = await screen.findByRole('article', { name: 'Menemen' })

    await user.click(within(card).getByRole('button', { name: /^Like/ }))

    expect(await within(card).findByRole('button', { name: 'Like 1' })).toBeInTheDocument()
  })

  it('puts a meal published from here at the top', async () => {
    const user = userEvent.setup()
    api.listMyMealPosts.mockResolvedValue(page([makePost(1, 'Older meal')]))
    fetchRecipes.mockResolvedValue([{ meal_id: 'r-9', title: 'Menemen', status: 'approved' }])
    fetchFavoriteRecipes.mockResolvedValue([])
    api.publishMealPost.mockResolvedValue(makePost(9, 'Menemen'))
    renderPage()
    await screen.findByRole('article', { name: 'Older meal' })

    await user.click(screen.getByRole('button', { name: 'Share a meal' }))
    const dialog = screen.getByRole('dialog', { name: 'Share a meal' })
    await user.click(await within(dialog).findByRole('radio', { name: 'Menemen' }))
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your meal was published.')
    expect(postTitles()).toEqual(['Menemen', 'Older meal'])
  })
})
