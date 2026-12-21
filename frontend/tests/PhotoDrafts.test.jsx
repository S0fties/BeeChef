import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EditMealPostDialog from '../src/components/social/EditMealPostDialog.jsx'
import PublishMealDialog from '../src/components/social/PublishMealDialog.jsx'
import { fetchFavoriteRecipes, fetchRecipes } from '../src/api/recipes.js'
import { api } from '../src/services/api'
import { cropImage, prepareForUpload } from '../src/utils/imageProcessing'

vi.mock('../src/services/api', () => ({
  api: { publishMealPost: vi.fn(), updateMealPost: vi.fn(), fetchImage: vi.fn() },
}))

vi.mock('../src/api/recipes.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchRecipes: vi.fn(),
  fetchFavoriteRecipes: vi.fn(),
}))

vi.mock('../src/utils/imageProcessing', async (importOriginal) => ({
  ...(await importOriginal()),
  cropImage: vi.fn(),
  prepareForUpload: vi.fn(),
}))

vi.mock('react-easy-crop', async () => {
  const { useEffect } = await import('react')
  return {
    default: function FakeCropper({ onCropComplete }) {
      useEffect(() => {
        onCropComplete({}, { x: 0, y: 0, width: 100, height: 100 })
      }, [onCropComplete])
      return <div data-testid="cropper" />
    },
  }
})

vi.mock('yet-another-react-lightbox', () => ({
  default: ({ open, slides, index, close }) =>
    open ? (
      <div role="dialog" aria-label="Photo viewer">
        <p>{`Opened on ${index + 1} of ${slides.length}`}</p>
        <button type="button" onClick={close}>
          Close viewer
        </button>
      </div>
    ) : null,
}))
vi.mock('yet-another-react-lightbox/plugins/zoom', () => ({ default: () => null }))

const first = new File(['first'], 'first.png', { type: 'image/png' })
const second = new File(['second'], 'second.png', { type: 'image/png' })
const cropped = new File(['cropped'], 'first.jpg', { type: 'image/jpeg' })

async function openShareFormWithPhotos(user) {
  const onPublished = vi.fn()
  render(
    <MemoryRouter>
      <PublishMealDialog onClose={vi.fn()} onPublished={onPublished} />
    </MemoryRouter>,
  )
  await user.click(await screen.findByRole('radio', { name: 'Tomato pasta' }))
  await user.upload(screen.getByLabelText('Add photos'), [first, second])
  return onPublished
}

const sentImages = () => api.publishMealPost.mock.calls.at(-1)[0].images

beforeEach(() => {
  vi.resetAllMocks()
  let next = 0
  class TestURL extends URL {}
  TestURL.createObjectURL = vi.fn(() => `blob:preview-${++next}`)
  TestURL.revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', TestURL)
  fetchRecipes.mockResolvedValue([{ meal_id: 'r-1', title: 'Tomato pasta', status: 'approved' }])
  fetchFavoriteRecipes.mockResolvedValue([])
  api.publishMealPost.mockResolvedValue({ id: 1 })
  api.fetchImage.mockImplementation((path) => Promise.resolve(new Blob([path])))
  prepareForUpload.mockImplementation(async (file) => file)
  cropImage.mockResolvedValue(cropped)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('photos in the share form', () => {
  it('open full screen when a preview is tapped', async () => {
    const user = userEvent.setup()
    await openShareFormWithPhotos(user)

    await user.click(screen.getByRole('button', { name: 'View photo 2' }))

    expect(await screen.findByRole('dialog', { name: 'Photo viewer' })).toHaveTextContent(
      'Opened on 2 of 2',
    )
  })

  it('can be cropped, and the cropped version is uploaded', async () => {
    const user = userEvent.setup()
    await openShareFormWithPhotos(user)

    await user.click(screen.getByRole('button', { name: 'Edit photo 1' }))
    // The editor is loaded on first use, so wait for it.
    const editor = await screen.findByRole('dialog', { name: 'Edit photo' })
    await user.click(within(editor).getByRole('button', { name: 'Done' }))

    expect(cropImage).toHaveBeenCalledWith(first, expect.any(Object), 0)
    expect(screen.queryByRole('dialog', { name: 'Edit photo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(sentImages()).toEqual([cropped, second])
  })

  it('keep the original when editing is cancelled', async () => {
    const user = userEvent.setup()
    await openShareFormWithPhotos(user)

    await user.click(screen.getByRole('button', { name: 'Edit photo 1' }))
    const editor = await screen.findByRole('dialog', { name: 'Edit photo' })
    await user.click(within(editor).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Publish' }))

    expect(cropImage).not.toHaveBeenCalled()
    expect(sentImages()).toEqual([first, second])
  })

  it('close only the editor on Escape, not the share form', async () => {
    const user = userEvent.setup()
    await openShareFormWithPhotos(user)

    await user.click(screen.getByRole('button', { name: 'Edit photo 1' }))
    await screen.findByRole('dialog', { name: 'Edit photo' })
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Edit photo' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Share a meal' })).toBeInTheDocument()
  })

  it('can be put in a different order', async () => {
    const user = userEvent.setup()
    await openShareFormWithPhotos(user)

    expect(screen.queryByRole('button', { name: 'Move photo 1 earlier' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Move photo 2 later' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }))
    await user.click(screen.getByRole('button', { name: 'Publish' }))

    expect(sentImages()).toEqual([second, first])
  })

  it('are made smaller before they are uploaded', async () => {
    const user = userEvent.setup()
    const small = (file) => new File(['small'], file.name.replace('.png', '.jpg'), { type: 'image/jpeg' })
    prepareForUpload.mockImplementation(async (file) => small(file))
    await openShareFormWithPhotos(user)

    await user.click(screen.getByRole('button', { name: 'Publish' }))

    expect(prepareForUpload.mock.calls.map(([file]) => file)).toEqual([first, second])
    expect(sentImages().map((file) => file.name)).toEqual(['first.jpg', 'second.jpg'])
  })
})

describe('photos in the edit form', () => {
  const post = {
    id: 12,
    description: 'Original caption',
    created_at: new Date().toISOString(),
    author: { id: 5, user_name: 'yasir', name: 'Yasir', surname: 'G' },
    recipe: { meal_id: 'r-12', title: 'Menemen', blocks: [], ingredients: [], tags: [] },
    image_urls: ['/api/v1/posts/12/images/101', '/api/v1/posts/12/images/102'],
  }

  it('lets a newly added photo be cropped before saving', async () => {
    const user = userEvent.setup()
    api.updateMealPost.mockResolvedValue(post)
    render(<EditMealPostDialog post={post} onClose={vi.fn()} onUpdated={vi.fn()} />)

    await user.upload(screen.getByLabelText(/Add photos/i), first)
    // Photos already on the post are kept as they are; the new one comes after them.
    await user.click(screen.getByRole('button', { name: 'Edit photo 3' }))
    await user.click(await screen.findByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(api.updateMealPost).toHaveBeenCalledWith(12, {
        description: 'Original caption',
        removeImageIds: [],
        images: [cropped],
      })
    })
  })
})
