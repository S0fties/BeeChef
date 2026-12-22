import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PublishMealDialog from '../src/components/social/PublishMealDialog.jsx'
import { fetchFavoriteRecipes, fetchRecipes } from '../src/api/recipes.js'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: { publishMealPost: vi.fn(), fetchImage: vi.fn() },
}))

// Only the network calls are faked; helpers such as formatTagLabel stay real.
vi.mock('../src/api/recipes.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchRecipes: vi.fn(),
  fetchFavoriteRecipes: vi.fn(),
}))

const recipe = (meal_id, title, extra = {}) => ({ meal_id, title, status: 'approved', ...extra })

const pasta = recipe('r-pasta', 'Tomato pasta')
const soup = recipe('r-soup', 'Lentil soup', { status: 'suggested' })
const rejected = recipe('r-rejected', 'Burnt toast', { status: 'rejected' })
const favoriteCake = recipe('r-cake', 'Carrot cake', { user_id: 99, is_public: true })
const publishedPost = { id: 30 }

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const photo = (name = 'meal.png', type = 'image/png') => new File(['img'], name, { type })

function renderDialog() {
  const onClose = vi.fn()
  const onPublished = vi.fn()
  render(
    <MemoryRouter>
      <PublishMealDialog onClose={onClose} onPublished={onPublished} />
    </MemoryRouter>,
  )
  return { onClose, onPublished, dialog: screen.getByRole('dialog', { name: 'Share a meal' }) }
}

const recipeList = () => screen.findByRole('radiogroup', { name: 'Recipe to share' })
const captionInput = () => screen.getByLabelText(/Caption/)
const photoInput = () => screen.getByLabelText('Add photos')
const publishButton = () => screen.getByRole('button', { name: 'Publish' })

async function chooseRecipe(user, title = 'Tomato pasta') {
  await recipeList()
  await user.click(screen.getByRole('radio', { name: title }))
}

beforeEach(() => {
  vi.resetAllMocks()
  fetchRecipes.mockResolvedValue([pasta, soup, rejected])
  fetchFavoriteRecipes.mockResolvedValue([favoriteCake, pasta])
  let next = 0
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => `blob:preview-${++next}`),
    revokeObjectURL: vi.fn(),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PublishMealDialog recipe photo', () => {
  const cakePhoto = '/api/recipes/r-cake/photo?v=5'

  beforeEach(() => {
    fetchFavoriteRecipes.mockResolvedValue([{ ...favoriteCake, image_url: cakePhoto }])
    api.fetchImage.mockResolvedValue(new Blob(['cake']))
  })

  it('shows the chosen recipe’s own photo and says it goes on the card', async () => {
    const user = userEvent.setup()
    renderDialog()

    await chooseRecipe(user, 'Carrot cake')

    const photo = await screen.findByRole('img', { name: 'Photo of Carrot cake' })
    expect(photo).toHaveAttribute('src', expect.stringMatching(/^blob:/))
    expect(api.fetchImage).toHaveBeenCalledWith(cakePhoto)
    expect(screen.getByText('This photo appears on the recipe card.')).toBeInTheDocument()
  })

  it('says when the chosen recipe has no photo', async () => {
    const user = userEvent.setup()
    renderDialog()

    await chooseRecipe(user, 'Tomato pasta')

    expect(
      screen.getByText('This recipe has no photo. You can add your own photos below.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /^Photo of/ })).not.toBeInTheDocument()
  })

  it('does not upload the recipe photo with the post', async () => {
    const user = userEvent.setup()
    api.publishMealPost.mockResolvedValue(publishedPost)
    renderDialog()

    await chooseRecipe(user, 'Carrot cake')
    await screen.findByRole('img', { name: 'Photo of Carrot cake' })
    await user.click(publishButton())

    expect(api.publishMealPost).toHaveBeenCalledWith(
      expect.objectContaining({ recipeId: 'r-cake', images: [] }),
    )
  })
})

describe('PublishMealDialog recipe choice', () => {
  it('offers the user own recipes and favorites, once each, without rejected ones', async () => {
    renderDialog()

    const list = await recipeList()
    expect(within(list).getAllByRole('radio')).toHaveLength(3)
    expect(within(list).getByRole('radio', { name: 'Tomato pasta' })).toBeInTheDocument()
    expect(within(list).getByRole('radio', { name: 'Lentil soup' })).toBeInTheDocument()
    expect(within(list).getByRole('radio', { name: 'Carrot cake' })).toBeInTheDocument()
    expect(within(list).queryByRole('radio', { name: 'Burnt toast' })).not.toBeInTheDocument()
    expect(fetchRecipes).toHaveBeenCalledWith({ onlyMine: true })
  })

  it('cannot share anything when the user has no recipe cards', async () => {
    fetchRecipes.mockResolvedValue([])
    fetchFavoriteRecipes.mockResolvedValue([])
    renderDialog()

    expect(
      await screen.findByText('You need a recipe card to share a meal.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Recipe Generator' })).toHaveAttribute(
      'href',
      '/recipes',
    )
    expect(publishButton()).toBeDisabled()
  })

  it('does not allow publishing while recipes cannot be loaded', async () => {
    fetchRecipes.mockRejectedValue(new Error('Network down'))
    renderDialog()

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    expect(publishButton()).toBeDisabled()
  })

  it('asks for a recipe before publishing', async () => {
    const user = userEvent.setup()
    const { onPublished } = renderDialog()

    await recipeList()
    await user.click(publishButton())

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a recipe to share.')
    expect(api.publishMealPost).not.toHaveBeenCalled()
    expect(onPublished).not.toHaveBeenCalled()
  })
})

