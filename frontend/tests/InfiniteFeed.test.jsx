import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MealFeed from '../src/components/social/MealFeed.jsx'

vi.mock('../src/services/api', () => ({
  api: { fetchImage: vi.fn() },
}))

const post = {
  id: 1,
  description: null,
  created_at: new Date().toISOString(),
  author: { id: 3, user_name: 'omar', name: 'Omar', surname: 'Patel' },
  recipe: {
    meal_id: 'r1',
    title: 'Menemen',
    total_prep_minutes: 10,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
  },
  image_urls: [],
}

const feed = (props) => (
  <MealFeed posts={[post]} loading={false} error="" hasMore onLoadMore={() => {}} {...props} />
)

// jsdom has no IntersectionObserver; this one lets a test scroll to the end.
let observers
class FakeObserver {
  constructor(callback) {
    this.callback = callback
    this.active = false
    observers.push(this)
  }
  observe() {
    this.active = true
  }
  disconnect() {
    this.active = false
  }
}

const reachEnd = (isIntersecting = true) =>
  act(() => {
    observers.filter((o) => o.active).forEach((o) => o.callback([{ isIntersecting }]))
  })

describe('MealFeed infinite scroll', () => {
  beforeEach(() => {
    observers = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads older posts when the end of the feed comes near, without a button', () => {
    const onLoadMore = vi.fn()
    render(feed({ onLoadMore }))
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()

    reachEnd(false)
    expect(onLoadMore).not.toHaveBeenCalled()

    reachEnd()
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('asks for one page at a time', () => {
    const onLoadMore = vi.fn()
    render(feed({ onLoadMore, loadingMore: true }))

    reachEnd()

    expect(onLoadMore).not.toHaveBeenCalled()
    expect(screen.getByRole('status', { name: 'Loading more posts' })).toBeInTheDocument()
  })

  it('keeps loading when a short page leaves the end in view', () => {
    const onLoadMore = vi.fn()
    const { rerender } = render(feed({ onLoadMore }))
    reachEnd()

    rerender(feed({ onLoadMore, loadingMore: true }))
    rerender(feed({ onLoadMore, posts: [post, { ...post, id: 2 }] }))
    // A new observer reports the current position straight away.
    reachEnd()

    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it('stops on the last page', () => {
    const onLoadMore = vi.fn()
    render(feed({ onLoadMore, hasMore: false }))

    reachEnd()

    expect(onLoadMore).not.toHaveBeenCalled()
  })

  it('waits for the user after a failure instead of retrying in a loop', async () => {
    const user = userEvent.setup()
    const onLoadMore = vi.fn()
    render(feed({ onLoadMore, loadMoreError: 'Timeout' }))

    reachEnd()
    expect(onLoadMore).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })
})
