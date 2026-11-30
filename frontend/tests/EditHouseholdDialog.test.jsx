import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EditHouseholdDialog from '../src/components/house/EditHouseholdDialog.jsx'
import { ApiError, api } from '../src/services/api'

vi.mock('../src/services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    api: {
      updateHousehold: vi.fn(),
      listHouseholdMembers: vi.fn(),
      removeHouseholdMember: vi.fn(),
      listFriends: vi.fn(),
      inviteToHousehold: vi.fn(),
    },
  }
})

const kitchen = { id: 1, name: "Alex's kitchen", role: 'owner' }

const alex = { user_id: 1, user_name: 'alexmorgan', name: 'Alex', surname: 'Morgan', role: 'owner' }
const maya = { user_id: 2, user_name: 'mayachen', name: 'Maya', surname: 'Chen', role: 'member' }

const omarFriend = { id: 4, user_name: 'omarali', name: 'Omar', surname: 'Ali' }
const linaFriend = { id: 5, user_name: 'linapark', name: 'Lina', surname: 'Park' }
const mayaFriend = { id: 2, user_name: 'mayachen', name: 'Maya', surname: 'Chen' }

function renderDialog() {
  const onSaved = vi.fn()
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <EditHouseholdDialog household={kitchen} onSaved={onSaved} onClose={onClose} />
    </MemoryRouter>,
  )
  return { onSaved, onClose }
}

const dialog = () => screen.getByRole('dialog')
const membersList = () => within(dialog()).getByRole('list', { name: 'Members' })
const memberRow = (userName) =>
  within(membersList()).getByRole('listitem', { name: `@${userName}` })
const friendsList = () => within(dialog()).getByRole('list', { name: 'Accepted friends' })
const friendRow = (userName) =>
  within(friendsList()).getByRole('listitem', { name: `@${userName}` })

async function openAddMember(user) {
  await within(dialog()).findByText('Maya Chen')
  await user.click(within(dialog()).getByRole('button', { name: 'Add member' }))
  return screen.getByRole('dialog', { name: 'Add member' })
}

beforeEach(() => {
  vi.resetAllMocks()
  api.listHouseholdMembers.mockResolvedValue([alex, maya])
  api.listFriends.mockResolvedValue([omarFriend, linaFriend, mayaFriend])
})

describe('EditHouseholdDialog details', () => {
  it('opens with the current name filled in', () => {
    renderDialog()

    expect(screen.getByRole('dialog', { name: 'Edit household' })).toBeInTheDocument()
    expect(within(dialog()).getByLabelText('Household name')).toHaveValue("Alex's kitchen")
  })

  it('only enables saving once the name has really changed', async () => {
    const user = userEvent.setup()
    renderDialog()
    const input = within(dialog()).getByLabelText('Household name')
    const save = within(dialog()).getByRole('button', { name: 'Save changes' })

    expect(save).toBeDisabled()
    await user.type(input, '  ')
    expect(save).toBeDisabled()
    await user.clear(input)
    expect(save).toBeDisabled()
    await user.type(input, 'Cozy kitchen')
    expect(save).toBeEnabled()
  })

  it('saves the trimmed name and closes', async () => {
    const user = userEvent.setup()
    const updated = { ...kitchen, name: 'Cozy kitchen' }
    api.updateHousehold.mockResolvedValue(updated)
    const { onSaved, onClose } = renderDialog()

    const input = within(dialog()).getByLabelText('Household name')
    await user.clear(input)
    await user.type(input, '  Cozy kitchen ')
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }))

    expect(api.updateHousehold).toHaveBeenCalledWith(1, { name: 'Cozy kitchen' })
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated))
    expect(onClose).toHaveBeenCalled()
  })

  it('stays open with the error when saving fails', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockRejectedValue(new ApiError(400, 'name: too long'))
    const { onSaved, onClose } = renderDialog()

    await user.type(within(dialog()).getByLabelText('Household name'), '!')
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }))

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('name: too long')
    expect(onSaved).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes without saving on Cancel, Back or Escape', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDialog()

    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Back' }))
    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(3)
    expect(api.updateHousehold).not.toHaveBeenCalled()
  })
})

