import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MealPostCard from '../src/components/social/MealPostCard.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: { fetchImage: vi.fn() },
}))

const post = (id) => ({
  id,
  description: null,
  created_at: new Date().toISOString(),
  author: { id: 3, user_name: 'omar', name: 'Omar', surname: 'Patel' },
  recipe: {
    meal_id: `r${id}`,
    title: `Meal ${id}`,
    total_prep_minutes: 10,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
    photo_url: `/api/v1/posts/${id}/recipe-photo?v=1`,
  },
  image_urls: [`/api/v1/posts/${id}/images/1`],
})

// jsdom has no IntersectionObserver; this one lets a test scroll to a post.
let observers
class FakeObserver {
  constructor(callback) {
    this.callback = callback
    observers.push(this)
  }
  observe(element) {
    this.element = element
  }
  disconnect() {
    this.element = null
  }
}

const scrollTo = (name, isIntersecting = true) =>
  act(async () => {
    const card = screen.getByRole('article', { name })
    observers.filter((o) => o.element === card).forEach((o) => o.callback([{ isIntersecting }]))
  })

const requested = () => api.fetchImage.mock.calls.map(([path]) => path)

describe('feed photos', () => {
  beforeEach(() => {
    observers = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:photo'),
      revokeObjectURL: vi.fn(),
    })
    api.fetchImage.mockReset()
    api.fetchImage.mockImplementation(() => Promise.resolve(new Blob(['jpg'])))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('are downloaded only for posts near the screen', async () => {
    render(
      <>
        <MealPostCard post={post(1)} />
        <MealPostCard post={post(2)} />
      </>,
    )
    await scrollTo('Meal 2', false)
    expect(requested()).toEqual([])

    await scrollTo('Meal 1')

    expect(requested()).toEqual(['/api/v1/posts/1/images/1', '/api/v1/posts/1/recipe-photo?v=1'])
    expect(await screen.findByRole('img', { name: 'Photo 1 of 1' })).toBeInTheDocument()
  })

  it('stay once loaded, so scrolling back does not download them again', async () => {
    render(<MealPostCard post={post(1)} />)
    await scrollTo('Meal 1')

    await scrollTo('Meal 1', false)
    await scrollTo('Meal 1')

    expect(requested()).toHaveLength(2)
    expect(screen.getByRole('img', { name: 'Photo 1 of 1' })).toBeInTheDocument()
  })

  it('keep their space before they are downloaded, so the feed does not jump', () => {
    render(<MealPostCard post={post(1)} />)

    expect(screen.getByRole('group', { name: 'Photos' })).toBeInTheDocument()
    expect(screen.getByTestId('recipe-cover-placeholder')).toBeInTheDocument()
  })

  it('load right away in browsers without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    render(<MealPostCard post={post(1)} />)

    expect(requested()).toHaveLength(2)
  })
})
