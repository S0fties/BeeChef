import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MealPostCard from '../src/components/social/MealPostCard.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: { fetchImage: vi.fn() },
}))

const recipe = {
  meal_id: 'recipe-1',
  title: 'Tomato pasta',
  total_prep_minutes: 25,
  servings: 2,
  tags: ['quick'],
  ingredients: [{ name: 'tomato', quantity: 3, unit: 'piece' }],
  required_appliances: ['stove'],
  blocks: [
    {
      block_id: 'sauce',
      title: 'Tomato sauce',
      is_assembly: false,
      steps: [
        {
          step_order: 1,
          action: 'simmer',
          target_ingredients: ['tomato'],
          parameters: { duration_sec: 600 },
          instruction_text: 'Simmer the tomatoes for 10 minutes.',
        },
      ],
    },
  ],
}

const basePost = {
  id: 7,
  description: 'A little olive oil and fresh herbs go a long way.',
  created_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  author: { id: 3, user_name: 'omar.kitchen', name: 'Omar', surname: 'Patel' },
  recipe,
  image_urls: [],
}

const withPhotos = {
  ...basePost,
  image_urls: ['/api/v1/posts/7/images/1', '/api/v1/posts/7/images/2'],
}

const card = () => screen.getByRole('article', { name: 'Tomato pasta' })

// Makes each object URL name the path it was downloaded from, so a test can
// tell which photo ended up where.
function namePhotosByPath() {
  const paths = new WeakMap()
  api.fetchImage.mockImplementation((path) => {
    const blob = new Blob([path])
    paths.set(blob, path)
    return Promise.resolve(blob)
  })
  URL.createObjectURL.mockImplementation((blob) => `blob:${paths.get(blob)}`)
}