describe('EditHouseholdDialog members', () => {
  it('lists members with initials, roles and a member count', async () => {
    renderDialog()

    expect(await within(dialog()).findByText('Maya Chen')).toBeInTheDocument()
    expect(within(dialog()).getByText('2 members')).toBeInTheDocument()
    expect(memberRow('alexmorgan')).toHaveTextContent('AM')
    expect(memberRow('alexmorgan')).toHaveTextContent('Admin')
    expect(memberRow('mayachen')).toHaveTextContent('@mayachen')
    expect(memberRow('mayachen')).toHaveTextContent('Member')
    expect(api.listHouseholdMembers).toHaveBeenCalledWith(1)
  })

  it('uses the singular for a single member', async () => {
    api.listHouseholdMembers.mockResolvedValue([alex])
    renderDialog()

    expect(await within(dialog()).findByText('1 member')).toBeInTheDocument()
  })

  it('shows an error when members cannot be loaded', async () => {
    api.listHouseholdMembers.mockRejectedValue(new ApiError(500, ''))
    renderDialog()

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'Could not load the members.',
    )
  })

  it('lets the admin remove members, never themselves', async () => {
    renderDialog()

    await within(dialog()).findByText('Maya Chen')
    expect(within(memberRow('mayachen')).getByRole('button', { name: 'Remove @mayachen' })).toBeInTheDocument()
    expect(within(memberRow('alexmorgan')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('removes a member after confirmation and updates the count', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockResolvedValue(null)
    renderDialog()

    await within(dialog()).findByText('Maya Chen')
    await user.click(within(memberRow('mayachen')).getByRole('button', { name: 'Remove @mayachen' }))
    expect(api.removeHouseholdMember).not.toHaveBeenCalled()
    await user.click(within(memberRow('mayachen')).getByRole('button', { name: 'Yes, remove' }))

    expect(api.removeHouseholdMember).toHaveBeenCalledWith(1, 2)
    await waitFor(() => expect(within(dialog()).queryByText('Maya Chen')).not.toBeInTheDocument())
    expect(within(dialog()).getByText('1 member')).toBeInTheDocument()
  })

  it('keeps the member when the removal is cancelled', async () => {
    const user = userEvent.setup()
    renderDialog()

    await within(dialog()).findByText('Maya Chen')
    await user.click(within(memberRow('mayachen')).getByRole('button', { name: 'Remove @mayachen' }))
    await user.click(within(memberRow('mayachen')).getByRole('button', { name: 'Keep' }))

    expect(api.removeHouseholdMember).not.toHaveBeenCalled()
    expect(within(memberRow('mayachen')).getByRole('button', { name: 'Remove @mayachen' })).toBeInTheDocument()
  })

  it('keeps the member and shows the error when the removal fails', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockRejectedValue(new ApiError(404, 'Member not found'))
    renderDialog()

    await within(dialog()).findByText('Maya Chen')
    await user.click(within(memberRow('mayachen')).getByRole('button', { name: 'Remove @mayachen' }))
    await user.click(within(memberRow('mayachen')).getByRole('button', { name: 'Yes, remove' }))

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Member not found')
    expect(within(dialog()).getByText('Maya Chen')).toBeInTheDocument()
  })
})

describe('EditHouseholdDialog add member', () => {
  it('opens the accepted friends of the admin for this household', async () => {
    const user = userEvent.setup()
    renderDialog()

    const addMember = await openAddMember(user)

    expect(addMember).toHaveTextContent("Accepted friends / Alex's kitchen")
    expect(await within(addMember).findByText('Omar Ali')).toBeInTheDocument()
    expect(within(friendsList()).getAllByRole('listitem')).toHaveLength(3)
  })

  it('marks friends who already live here instead of offering an invite', async () => {
    const user = userEvent.setup()
    renderDialog()

    const addMember = await openAddMember(user)
    await within(addMember).findByText('Omar Ali')

    expect(friendRow('mayachen')).toHaveTextContent('Already a member')
    expect(within(friendRow('mayachen')).queryByRole('button')).not.toBeInTheDocument()
    expect(within(friendRow('omarali')).getByRole('button', { name: 'Invite @omarali' })).toBeEnabled()
  })

  it('invites a friend and marks them as invited', async () => {
    const user = userEvent.setup()
    api.inviteToHousehold.mockResolvedValue({ id: 9, household_id: 1, invitee_user_id: 4, status: 'pending' })
    renderDialog()

    const addMember = await openAddMember(user)
    await within(addMember).findByText('Omar Ali')
    await user.click(within(friendRow('omarali')).getByRole('button', { name: 'Invite @omarali' }))

    expect(api.inviteToHousehold).toHaveBeenCalledWith(1, 4)
    expect(await within(friendRow('omarali')).findByText('Invited')).toBeInTheDocument()
    expect(within(friendRow('omarali')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows why an invitation could not be sent', async () => {
    const user = userEvent.setup()
    api.inviteToHousehold.mockRejectedValue(
      new ApiError(409, 'A pending invitation already exists for this user'),
    )
    renderDialog()

    const addMember = await openAddMember(user)
    await within(addMember).findByText('Omar Ali')
    await user.click(within(friendRow('omarali')).getByRole('button', { name: 'Invite @omarali' }))

    expect(await within(addMember).findByRole('alert')).toHaveTextContent(
      'A pending invitation already exists for this user',
    )
    expect(within(friendRow('omarali')).getByRole('button', { name: 'Invite @omarali' })).toBeEnabled()
  })

  it('points to the Social page when there are no friends yet', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([])
    renderDialog()

    const addMember = await openAddMember(user)

    expect(await within(addMember).findByText('You have no friends to invite yet.')).toBeInTheDocument()
    expect(within(addMember).getByRole('link', { name: 'Find friends' })).toHaveAttribute('href', '/social')
  })

  it('goes back to the edit view without closing', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDialog()

    const addMember = await openAddMember(user)
    await user.click(within(addMember).getByRole('button', { name: 'Back' }))

    expect(screen.getByRole('dialog', { name: 'Edit household' })).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows newly accepted members in the edit view when the admin returns', async () => {
    const user = userEvent.setup()
    renderDialog()

    const addMember = await openAddMember(user)
    await within(addMember).findByText('Omar Ali')
    await user.click(within(addMember).getByRole('button', { name: 'Back' }))

    expect(within(dialog()).getByText('Maya Chen')).toBeInTheDocument()
    expect(api.listHouseholdMembers).toHaveBeenCalledTimes(1)
  })
})
