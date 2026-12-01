import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateHouseForm from '../src/components/house/CreateHouseForm.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    createHousehold: vi.fn(),
  },
}))

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const nameInput = () => screen.getByLabelText('House name')
const submitButton = () => screen.getByRole('button', { name: /create house/i })

beforeEach(() => {
  vi.resetAllMocks()
})

describe('CreateHouseForm', () => {
  it('renders a labelled name field inside a named form', () => {
    render(<CreateHouseForm onCreated={vi.fn()} />)

    expect(screen.getByRole('form', { name: 'Create a new house' })).toBeInTheDocument()
    expect(nameInput()).toHaveAttribute('maxLength', '100')
    expect(nameInput()).toBeRequired()
  })

  it('keeps the submit button disabled until a non-blank name is typed', async () => {
    const user = userEvent.setup()
    render(<CreateHouseForm onCreated={vi.fn()} />)

    expect(submitButton()).toBeDisabled()
    await user.type(nameInput(), '   ')
    expect(submitButton()).toBeDisabled()
    await user.type(nameInput(), 'Flat')
    expect(submitButton()).toBeEnabled()
  })

  it('creates the house with a trimmed name and reports it to the parent', async () => {
    const user = userEvent.setup()
    const onCreated = vi.fn()
    const created = { id: 4, name: 'Softies House', role: 'owner' }
    api.createHousehold.mockResolvedValue(created)
    render(<CreateHouseForm onCreated={onCreated} />)

    await user.type(nameInput(), '  Softies House  ')
    await user.click(submitButton())

    expect(api.createHousehold).toHaveBeenCalledWith({ name: 'Softies House' })
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created))
    expect(nameInput()).toHaveValue('')
  })

  it('submits when Enter is pressed in the name field', async () => {
    const user = userEvent.setup()
    api.createHousehold.mockResolvedValue({ id: 1, name: 'Flat', role: 'owner' })
    render(<CreateHouseForm onCreated={vi.fn()} />)

    await user.type(nameInput(), 'Flat{Enter}')

    expect(api.createHousehold).toHaveBeenCalledWith({ name: 'Flat' })
  })

  it('shows a pending state and ignores repeated submits while saving', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    const onCreated = vi.fn()
    api.createHousehold.mockReturnValue(pending.promise)
    render(<CreateHouseForm onCreated={onCreated} />)

    await user.type(nameInput(), 'Flat')
    await user.click(submitButton())

    expect(submitButton()).toBeDisabled()
    expect(submitButton()).toHaveTextContent('Creating...')
    expect(nameInput()).toBeDisabled()
    await user.click(submitButton())
    expect(api.createHousehold).toHaveBeenCalledTimes(1)

    pending.resolve({ id: 1, name: 'Flat', role: 'owner' })
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1))
  })

  it('shows the backend error, keeps the typed name and lets the user retry', async () => {
    const user = userEvent.setup()
    const onCreated = vi.fn()
    api.createHousehold
      .mockRejectedValueOnce(new Error('name: String should have at most 100 characters'))
      .mockResolvedValueOnce({ id: 2, name: 'Flat', role: 'owner' })
    render(<CreateHouseForm onCreated={onCreated} />)

    await user.type(nameInput(), 'Flat')
    await user.click(submitButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'name: String should have at most 100 characters',
    )
    expect(nameInput()).toHaveValue('Flat')
    expect(onCreated).not.toHaveBeenCalled()

    await user.click(submitButton())

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('falls back to a generic message when the error has none', async () => {
    const user = userEvent.setup()
    api.createHousehold.mockRejectedValue(new Error(''))
    render(<CreateHouseForm onCreated={vi.fn()} />)

    await user.type(nameInput(), 'Flat')
    await user.click(submitButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not create the house. Please try again.',
    )
  })
})
