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
    setPostReaction: vi.fn(),
    removePostReaction: vi.fn(),
    fetchImage: vi.fn(),
    listFriendRequests: vi.fn(),
    listSentFriendRequests: vi.fn(),
    listFriends: vi.fn(),
    searchUsers: vi.fn(),
  },
}))

const reactions = (like_count, dislike_count, my_reaction = null) => ({
  like_count,
  dislike_count,
  my_reaction,
})

const makePost = (id, title, postReactions = reactions(0, 0)) => ({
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
  reactions: postReactions,
})

const page = (items) => ({ items, next_before_id: null })

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function renderWithPost(post) {
  api.listMealPosts.mockResolvedValue(page([post]))
  render(
    <MemoryRouter>
      <SocialPage />
    </MemoryRouter>,
  )
  return screen.findByRole('article', { name: post.recipe.title })
}

const likeIn = (card) => within(card).getByRole('button', { name: /^Like/ })
const dislikeIn = (card) => within(card).getByRole('button', { name: /^Dislike/ })

beforeEach(() => {
  vi.resetAllMocks()
  api.listFriendsMealPosts.mockResolvedValue(page([]))
  api.listFriendRequests.mockResolvedValue([])
  api.listSentFriendRequests.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
})

describe('reacting to posts', () => {
  it('shows the new count at once, then keeps what the server answers', async () => {
    const user = userEvent.setup()
    const request = deferred()
    api.setPostReaction.mockReturnValue(request.promise)
    const card = await renderWithPost(makePost(1, 'Menemen', reactions(23, 1)))

    await user.click(likeIn(card))

    expect(likeIn(card)).toHaveAccessibleName('Like 24')
    expect(likeIn(card)).toHaveAttribute('aria-pressed', 'true')
    expect(api.setPostReaction).toHaveBeenCalledWith(1, 'like')

    // Someone else liked it meanwhile; the server count wins.
    request.resolve(reactions(25, 1, 'like'))
    expect(await within(card).findByRole('button', { name: 'Like 25' })).toBeInTheDocument()
  })

  it('takes a reaction back when the same button is clicked again', async () => {
    const user = userEvent.setup()
    api.removePostReaction.mockResolvedValue(reactions(23, 1))
    const card = await renderWithPost(makePost(1, 'Menemen', reactions(24, 1, 'like')))

    await user.click(likeIn(card))

    expect(api.removePostReaction).toHaveBeenCalledWith(1)
    expect(api.setPostReaction).not.toHaveBeenCalled()
    expect(likeIn(card)).toHaveAccessibleName('Like 23')
    expect(likeIn(card)).toHaveAttribute('aria-pressed', 'false')
  })

  it('switches from like to dislike', async () => {
    const user = userEvent.setup()
    api.setPostReaction.mockResolvedValue(reactions(23, 2, 'dislike'))
    const card = await renderWithPost(makePost(1, 'Menemen', reactions(24, 1, 'like')))

    await user.click(dislikeIn(card))

    expect(api.setPostReaction).toHaveBeenCalledWith(1, 'dislike')
    expect(likeIn(card)).toHaveAccessibleName('Like 23')
    expect(dislikeIn(card)).toHaveAccessibleName('Dislike 2')
    expect(dislikeIn(card)).toHaveAttribute('aria-pressed', 'true')
  })

  it('puts the old counts back and tells the user when saving fails', async () => {
    const user = userEvent.setup()
    api.setPostReaction.mockRejectedValue(new Error('Network down'))
    const card = await renderWithPost(makePost(1, 'Menemen', reactions(23, 1)))

    await user.click(likeIn(card))

    expect(await within(card).findByRole('alert')).toHaveTextContent(
      "Couldn't save your reaction. Please try again.",
    )
    expect(likeIn(card)).toHaveAccessibleName('Like 23')
    expect(likeIn(card)).toHaveAttribute('aria-pressed', 'false')
  })

  it('sends one request even when the user clicks twice quickly', async () => {
    const user = userEvent.setup()
    const request = deferred()
    api.setPostReaction.mockReturnValue(request.promise)
    const card = await renderWithPost(makePost(1, 'Menemen', reactions(0, 0)))

    await user.click(likeIn(card))
    expect(likeIn(card)).toBeDisabled()
    await user.click(likeIn(card))

    request.resolve(reactions(1, 0, 'like'))
    expect(await within(card).findByRole('button', { name: 'Like 1' })).toBeEnabled()
    expect(api.setPostReaction).toHaveBeenCalledTimes(1)
  })

  it('keeps the same post in step across both feeds', async () => {
    const user = userEvent.setup()
    const post = makePost(1, 'Menemen', reactions(0, 0))
    api.listFriendsMealPosts.mockResolvedValue(page([post]))
    api.setPostReaction.mockResolvedValue(reactions(1, 0, 'like'))
    await renderWithPost(post)

    await user.click(screen.getByRole('tab', { name: 'Friends' }))
    const friendsCard = await within(
      screen.getByRole('tabpanel', { name: 'friends feed' }),
    ).findByRole('article', { name: 'Menemen' })
    await user.click(likeIn(friendsCard))
    await within(friendsCard).findByRole('button', { name: 'Like 1' })

    await user.click(screen.getByRole('tab', { name: 'Global' }))
    const globalCard = screen.getByRole('article', { name: 'Menemen' })
    expect(likeIn(globalCard)).toHaveAccessibleName('Like 1')
    expect(likeIn(globalCard)).toHaveAttribute('aria-pressed', 'true')
  })
})
