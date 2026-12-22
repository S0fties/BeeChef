import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MyPostsPage from '../src/pages/MyPostsPage.jsx'
import SocialPage from '../src/pages/SocialPage.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listMealPosts: vi.fn(),
    listFriendsMealPosts: vi.fn(),
    listMyMealPosts: vi.fn(),
    listComments: vi.fn(),
    addComment: vi.fn(),
    deleteComment: vi.fn(),
    fetchImage: vi.fn(),
    listFriendRequests: vi.fn(),
    listSentFriendRequests: vi.fn(),
    listFriends: vi.fn(),
  },
}))

const post = (comment_count = 2) => ({
  id: 7,
  description: null,
  created_at: new Date().toISOString(),
  author: { id: 3, user_name: 'maya', name: 'Maya', surname: 'Chen', has_photo: false },
  recipe: {
    meal_id: 'r7',
    title: 'Menemen',
    total_prep_minutes: 20,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
  },
  image_urls: [],
  reactions: { like_count: 0, dislike_count: 0, my_reaction: null },
  comment_count,
})

const comment = (id, body, can_delete = false) => ({
  id,
  body,
  created_at: new Date().toISOString(),
  author: { id: 9, user_name: 'omar', name: 'Omar', surname: 'Patel', has_photo: false },
  can_delete,
})

const page = (items, next_before_id = null) => ({ items, next_before_id })

const renderPage = (Page = SocialPage) =>
  render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  )

const commentsButton = (count) => screen.findByRole('button', { name: `Comments ${count}` })

async function openComments(count = 2) {
  const user = userEvent.setup()
  renderPage()
  await user.click(await commentsButton(count))
  return { user, sheet: await screen.findByRole('dialog', { name: 'Comments' }) }
}

const input = () => screen.getByRole('textbox', { name: 'Add a comment' })
const send = () => screen.getByRole('button', { name: 'Send comment' })

beforeEach(() => {
  vi.resetAllMocks()
  api.listMealPosts.mockResolvedValue(page([post()]))
  api.listFriendsMealPosts.mockResolvedValue(page([post()]))
  api.listMyMealPosts.mockResolvedValue(page([post()]))
  api.listFriendRequests.mockResolvedValue([])
  api.listSentFriendRequests.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
  api.listComments.mockResolvedValue(page([comment(2, 'Made it twice!'), comment(1, 'Yum')]))
})

describe('reading comments', () => {
  it('loads comments only when the sheet is opened', async () => {
    renderPage()
    await commentsButton(2)
    expect(api.listComments).not.toHaveBeenCalled()
  })

  it('shows who wrote each comment', async () => {
    const { sheet } = await openComments()

    const items = await within(sheet).findAllByRole('listitem')
    expect(api.listComments).toHaveBeenCalledWith(7)
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Omar Patel')
    expect(items[0]).toHaveTextContent('Made it twice!')
    expect(items[0]).toHaveTextContent('just now')
  })

  it('invites the first comment when there are none', async () => {
    api.listMealPosts.mockResolvedValue(page([post(0)]))
    api.listComments.mockResolvedValue(page([]))
    const { sheet } = await openComments(0)

    expect(await within(sheet).findByText('No comments yet')).toBeInTheDocument()
  })

  it('loads older comments on request', async () => {
    api.listComments
      .mockResolvedValueOnce(page([comment(2, 'Newer')], 2))
      .mockResolvedValueOnce(page([comment(1, 'Older')]))
    const { user, sheet } = await openComments()

    await user.click(await within(sheet).findByRole('button', { name: 'Show older comments' }))

    expect(await within(sheet).findByText('Older')).toBeInTheDocument()
    expect(api.listComments).toHaveBeenLastCalledWith(7, { beforeId: 2 })
    expect(within(sheet).getByText('Newer')).toBeInTheDocument()
    expect(
      within(sheet).queryByRole('button', { name: 'Show older comments' }),
    ).not.toBeInTheDocument()
  })

  it('offers another try when loading fails', async () => {
    api.listComments.mockRejectedValueOnce(new Error('Network down'))
    const { user, sheet } = await openComments()

    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Network down')
    await user.click(within(sheet).getByRole('button', { name: 'Try again' }))

    expect(await within(sheet).findByText('Yum')).toBeInTheDocument()
  })

  it('locks the feed behind it, closes with Escape and gives focus back', async () => {
    const { user } = await openComments()
    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body.style.overflow).not.toBe('hidden')
    expect(await commentsButton(2)).toHaveFocus()
  })
})

