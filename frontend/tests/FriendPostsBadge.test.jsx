import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SocialPage from '../src/pages/SocialPage.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listMealPosts: vi.fn(),
    listFriendsMealPosts: vi.fn(),
    countUnseenFriendPosts: vi.fn(),
    markFriendPostsSeen: vi.fn(),
    listFriendRequests: vi.fn(),
  },
}))

const emptyPage = { items: [], next_before_id: null }

const renderPage = () =>
  render(
    <MemoryRouter>
      <SocialPage />
    </MemoryRouter>,
  )

// Coming back to the browser tab checks for new posts at once.
const checkAgain = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })

beforeEach(() => {
  vi.resetAllMocks()
  api.listMealPosts.mockResolvedValue(emptyPage)
  api.listFriendsMealPosts.mockResolvedValue(emptyPage)
  api.listFriendRequests.mockResolvedValue([])
  api.countUnseenFriendPosts.mockResolvedValue({ count: 0 })
  api.markFriendPostsSeen.mockResolvedValue(null)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('new friend posts badge', () => {
  it('opens on Global and shows the number on the Friends tab', async () => {
    api.countUnseenFriendPosts.mockResolvedValue({ count: 3 })
    renderPage()

    expect(await screen.findByRole('tab', { name: 'Friends (3 new posts)' })).toHaveAttribute(
      'aria-selected',
      'false',
    )
    expect(screen.getByRole('tab', { name: 'Global' })).toHaveAttribute('aria-selected', 'true')
    expect(api.markFriendPostsSeen).not.toHaveBeenCalled()
  })

  it('goes away when the Friends tab is opened', async () => {
    const user = userEvent.setup()
    api.countUnseenFriendPosts.mockResolvedValue({ count: 1 })
    renderPage()

    await user.click(await screen.findByRole('tab', { name: 'Friends (1 new post)' }))

    expect(screen.getByRole('tab', { name: 'Friends' })).toBeInTheDocument()
    expect(api.markFriendPostsSeen).toHaveBeenCalledTimes(1)
    expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(1)
  })

  it('loads the feed again when posts arrive after it was opened', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: 'Friends' }))
    await waitFor(() => expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(1))

    api.countUnseenFriendPosts.mockResolvedValue({ count: 2 })
    await checkAgain()
    await user.click(screen.getByRole('tab', { name: 'Friends (2 new posts)' }))

    expect(api.listFriendsMealPosts).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('tab', { name: 'Friends' })).toBeInTheDocument()
  })

  it('checks again every 30 seconds', async () => {
    vi.useFakeTimers()
    renderPage()
    await act(async () => {})
    api.countUnseenFriendPosts.mockResolvedValue({ count: 1 })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })

    expect(screen.getByRole('tab', { name: 'Friends (1 new post)' })).toBeInTheDocument()
  })

  it('shows no badge when the count cannot be loaded', async () => {
    api.countUnseenFriendPosts.mockRejectedValue(new Error('Network down'))
    renderPage()

    await screen.findByText('No meals shared yet')
    expect(screen.getByRole('tab', { name: 'Friends' })).toBeInTheDocument()
  })

  it.each([
    [99, '99'],
    [100, '99+'],
  ])('shows %i new posts as %s', async (count, text) => {
    api.countUnseenFriendPosts.mockResolvedValue({ count })
    renderPage()

    // Screen readers still get the exact number.
    const tab = await screen.findByRole('tab', { name: `Friends (${count} new posts)` })
    expect(within(tab).getByText(text)).toBeInTheDocument()
  })

  it('brings the number back when marking the posts as seen failed', async () => {
    const user = userEvent.setup()
    api.countUnseenFriendPosts.mockResolvedValue({ count: 2 })
    api.markFriendPostsSeen.mockRejectedValue(new Error('Network down'))
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Friends (2 new posts)' }))
    expect(screen.getByRole('tab', { name: 'Friends' })).toBeInTheDocument()

    await checkAgain()

    expect(screen.getByRole('tab', { name: 'Friends (2 new posts)' })).toBeInTheDocument()
  })

  it('ignores an older answer that arrives after the tab was opened', async () => {
    const user = userEvent.setup()
    api.countUnseenFriendPosts.mockResolvedValueOnce({ count: 2 })
    renderPage()
    const tab = await screen.findByRole('tab', { name: 'Friends (2 new posts)' })
    let answer
    api.countUnseenFriendPosts.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    await checkAgain()

    await user.click(tab)
    await act(async () => answer({ count: 2 }))

    expect(screen.getByRole('tab', { name: 'Friends' })).toBeInTheDocument()
  })

  it('does not check while the app is in the background', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    try {
      renderPage()
      await screen.findByText('No meals shared yet')
      await checkAgain()
      expect(api.countUnseenFriendPosts).not.toHaveBeenCalled()

      hidden.mockReturnValue(false)
      await checkAgain()
      expect(api.countUnseenFriendPosts).toHaveBeenCalledTimes(1)
    } finally {
      hidden.mockRestore()
    }
  })
})
