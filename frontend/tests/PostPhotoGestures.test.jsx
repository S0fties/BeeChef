import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MealPostCard from '../src/components/social/MealPostCard.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: { fetchImage: vi.fn() },
}))

// The real lightbox draws a full-screen carousel with pinch zoom; here a small
// stand-in shows which photos it got, which one it opened on, and lets the
// test close it.
vi.mock('yet-another-react-lightbox', () => ({
  default: ({ open, slides, index, close }) =>
    open ? (
      <div role="dialog" aria-label="Photo viewer">
        <p>{`Opened on ${index + 1} of ${slides.length}`}</p>
        {slides.map((slide) => (
          <img key={slide.src} src={slide.src} alt={slide.alt} />
        ))}
        <button type="button" onClick={close}>
          Close viewer
        </button>
      </div>
    ) : null,
}))
vi.mock('yet-another-react-lightbox/plugins/zoom', () => ({ default: () => null }))

const post = (reactions = { like_count: 3, dislike_count: 0, my_reaction: null }) => ({
  id: 7,
  description: null,
  created_at: new Date().toISOString(),
  author: { id: 3, user_name: 'omar', name: 'Omar', surname: 'Patel' },
  recipe: {
    meal_id: 'recipe-1',
    title: 'Tomato pasta',
    total_prep_minutes: 25,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
    photo_url: null,
  },
  image_urls: ['/api/v1/posts/7/images/1', '/api/v1/posts/7/images/2'],
  reactions,
})

async function renderCard(postData = post(), onReact = vi.fn()) {
  render(<MealPostCard post={postData} onReact={onReact} />)
  await screen.findByRole('img', { name: 'Photo 2 of 2' })
  return onReact
}

const photo = (n) => screen.getByRole('img', { name: `Photo ${n} of 2` })

beforeEach(() => {
  vi.resetAllMocks()
  let next = 0
  // A subclass keeps `new URL(...)` working, which the lazy-loaded viewer's
  // dynamic import relies on; only the object URL helpers are faked.
  class TestURL extends URL {}
  TestURL.createObjectURL = vi.fn(() => `blob:photo-${++next}`)
  TestURL.revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', TestURL)
  api.fetchImage.mockImplementation((path) => Promise.resolve(new Blob([path])))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('double tap to like', () => {
  it('likes the post', async () => {
    const user = userEvent.setup()
    const onReact = await renderCard()

    await user.dblClick(photo(1))

    expect(onReact).toHaveBeenCalledTimes(1)
    expect(onReact).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }), 'like')
  })

  it('shows a short like animation over the photo', async () => {
    const user = userEvent.setup()
    await renderCard()

    await user.dblClick(photo(1))

    expect(screen.getByTestId('like-burst')).toBeInTheDocument()
  })

  it('never takes a like back', async () => {
    const user = userEvent.setup()
    const onReact = await renderCard(
      post({ like_count: 4, dislike_count: 0, my_reaction: 'like' }),
    )

    await user.dblClick(photo(1))

    expect(onReact).not.toHaveBeenCalled()
    expect(screen.getByTestId('like-burst')).toBeInTheDocument()
  })

  it('turns a dislike into a like', async () => {
    const user = userEvent.setup()
    const onReact = await renderCard(
      post({ like_count: 3, dislike_count: 1, my_reaction: 'dislike' }),
    )

    await user.dblClick(photo(2))

    expect(onReact).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }), 'like')
  })

  it('does not open the photo viewer', async () => {
    const user = userEvent.setup()
    await renderCard()

    await user.dblClick(photo(1))
    // Wait past the single-tap delay to be sure nothing opens late.
    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(screen.queryByRole('dialog', { name: 'Photo viewer' })).not.toBeInTheDocument()
  })
})

describe('photo viewer', () => {
  it('opens full screen on the tapped photo', async () => {
    const user = userEvent.setup()
    await renderCard()

    await user.click(photo(2))

    const viewer = await screen.findByRole('dialog', { name: 'Photo viewer' })
    expect(viewer).toHaveTextContent('Opened on 2 of 2')
    expect(within(viewer).getAllByRole('img')).toHaveLength(2)
  })

  it('does not like the post on a single tap', async () => {
    const user = userEvent.setup()
    const onReact = await renderCard()

    await user.click(photo(1))
    await screen.findByRole('dialog', { name: 'Photo viewer' })

    expect(onReact).not.toHaveBeenCalled()
  })

  it('closes again', async () => {
    const user = userEvent.setup()
    await renderCard()

    await user.click(photo(1))
    await user.click(await screen.findByRole('button', { name: 'Close viewer' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Photo viewer' })).not.toBeInTheDocument()
    })
  })

  it('opens from the keyboard too', async () => {
    const user = userEvent.setup()
    await renderCard()

    screen.getByRole('button', { name: 'View photo 1 of 2' }).focus()
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('dialog', { name: 'Photo viewer' })).toHaveTextContent(
      'Opened on 1 of 2',
    )
  })
})