beforeEach(() => {
  vi.resetAllMocks()
  let next = 0
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => `blob:photo-${++next}`),
    revokeObjectURL: vi.fn(),
  })
  api.fetchImage.mockImplementation((path) => Promise.resolve(new Blob([path])))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MealPostCard', () => {
  it('shows the author, time, caption and the shared recipe card', () => {
    render(<MealPostCard post={basePost} />)

    expect(card()).toHaveTextContent('Omar Patel')
    expect(card()).toHaveTextContent('@omar.kitchen')
    expect(screen.getByText('2 min ago')).toHaveAttribute('dateTime', basePost.created_at)
    expect(card()).toHaveTextContent('A little olive oil and fresh herbs go a long way.')
    expect(within(card()).getByRole('heading', { name: 'Tomato pasta' })).toBeInTheDocument()
  })

  it('opens the full recipe in a sheet, so the feed keeps its place', async () => {
    const user = userEvent.setup()
    render(<MealPostCard post={basePost} />)

    await user.click(within(card()).getByRole('button', { name: /View details/ }))

    expect(screen.queryByRole('region', { name: 'Tomato pasta details' })).not.toBeInTheDocument()
    const details = screen.getByRole('dialog', { name: 'Tomato pasta' })
    expect(details).toHaveTextContent('Simmer the tomatoes for 10 minutes.')
    expect(details).toHaveTextContent('tomato')
    // Stock notes would describe the author's kitchen, not the reader's.
    expect(details).not.toHaveTextContent('Pantry staple')
    expect(details).not.toHaveTextContent('In stock')

    await user.click(within(details).getByRole('button', { name: 'Close recipe details' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is read-only: the recipe card offers no actions in the feed', () => {
    render(<MealPostCard post={basePost} />)

    for (const name of [/favorite/i, /publish/i, /approve/i, /delete/i, /edit/i]) {
      expect(within(card()).queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('leaves out the empty photo box and loads nothing when there are no photos', () => {
    render(<MealPostCard post={{ ...basePost, description: null }} />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(within(card()).queryByText('No photo')).not.toBeInTheDocument()
    expect(within(card()).getByRole('button', { name: /View details/ })).toBeInTheDocument()
    expect(api.fetchImage).not.toHaveBeenCalled()
  })

  it('shows every post photo but never uses one as the recipe cover', async () => {
    render(<MealPostCard post={withPhotos} />)

    expect(await screen.findByRole('img', { name: 'Photo 1 of 2' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Photo 2 of 2' })).toBeInTheDocument()
    // The recipe has no photo of its own, so its card shows none.
    expect(within(card()).queryByTestId('recipe-cover-placeholder')).not.toBeInTheDocument()
    expect(within(card()).queryByRole('img', { name: 'Tomato pasta' })).not.toBeInTheDocument()
    expect(api.fetchImage.mock.calls.map(([path]) => path)).toEqual(withPhotos.image_urls)
  })

  it("uses the recipe's own photo as the card cover", async () => {
    const recipePhoto = '/api/v1/posts/7/recipe-photo?v=1'
    namePhotosByPath()
    render(<MealPostCard post={{ ...withPhotos, recipe: { ...recipe, photo_url: recipePhoto } }} />)

    expect(await within(card()).findByRole('img', { name: 'Tomato pasta' })).toHaveAttribute(
      'src',
      `blob:${recipePhoto}`,
    )
    // Post photos stay in the gallery.
    expect(await screen.findByRole('img', { name: 'Photo 1 of 2' })).toHaveAttribute(
      'src',
      `blob:${withPhotos.image_urls[0]}`,
    )
  })

  it('keeps the space of a recipe photo while it loads, so the feed does not jump', () => {
    api.fetchImage.mockReturnValue(new Promise(() => {}))
    render(
      <MealPostCard
        post={{
          ...basePost,
          recipe: { ...recipe, photo_url: '/api/v1/posts/7/recipe-photo?v=1' },
        }}
      />,
    )

    expect(within(card()).getByTestId('recipe-cover-placeholder')).toBeInTheDocument()
  })

  it('shows the recipe photo even when the post has no photos of its own', async () => {
    const recipePhoto = '/api/v1/posts/7/recipe-photo?v=1'
    namePhotosByPath()
    render(<MealPostCard post={{ ...basePost, recipe: { ...recipe, photo_url: recipePhoto } }} />)

    expect(await within(card()).findByRole('img', { name: 'Tomato pasta' })).toHaveAttribute(
      'src',
      `blob:${recipePhoto}`,
    )
    expect(screen.queryByRole('group', { name: 'Photos' })).not.toBeInTheDocument()
  })

  it('shows a quiet placeholder for a photo that cannot be loaded', async () => {
    api.fetchImage.mockImplementation((path) =>
      path.endsWith('/2') ? Promise.reject(new Error('Network down')) : Promise.resolve(new Blob()),
    )

    render(<MealPostCard post={withPhotos} />)

    expect(await screen.findByText('Photo unavailable')).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Photo 1 of 2' })).toBeInTheDocument()
  })

  it('releases photo memory when the card goes away', async () => {
    const { unmount } = render(<MealPostCard post={withPhotos} />)
    await screen.findByRole('img', { name: 'Photo 2 of 2' })

    unmount()

    await waitFor(() => {
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-1')
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-2')
    })
  })
})

describe('MealPostCard photo carousel', () => {
  const threePhotos = {
    ...basePost,
    image_urls: [
      '/api/v1/posts/7/images/1',
      '/api/v1/posts/7/images/2',
      '/api/v1/posts/7/images/3',
    ],
  }

  const activeDot = () =>
    screen.getAllByTestId('photo-dot').findIndex((dot) => dot.dataset.active === 'true')

  it('shows no arrows or dots for a single photo', async () => {
    render(<MealPostCard post={{ ...basePost, image_urls: ['/api/v1/posts/7/images/1'] }} />)

    await screen.findByRole('img', { name: 'Photo 1 of 1' })
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Previous photo' })).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('photo-dot')).toHaveLength(0)
  })

  it('starts on the first photo with one dot per photo', async () => {
    render(<MealPostCard post={threePhotos} />)

    await screen.findByRole('img', { name: 'Photo 1 of 3' })
    expect(screen.getAllByTestId('photo-dot')).toHaveLength(3)
    expect(activeDot()).toBe(0)
    expect(screen.getByText('Showing photo 1 of 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Previous photo' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next photo' })).toBeInTheDocument()
  })

  it('moves between photos with the arrow buttons', async () => {
    const user = userEvent.setup()
    render(<MealPostCard post={threePhotos} />)
    await screen.findByRole('img', { name: 'Photo 1 of 3' })

    await user.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(activeDot()).toBe(1)
    expect(screen.getByText('Showing photo 2 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous photo' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(activeDot()).toBe(2)
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Previous photo' }))
    expect(activeDot()).toBe(1)
  })

  it('follows the photo the user swiped to', async () => {
    render(<MealPostCard post={threePhotos} />)
    await screen.findByRole('img', { name: 'Photo 1 of 3' })
    const track = screen.getByRole('group', { name: 'Photos' })
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 300 })

    track.scrollLeft = 600
    fireEvent.scroll(track)

    expect(activeDot()).toBe(2)
    expect(screen.getByText('Showing photo 3 of 3')).toBeInTheDocument()
  })
})
