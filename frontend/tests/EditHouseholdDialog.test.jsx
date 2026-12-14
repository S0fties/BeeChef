import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RenameHouseholdForm from '../src/components/house/RenameHouseholdForm.jsx'
import { ApiError, api } from '../src/services/api'

vi.mock('framer-motion', async () => import('./helpers/mockFramerMotion.jsx'))

vi.mock('../src/services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    api: {
      updateHousehold: vi.fn(),
    },
  }
})

const kitchen = { id: 1, name: "Alex's kitchen", role: 'owner' }

function renderForm() {
  const onSaved = vi.fn()
  render(<RenameHouseholdForm household={kitchen} onSaved={onSaved} />)
  return { onSaved }
}

const openButton = () => screen.getByRole('button', { name: 'Rename house' })
const nameInput = () => screen.getByLabelText('House name')
const saveButton = () => screen.getByRole('button', { name: 'Save' })

beforeEach(() => {
  vi.resetAllMocks()
})

describe('RenameHouseholdForm', () => {
  it('is collapsed to a single pencil button at first', () => {
    renderForm()

    expect(openButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('House name')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('slides the rename row open with the current name filled in and focused', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(openButton())

    expect(screen.getByRole('button', { name: 'Close rename' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByRole('form', { name: 'Rename house' })).toBeInTheDocument()
    expect(nameInput()).toHaveValue("Alex's kitchen")
    expect(nameInput()).toHaveFocus()
    expect(nameInput()).toHaveAttribute('maxLength', '100')
  })

  it('only enables saving once the name has really changed', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(openButton())
    expect(saveButton()).toBeDisabled()
    await user.type(nameInput(), '  ')
    expect(saveButton()).toBeDisabled()
    await user.clear(nameInput())
    expect(saveButton()).toBeDisabled()
    await user.type(nameInput(), 'Cozy kitchen')
    expect(saveButton()).toBeEnabled()
  })

  it('saves the trimmed name, reports it and slides closed', async () => {
    const user = userEvent.setup()
    const updated = { ...kitchen, name: 'Cozy kitchen' }
    api.updateHousehold.mockResolvedValue(updated)
    const { onSaved } = renderForm()

    await user.click(openButton())
    await user.clear(nameInput())
    await user.type(nameInput(), '  Cozy kitchen ')
    await user.click(saveButton())

    expect(api.updateHousehold).toHaveBeenCalledWith(1, { name: 'Cozy kitchen' })
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated))
    await waitFor(() => expect(screen.queryByLabelText('House name')).not.toBeInTheDocument())
    expect(openButton()).toHaveAttribute('aria-expanded', 'false')
  })

  it('submits with Enter', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockResolvedValue({ ...kitchen, name: 'Flat' })
    renderForm()

    await user.click(openButton())
    await user.clear(nameInput())
    await user.type(nameInput(), 'Flat{Enter}')

    expect(api.updateHousehold).toHaveBeenCalledWith(1, { name: 'Flat' })
  })

  it('stays open with the error when saving fails', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockRejectedValue(new ApiError(400, 'name: too long'))
    const { onSaved } = renderForm()

    await user.click(openButton())
    await user.type(nameInput(), '!')
    await user.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('name: too long')
    expect(nameInput()).toHaveValue("Alex's kitchen!")
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('falls back to a generic message when the error has none', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockRejectedValue(new Error(''))
    renderForm()

    await user.click(openButton())
    await user.type(nameInput(), '!')
    await user.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not rename the house. Please try again.',
    )
  })

  it('throws away unsaved edits when closed with the X', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(openButton())
    await user.type(nameInput(), ' draft')
    await user.click(screen.getByRole('button', { name: 'Close rename' }))
    expect(screen.queryByLabelText('House name')).not.toBeInTheDocument()

    await user.click(openButton())
    expect(nameInput()).toHaveValue("Alex's kitchen")
    expect(api.updateHousehold).not.toHaveBeenCalled()
  })
})