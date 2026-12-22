import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get_user_photo } from '../src/api/user_pp.js'
import AddFriendDialog from '../src/components/social/AddFriendDialog.jsx'
import FriendRequestsDialog from '../src/components/social/FriendRequestsDialog.jsx'
import FriendsPanel from '../src/components/social/FriendsPanel.jsx'
import MealPostCard from '../src/components/social/MealPostCard.jsx'

vi.mock('../src/services/api', () => ({
  api: { fetchImage: vi.fn() },
}))
vi.mock('../src/api/user_pp.js', () => ({ get_user_photo: vi.fn() }))

const omar = { id: 3, user_name: 'omar', name: 'Omar', surname: 'Patel', has_photo: true }
const lina = { id: 4, user_name: 'lina', name: 'Lina', surname: 'Berg', has_photo: false }

const post = (id, author) => ({
  id,
  description: null,
  created_at: new Date().toISOString(),
  author,
  recipe: {
    meal_id: `r${id}`,
    title: `Meal ${id}`,
    total_prep_minutes: 10,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
  },
  image_urls: [],
})

const avatars = (container) => [...container.querySelectorAll('img[src^="blob:avatar"]')]

beforeEach(() => {
  let next = 0
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => `blob:avatar-${++next}`),
    revokeObjectURL: vi.fn(),
  })
  get_user_photo.mockReset()
  get_user_photo.mockResolvedValue(new Blob(['png']))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('profile photos in the feed', () => {
  it("shows the author's photo, or their initial without asking for a photo", async () => {
    const { container } = render(
      <>
        <MealPostCard post={post(1, omar)} />
        <MealPostCard post={post(2, lina)} />
      </>,
    )

    await waitFor(() => expect(avatars(container)).toHaveLength(1))
    expect(screen.getByRole('article', { name: 'Meal 2' })).toHaveTextContent(/^L/)
    expect(get_user_photo.mock.calls).toEqual([[3]])
  })

  it('downloads a photo once for all posts of the same author, and frees it with the last', async () => {
    const both = (
      <>
        <MealPostCard key="1" post={post(1, omar)} />
        <MealPostCard key="2" post={post(2, omar)} />
      </>
    )
    const { container, rerender, unmount } = render(both)
    await waitFor(() => expect(avatars(container)).toHaveLength(2))
    expect(get_user_photo).toHaveBeenCalledTimes(1)

    rerender(
      <>
        <MealPostCard key="1" post={post(1, omar)} />
      </>,
    )
    await Promise.resolve()
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()

    unmount()
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1))
  })

  it('keeps the initial when the photo cannot be loaded', async () => {
    get_user_photo.mockRejectedValue(new Error('Network down'))
    const { container } = render(<MealPostCard post={post(1, omar)} />)

    await waitFor(() => expect(get_user_photo).toHaveBeenCalled())
    expect(avatars(container)).toHaveLength(0)
    expect(screen.getByRole('article', { name: 'Meal 1' })).toHaveTextContent(/^O/)
  })
})

describe('profile photos in the friend lists', () => {
  const noop = () => {}

  it('shows them in the friends list', async () => {
    const { container } = render(
      <FriendsPanel friends={[omar, lina]} loading={false} error="" removingFriendId={null} onClose={noop} />,
    )
    await waitFor(() => expect(avatars(container)).toHaveLength(1))
  })

  it('shows them in the user search', async () => {
    const { container } = render(
      <AddFriendDialog
        username="o"
        results={[omar, lina]}
        sentUserIds={new Set()}
        sendingUserId={null}
        hasSearched
        onUsernameChange={noop}
        onSearch={noop}
        onClose={noop}
      />,
    )
    await waitFor(() => expect(avatars(container)).toHaveLength(1))
  })

  it("shows the sender's photo in friend requests", async () => {
    // A request has its own id; the photo belongs to user_id.
    const request = { ...omar, id: 90, user_id: 3 }
    const { container } = render(
      <FriendRequestsDialog
        receivedRequests={[request]}
        sentRequests={[]}
        activeTab="received"
        loading={false}
        respondingRequestId={null}
        cancellingRequestId={null}
        onClose={noop}
      />,
    )
    await waitFor(() => expect(avatars(container)).toHaveLength(1))
    expect(get_user_photo).toHaveBeenCalledWith(3)
  })
})
