import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PublishMealDialog from '../src/components/social/PublishMealDialog.jsx'
import { useAuth } from '../src/context/AuthContext'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listHouseholds: vi.fn(),
    publishMealPost: vi.fn(),
  },
}))

vi.mock('../src/context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

const mayaHouse = { id: 1, name: 'Maya House', role: 'owner' }
const familyHome = { id: 2, name: 'Family Home', role: 'member' }
const publishedPost = { id: 30, title: 'Menemen' }

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const pngFile = (name = 'menemen.png') => new File(['png'], name, { type: 'image/png' })

function renderDialog(props = {}) {
  const onClose = vi.fn()
  const onPublished = vi.fn()
  render(
    <MemoryRouter>
      <PublishMealDialog onClose={onClose} onPublished={onPublished} {...props} />
    </MemoryRouter>,
  )
  return { onClose, onPublished, dialog: screen.getByRole('dialog', { name: 'Share a meal' }) }
}

const titleInput = () => screen.getByLabelText('Meal name')
const descriptionInput = () => screen.getByLabelText(/Description/)
const photoInput = () => screen.getByLabelText('Add a photo')
const publishButton = () => screen.getByRole('button', { name: 'Publish' })

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  useAuth.mockReturnValue({ user: { id: 7 } })
  api.listHouseholds.mockResolvedValue([mayaHouse, familyHome])
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:preview'),
    revokeObjectURL: vi.fn(),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PublishMealDialog household', () => {
  it('publishes from the active household and says which one', async () => {
    renderDialog()

    expect(await screen.findByText('Maya House')).toBeInTheDocument()
    expect(publishButton()).toBeEnabled()
  })

  it('uses the household the user picked last time', async () => {
    localStorage.setItem('beechef.activeHousehold.7', '2')
    api.publishMealPost.mockResolvedValue(publishedPost)
    const user = userEvent.setup()
    renderDialog()

    expect(await screen.findByText('Family Home')).toBeInTheDocument()
    await user.type(titleInput(), 'Menemen')
    await user.click(publishButton())

    expect(api.publishMealPost).toHaveBeenCalledWith(
      expect.objectContaining({ householdId: 2 }),
    )
  })

  it('explains that sharing needs a household when the user has none', async () => {
    api.listHouseholds.mockResolvedValue([])
    renderDialog()

    expect(
      await screen.findByText('Join or create a household to share meals.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to My Houses' })).toHaveAttribute(
      'href',
      '/household',
    )
    expect(publishButton()).toBeDisabled()
  })

  it('does not allow publishing while households cannot be loaded', async () => {
    api.listHouseholds.mockRejectedValue(new Error('Network down'))
    renderDialog()

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down')
    expect(publishButton()).toBeDisabled()
  })
})

describe('PublishMealDialog submitting', () => {
  it('publishes the trimmed meal with its photo and hands the post back', async () => {
    api.publishMealPost.mockResolvedValue(publishedPost)
    const user = userEvent.setup()
    const { onPublished, onClose } = renderDialog()
    const photo = pngFile()

    await screen.findByText('Maya House')
    await user.type(titleInput(), '  Menemen  ')
    await user.type(descriptionInput(), ' Eggs, peppers, tomatoes. ')
    await user.upload(photoInput(), photo)
    await user.click(publishButton())

    expect(api.publishMealPost).toHaveBeenCalledWith({
      householdId: 1,
      title: 'Menemen',
      description: 'Eggs, peppers, tomatoes.',
      image: photo,
    })
    expect(onPublished).toHaveBeenCalledWith(publishedPost)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('asks for a title instead of sending a blank one', async () => {
    const user = userEvent.setup()
    const { onPublished } = renderDialog()

    await screen.findByText('Maya House')
    await user.type(titleInput(), '   ')
    await user.click(publishButton())

    expect(screen.getByRole('alert')).toHaveTextContent('Give your meal a title.')
    expect(api.publishMealPost).not.toHaveBeenCalled()
    expect(onPublished).not.toHaveBeenCalled()
  })

  it('locks the form while the meal is being published', async () => {
    const request = deferred()
    api.publishMealPost.mockReturnValue(request.promise)
    const user = userEvent.setup()
    renderDialog()

    await screen.findByText('Maya House')
    await user.type(titleInput(), 'Menemen')
    await user.click(publishButton())

    expect(screen.getByRole('button', { name: 'Publishing...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Close share meal dialog' })).toBeDisabled()

    request.resolve(publishedPost)
  })

  it('keeps the form and reports the failure when publishing fails', async () => {
    api.publishMealPost
      .mockRejectedValueOnce(new Error('Could not publish the meal. Please try again.'))
      .mockResolvedValueOnce(publishedPost)
    const user = userEvent.setup()
    const { onPublished, onClose } = renderDialog()

    await screen.findByText('Maya House')
    await user.type(titleInput(), 'Menemen')
    await user.click(publishButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not publish the meal. Please try again.',
    )
    expect(onPublished).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(titleInput()).toHaveValue('Menemen')

    await user.click(publishButton())

    expect(onPublished).toHaveBeenCalledWith(publishedPost)
  })

  it('falls back to a generic message when the error has none', async () => {
    api.publishMealPost.mockRejectedValue(new Error(''))
    const user = userEvent.setup()
    renderDialog()

    await screen.findByText('Maya House')
    await user.type(titleInput(), 'Menemen')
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

    await screen.findByText('Maya House')
    await user.type(titleInput(), 'Menemen')
    await close(user)

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(api.publishMealPost).not.toHaveBeenCalled()
  })
})

describe('PublishMealDialog photo', () => {
  it('previews the chosen photo and lets the user remove it', async () => {
    api.publishMealPost.mockResolvedValue(publishedPost)
    const user = userEvent.setup()
    const { dialog } = renderDialog()

    await screen.findByText('Maya House')
    await user.upload(photoInput(), pngFile())

    expect(within(dialog).getByRole('img', { name: 'Selected photo preview' })).toHaveAttribute(
      'src',
      'blob:preview',
    )

    await user.click(screen.getByRole('button', { name: 'Remove photo' }))

    expect(within(dialog).queryByRole('img')).not.toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')

    await user.type(titleInput(), 'Menemen')
    await user.click(publishButton())
    expect(api.publishMealPost).toHaveBeenCalledWith(expect.objectContaining({ image: null }))
  })

  it('only offers supported photo types in the file picker', () => {
    renderDialog()

    expect(photoInput()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp')
  })

  it('rejects an unsupported photo type', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderDialog()

    await screen.findByText('Maya House')
    await user.upload(photoInput(), new File(['gif'], 'meal.gif', { type: 'image/gif' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a JPEG, PNG or WebP photo.')
    expect(screen.queryByRole('img', { name: 'Selected photo preview' })).not.toBeInTheDocument()
  })

  it('rejects a photo over 10 MB', async () => {
    const user = userEvent.setup()
    renderDialog()
    const bigPhoto = pngFile('huge.png')
    Object.defineProperty(bigPhoto, 'size', { value: 10 * 1024 * 1024 + 1 })

    await screen.findByText('Maya House')
    await user.upload(photoInput(), bigPhoto)

    expect(screen.getByRole('alert')).toHaveTextContent('Photo must be 10 MB or smaller.')
    expect(screen.queryByRole('img', { name: 'Selected photo preview' })).not.toBeInTheDocument()
  })
})
