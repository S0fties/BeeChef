import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DeleteMealPostDialog from '../src/components/social/DeleteMealPostDialog.jsx'
import EditMealPostDialog from '../src/components/social/EditMealPostDialog.jsx'
import MealPostCard from '../src/components/social/MealPostCard.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    fetchImage: vi.fn(),
    updateMealPost: vi.fn(),
    deleteMealPost: vi.fn(),
  },
}))

const samplePost = {
  id: 12,
  description: 'Original caption',
  created_at: new Date().toISOString(),
  author: { id: 5, user_name: 'yasir', name: 'Yasir', surname: 'G' },
  recipe: {
    meal_id: 'recipe-12',
    title: 'Menemen',
    total_prep_minutes: 15,
    servings: 2,
    tags: [],
    ingredients: [],
    required_appliances: [],
    blocks: [],
  },
  image_urls: ['/api/v1/posts/12/images/101', '/api/v1/posts/12/images/102'],
}

beforeEach(() => {
  vi.resetAllMocks()
  let next = 0
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => `blob:preview-${++next}`),
    revokeObjectURL: vi.fn(),
  })
  api.fetchImage.mockImplementation((path) => Promise.resolve(new Blob([path])))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MealPostCard owner actions', () => {
  it('shows Edit and Delete buttons only for the post author', async () => {
    const user = userEvent.setup()
    const onEdit = vi.fn()
    const onDelete = vi.fn()

    const { rerender } = render(
      <MealPostCard post={samplePost} isOwn={false} onEdit={onEdit} onDelete={onDelete} />,
    )
    expect(screen.queryByRole('button', { name: 'Edit post' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument()

    rerender(
      <MealPostCard post={samplePost} isOwn onEdit={onEdit} onDelete={onDelete} />,
    )
    await user.click(screen.getByRole('button', { name: 'Edit post' }))
    await user.click(screen.getByRole('button', { name: 'Delete post' }))

    expect(onEdit).toHaveBeenCalledWith(samplePost)
    expect(onDelete).toHaveBeenCalledWith(samplePost)
  })
})

describe('EditMealPostDialog', () => {
  it('submits updated caption, removed photo ids, and new photos', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const onUpdated = vi.fn()
    const updatedPost = { ...samplePost, description: 'New caption' }
    api.updateMealPost.mockResolvedValue(updatedPost)

    render(
      <EditMealPostDialog post={samplePost} onClose={onClose} onUpdated={onUpdated} />,
    )

    const textarea = screen.getByLabelText(/Caption/i)
    await user.clear(textarea)
    await user.type(textarea, 'New caption')

    // Remove the first existing photo (id 101).
    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }))

    // Add a new photo.
    const file = new File(['img'], 'fresh.png', { type: 'image/png' })
    const fileInput = screen.getByLabelText(/Add photos/i)
    await user.upload(fileInput, file)

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(api.updateMealPost).toHaveBeenCalledWith(12, {
        description: 'New caption',
        removeImageIds: [101],
        images: [file],
      })
    })
    expect(onUpdated).toHaveBeenCalledWith(updatedPost)
  })

  it('displays server error when update fails', async () => {
    const user = userEvent.setup()
    api.updateMealPost.mockRejectedValue(new Error('Photo rejected'))

    render(
      <EditMealPostDialog post={samplePost} onClose={vi.fn()} onUpdated={vi.fn()} />,
    )

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Photo rejected')
  })
})

describe('DeleteMealPostDialog', () => {
  it('calls onConfirm when Delete is clicked and onCancel when Cancel is clicked', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    render(
      <DeleteMealPostDialog
        post={samplePost}
        deleting={false}
        error=""
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    )

    expect(screen.getByText('Menemen')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