describe('writing comments', () => {
  it('adds the comment on top and raises the count', async () => {
    api.addComment.mockResolvedValue(comment(3, 'Looks great!', true))
    const { user, sheet } = await openComments()
    await within(sheet).findByText('Yum')

    await user.type(input(), '  Looks great!  ')
    await user.click(send())

    expect(api.addComment).toHaveBeenCalledWith(7, 'Looks great!')
    expect(await within(sheet).findByText('Looks great!')).toBeInTheDocument()
    expect(within(sheet).getAllByRole('listitem')[0]).toHaveTextContent('Looks great!')
    expect(input()).toHaveValue('')

    await user.click(within(sheet).getByRole('button', { name: 'Close comments' }))
    expect(await commentsButton(3)).toBeInTheDocument()
  })

  it('keeps the count right in the Friends feed, which holds its own copy', async () => {
    api.addComment.mockResolvedValue(comment(3, 'Looks great!', true))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Friends' }))
    await commentsButton(2)
    await user.click(screen.getByRole('tab', { name: 'Global' }))

    await user.click(await commentsButton(2))
    await user.type(input(), 'Looks great!{Enter}')
    await user.keyboard('{Escape}')
    await commentsButton(3)
    await user.click(screen.getByRole('tab', { name: 'Friends' }))

    expect(await commentsButton(3)).toBeInTheDocument()
  })

  it('sends with Enter and starts a new line with Shift+Enter', async () => {
    api.addComment.mockResolvedValue(comment(3, 'One Two', true))
    const { user } = await openComments()

    await user.type(input(), 'One{Shift>}{Enter}{/Shift}Two{Enter}')

    expect(api.addComment).toHaveBeenCalledTimes(1)
    expect(api.addComment).toHaveBeenCalledWith(7, 'One\nTwo')
  })

  it('does not send blank comments', async () => {
    const { user } = await openComments()

    expect(send()).toBeDisabled()
    await user.type(input(), '   {Enter}')

    expect(send()).toBeDisabled()
    expect(api.addComment).not.toHaveBeenCalled()
  })

  it('sends once even when Enter is pressed twice', async () => {
    api.addComment.mockReturnValue(new Promise(() => {}))
    const { user } = await openComments()

    await user.type(input(), 'Hello{Enter}{Enter}')

    expect(api.addComment).toHaveBeenCalledTimes(1)
  })

  it('keeps the text when sending fails', async () => {
    api.addComment.mockRejectedValue(new Error('Post not found'))
    const { user, sheet } = await openComments()
    await within(sheet).findByText('Yum')

    await user.type(input(), 'Looks great!')
    await user.click(send())

    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Post not found')
    expect(input()).toHaveValue('Looks great!')
    expect(within(sheet).getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('deleting comments', () => {
  beforeEach(() => {
    api.listComments.mockResolvedValue(
      page([comment(2, 'Mine', true), comment(1, 'Not mine', false)]),
    )
  })

  it('offers it only where the server allows it, and asks first', async () => {
    const { user, sheet } = await openComments()
    await within(sheet).findByText('Mine')

    const buttons = within(sheet).getAllByRole('button', { name: 'Delete comment' })
    expect(buttons).toHaveLength(1)
    await user.click(buttons[0])
    expect(api.deleteComment).not.toHaveBeenCalled()

    await user.click(within(sheet).getByRole('button', { name: 'Keep' }))
    expect(within(sheet).getByText('Mine')).toBeInTheDocument()
    expect(api.deleteComment).not.toHaveBeenCalled()
  })

  it('removes the comment and lowers the count', async () => {
    api.deleteComment.mockResolvedValue(null)
    const { user, sheet } = await openComments()
    await within(sheet).findByText('Mine')

    await user.click(within(sheet).getByRole('button', { name: 'Delete comment' }))
    await user.click(within(sheet).getByRole('button', { name: 'Yes, delete' }))

    await waitFor(() => expect(within(sheet).queryByText('Mine')).not.toBeInTheDocument())
    expect(api.deleteComment).toHaveBeenCalledWith(7, 2)
    expect(await commentsButton(1)).toBeInTheDocument()
  })

  it('keeps the comment and says so when deleting fails', async () => {
    api.deleteComment.mockRejectedValue(new Error('Network down'))
    const { user, sheet } = await openComments()
    await within(sheet).findByText('Mine')

    await user.click(within(sheet).getByRole('button', { name: 'Delete comment' }))
    await user.click(within(sheet).getByRole('button', { name: 'Yes, delete' }))

    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Network down')
    expect(within(sheet).getByText('Mine')).toBeInTheDocument()
  })
})

it('comments also open on the My posts page', async () => {
  const user = userEvent.setup()
  renderPage(MyPostsPage)

  await user.click(await commentsButton(2))

  expect(await screen.findByText('Made it twice!')).toBeInTheDocument()
})