describe('PublishMealDialog submitting', () => {
  it('publishes the chosen recipe with a trimmed caption and every photo', async () => {
    api.publishMealPost.mockResolvedValue(publishedPost)
    const user = userEvent.setup()
    const { onPublished, onClose } = renderDialog()
    const first = photo('first.png')
    const second = photo('second.jpg', 'image/jpeg')

    await chooseRecipe(user, 'Carrot cake')
    await user.type(captionInput(), '  Baked it for Sunday.  ')
    await user.upload(photoInput(), [first, second])
    await user.click(publishButton())

    expect(api.publishMealPost).toHaveBeenCalledWith({
      recipeId: 'r-cake',
      description: 'Baked it for Sunday.',
      images: [first, second],
    })
    expect(onPublished).toHaveBeenCalledWith(publishedPost)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('locks the form while the meal is being published', async () => {
    const request = deferred()
    api.publishMealPost.mockReturnValue(request.promise)
    const user = userEvent.setup()
    renderDialog()

    await chooseRecipe(user)
    await user.click(publishButton())

    expect(screen.getByRole('button', { name: 'Publishing...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Close share meal dialog' })).toBeDisabled()

    request.resolve(publishedPost)
  })

  it('keeps the form and shows the reason when publishing fails', async () => {
    api.publishMealPost
      .mockRejectedValueOnce(
        new Error("One of the photos isn't suitable for BeeChef. Please choose another one."),
      )
      .mockResolvedValueOnce(publishedPost)
    const user = userEvent.setup()
    const { onPublished, onClose } = renderDialog()

    await chooseRecipe(user)
    await user.type(captionInput(), 'Dinner')
    await user.click(publishButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "One of the photos isn't suitable for BeeChef. Please choose another one.",
    )
    expect(onPublished).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(captionInput()).toHaveValue('Dinner')
    expect(screen.getByRole('radio', { name: 'Tomato pasta' })).toBeChecked()

    await user.click(publishButton())

    expect(onPublished).toHaveBeenCalledWith(publishedPost)
  })

  it('falls back to a generic message when the error has none', async () => {
    api.publishMealPost.mockRejectedValue(new Error(''))
    const user = userEvent.setup()
    renderDialog()

    await chooseRecipe(user)
    await user.click(publishButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not publish the meal. Please try again.',
    )
  })
})

describe('PublishMealDialog cancelling', () => {
  it.each([
    ['the Cancel button', (user) => user.click(screen.getByRole('button', { name: 'Cancel' }))],
    [
      'the close button',
      (user) => user.click(screen.getByRole('button', { name: 'Close share meal dialog' })),
    ],
    ['the Escape key', (user) => user.keyboard('{Escape}')],
  ])('closes without publishing via %s', async (_, close) => {
    const user = userEvent.setup()
    const { onClose } = renderDialog()

    await chooseRecipe(user)
    await close(user)

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(api.publishMealPost).not.toHaveBeenCalled()
  })
})

describe('PublishMealDialog photos', () => {
  it('previews each photo and lets the user remove one', async () => {
    api.publishMealPost.mockResolvedValue(publishedPost)
    const user = userEvent.setup()
    const { dialog } = renderDialog()
    const first = photo('first.png')
    const second = photo('second.png')

    await chooseRecipe(user)
    await user.upload(photoInput(), [first, second])

    expect(within(dialog).getByRole('img', { name: 'Photo 1 preview' })).toHaveAttribute(
      'src',
      'blob:preview-1',
    )
    expect(within(dialog).getByRole('img', { name: 'Photo 2 preview' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }))

    expect(within(dialog).getAllByRole('img')).toHaveLength(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1')

    await user.click(publishButton())
    expect(api.publishMealPost).toHaveBeenCalledWith(
      expect.objectContaining({ images: [second] }),
    )
  })

  it('accepts several supported photos from the picker', () => {
    renderDialog()

    expect(photoInput()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp')
    expect(photoInput()).toHaveAttribute('multiple')
  })

  it('keeps at most four photos', async () => {
    const user = userEvent.setup()
    const { dialog } = renderDialog()

    await recipeList()
    await user.upload(photoInput(), [photo('1.png'), photo('2.png'), photo('3.png')])
    await user.upload(photoInput(), [photo('4.png'), photo('5.png')])

    expect(within(dialog).getAllByRole('img')).toHaveLength(4)
    expect(screen.getByRole('alert')).toHaveTextContent('You can add up to 4 photos.')
    expect(screen.queryByLabelText('Add photos')).not.toBeInTheDocument()
  })

  it('rejects an unsupported photo type', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const { dialog } = renderDialog()

    await recipeList()
    await user.upload(photoInput(), photo('meal.gif', 'image/gif'))

    expect(screen.getByRole('alert')).toHaveTextContent('Choose JPEG, PNG or WebP photos.')
    expect(within(dialog).queryByRole('img')).not.toBeInTheDocument()
  })

  it('rejects a photo over 10 MB', async () => {
    const user = userEvent.setup()
    const { dialog } = renderDialog()
    const big = photo('huge.png')
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 })

    await recipeList()
    await user.upload(photoInput(), big)

    expect(screen.getByRole('alert')).toHaveTextContent('Each photo must be 10 MB or smaller.')
    expect(within(dialog).queryByRole('img')).not.toBeInTheDocument()
  })
})
