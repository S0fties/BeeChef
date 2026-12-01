import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HouseholdBar from '../src/components/house/HouseholdBar.jsx'
import { ApiError, api } from '../src/services/api'

vi.mock('../src/services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    api: {
      deleteHousehold: vi.fn(),
      updateHousehold: vi.fn(),
      listHouseholdMembers: vi.fn(),
      listFriends: vi.fn(),
    },
  }
})

const alexsKitchen = { id: 1, name: "Alex's kitchen", role: 'owner' }
const familyKitchen = { id: 2, name: 'Family kitchen', role: 'owner' }
const weekendFlat = { id: 3, name: 'Weekend apartment', role: 'member' }
const households = [alexsKitchen, familyKitchen, weekendFlat]

const deferred = () => {
  let resolve
  const promise = new Promise((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function renderBar(props = {}) {
  const handlers = {
    onSelect: vi.fn(),
    onUpdated: vi.fn(),
    onDeleted: vi.fn(),
  }
  render(
    <MemoryRouter>
      <HouseholdBar
        households={households}
        activeHousehold={alexsKitchen}
        {...handlers}
        {...props}
      />
    </MemoryRouter>,
  )
  return handlers
}

const selectorButton = () => screen.getByRole('button', { name: 'Choose household' })
const householdList = () => screen.getByRole('listbox', { name: 'Households' })

beforeEach(() => {
  vi.resetAllMocks()
  api.listHouseholdMembers.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
})

describe('HouseholdBar selector', () => {
  it('shows the active household on a collapsed selector', () => {
    renderBar()

    expect(selectorButton()).toHaveTextContent("Alex's kitchen")
    expect(selectorButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('opens the list of households with roles and marks the current one', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(selectorButton())

    expect(selectorButton()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText("Current: Alex's kitchen")).toBeInTheDocument()
    const options = within(householdList()).getAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveAccessibleName(/Alex's kitchen/)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(options[0]).toHaveTextContent('Admin')
    expect(options[2]).toHaveTextContent('Weekend apartment')
    expect(options[2]).toHaveTextContent('Member')
    expect(options[2]).toHaveAttribute('aria-selected', 'false')
  })

  it('switches household and closes the list', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderBar()

    await user.click(selectorButton())
    await user.click(within(householdList()).getByRole('option', { name: /Weekend apartment/ }))

    expect(onSelect).toHaveBeenCalledWith(3)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('just closes the list when the current household is picked again', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderBar()

    await user.click(selectorButton())
    await user.click(within(householdList()).getByRole('option', { name: /Alex's kitchen/ }))

    expect(onSelect).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('closes the list with Escape or a click outside', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(selectorButton())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    await user.click(selectorButton())
    await user.click(document.body)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('links to the house management page from the list', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(selectorButton())

    expect(screen.getByRole('link', { name: 'Create or join a house' })).toHaveAttribute(
      'href',
      '/household',
    )
  })

  it('can hide the management link, for use on the management page itself', async () => {
    const user = userEvent.setup()
    renderBar({ showManageLink: false })

    await user.click(selectorButton())

    expect(screen.queryByRole('link', { name: 'Create or join a house' })).not.toBeInTheDocument()
  })

  it('locks every control while disabled', () => {
    renderBar({ disabled: true })

    expect(selectorButton()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Edit household' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete household' })).toBeDisabled()
  })
})

describe('HouseholdBar permissions', () => {
  it('gives admins the edit and delete icons', () => {
    renderBar()

    expect(screen.getByRole('button', { name: 'Edit household' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete household' })).toBeInTheDocument()
  })

  it('hides edit and delete from members', () => {
    renderBar({ activeHousehold: weekendFlat })

    expect(screen.queryByRole('button', { name: 'Edit household' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete household' })).not.toBeInTheDocument()
  })
})

describe('HouseholdBar edit', () => {
  it('opens the edit dialog and reports a saved rename', async () => {
    const user = userEvent.setup()
    const renamed = { ...alexsKitchen, name: 'Cozy kitchen' }
    api.updateHousehold.mockResolvedValue(renamed)
    const { onUpdated } = renderBar()

    await user.click(screen.getByRole('button', { name: 'Edit household' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit household' })
    const input = within(dialog).getByLabelText('Household name')
    await user.clear(input)
    await user.type(input, 'Cozy kitchen')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(renamed))
    expect(screen.queryByRole('dialog', { name: 'Edit household' })).not.toBeInTheDocument()
  })
})

describe('HouseholdBar delete', () => {
  it('asks for confirmation before deleting', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(screen.getByRole('button', { name: 'Delete household' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete household?' })
    expect(dialog).toHaveTextContent("Alex's kitchen")
    expect(dialog).toHaveTextContent(/cannot be undone/i)
    expect(api.deleteHousehold).not.toHaveBeenCalled()
  })

  it('deletes the household after confirmation', async () => {
    const user = userEvent.setup()
    api.deleteHousehold.mockResolvedValue(null)
    const { onDeleted } = renderBar()

    await user.click(screen.getByRole('button', { name: 'Delete household' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete household?' })).getByRole('button', {
        name: 'Delete',
      }),
    )

    expect(api.deleteHousehold).toHaveBeenCalledWith(1)
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('locks the dialog while the delete is running', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    api.deleteHousehold.mockReturnValue(pending.promise)
    renderBar()

    await user.click(screen.getByRole('button', { name: 'Delete household' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete household?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled()

    pending.resolve(null)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('cancels without deleting', async () => {
    const user = userEvent.setup()
    const { onDeleted } = renderBar()

    await user.click(screen.getByRole('button', { name: 'Delete household' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete household?' })).getByRole('button', {
        name: 'Cancel',
      }),
    )

    expect(api.deleteHousehold).not.toHaveBeenCalled()
    expect(onDeleted).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the dialog open and shows the error when deleting fails', async () => {
    const user = userEvent.setup()
    api.deleteHousehold.mockRejectedValue(
      new ApiError(403, 'Insufficient permissions in this household'),
    )
    const { onDeleted } = renderBar()

    await user.click(screen.getByRole('button', { name: 'Delete household' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete household?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Insufficient permissions in this household',
    )
    expect(onDeleted).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeEnabled()
  })
})
