import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { get_user_photo } from '../src/api/user_pp.js'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import HouseholdPage from '../src/pages/HouseholdPage.jsx'
import { ApiError, api } from '../src/services/api'

vi.mock('../src/api/user_pp.js', async (importOriginal) => ({
  ...(await importOriginal()),
  get_user_photo: vi.fn(),
}))
vi.mock('framer-motion', async () => import('./helpers/mockFramerMotion.jsx'))

// Only the network layer is replaced; ApiError and the token helpers stay real.
vi.mock('../src/services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    api: {
      me: vi.fn(),
      listFriendRequests: vi.fn(),
      listFriends: vi.fn(),
      listHouseholds: vi.fn(),
      createHousehold: vi.fn(),
      updateHousehold: vi.fn(),
      deleteHousehold: vi.fn(),
      listHouseholdMembers: vi.fn(),
      removeHouseholdMember: vi.fn(),
      leaveHousehold: vi.fn(),
      inviteToHousehold: vi.fn(),
      listInvitations: vi.fn(),
      listSentInvitations: vi.fn(),
      cancelInvitation: vi.fn(),
      acceptInvitation: vi.fn(),
      declineInvitation: vi.fn(),
    },
  }
})

// HouseholdPage is rendered without an AuthProvider here, so the remembered
// household uses the key without a user id.
const ACTIVE_HOUSEHOLD_KEY = 'beechef.activeHousehold'

const studentFlat = { id: 1, name: 'Student Flat', role: 'owner', created_at: '2026-11-01T10:00:00Z' }
const familyHome = { id: 2, name: 'Family Home', role: 'member', created_at: '2026-11-02T10:00:00Z' }

const alex = { user_id: 1, user_name: 'alex', name: 'Alex', surname: 'Owner', role: 'owner' }
const maya = { user_id: 2, user_name: 'maya', name: 'Maya', surname: 'Member', role: 'member' }
const sam = { user_id: 3, user_name: 'sam', name: 'Sam', surname: 'Member', role: 'member' }

const omarFriend = { id: 4, user_name: 'omarali', name: 'Omar', surname: 'Ali' }
const mayaFriend = { id: 2, user_name: 'maya', name: 'Maya', surname: 'Member' }

const deferred = () => {
  let resolve
  const promise = new Promise((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/household']}>
      <HouseholdPage />
    </MemoryRouter>,
  )
}

const selector = () => screen.getByRole('button', { name: 'Choose household' })
const membersCard = () => screen.getByRole('region', { name: 'Members' })
const createTrigger = () => screen.getByRole('button', { name: 'Create a new house' })
const inviteTrigger = () => screen.getByRole('button', { name: 'Invite a friend' })
const leaveTrigger = () => screen.getByRole('button', { name: 'Leave this house' })
const deleteTrigger = () => screen.getByRole('button', { name: 'Delete this house' })

async function membersLoaded() {
  await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
}

async function chooseHouse(user, name) {
  await user.click(selector())
  await user.click(screen.getByRole('option', { name }))
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  api.listHouseholds.mockResolvedValue([])
  api.listHouseholdMembers.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
  api.listInvitations.mockResolvedValue([])
  api.listSentInvitations.mockResolvedValue([])
})

describe('HouseholdPage loading', () => {
  it('shows a loader until the houses arrive', async () => {
    const pending = deferred()
    api.listHouseholds.mockReturnValue(pending.promise)
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'My Houses' })).toBeInTheDocument()
    expect(screen.getByLabelText('Loading houses')).toBeInTheDocument()
    expect(createTrigger()).toBeDisabled()

    pending.resolve([])
    await waitFor(() =>
      expect(screen.queryByLabelText('Loading houses')).not.toBeInTheDocument(),
    )
    expect(createTrigger()).toBeEnabled()
  })

  it('shows the cards below the members only when the member list has its height', async () => {
    const pending = deferred()
    api.listHouseholds.mockResolvedValue([studentFlat])
    api.listHouseholdMembers.mockReturnValue(pending.promise)
    renderPage()

    expect(await screen.findByLabelText('Loading members')).toBeInTheDocument()
    // Loaded in the meantime, so waiting does not make the page slower.
    await waitFor(() => expect(api.listInvitations).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Join a house' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this house' })).not.toBeInTheDocument()

    pending.resolve([alex, maya])
    expect(await screen.findByRole('region', { name: 'Join a house' })).toBeInTheDocument()
    expect(deleteTrigger()).toBeInTheDocument()
  })

  it('shows the cards below the members when the members cannot be loaded', async () => {
    api.listHouseholds.mockResolvedValue([studentFlat])
    api.listHouseholdMembers.mockRejectedValue(new ApiError(500, 'No members today.'))
    renderPage()

    expect(await screen.findByText('No members today.')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Join a house' })).toBeInTheDocument()
  })

  it('links back to the profile page', () => {
    renderPage()

    expect(screen.getByRole('link', { name: 'Back to profile' })).toHaveAttribute(
      'href',
      '/profile',
    )
  })

  it('shows the error and retries loading the houses', async () => {
    const user = userEvent.setup()
    api.listHouseholds
      .mockRejectedValueOnce(new ApiError(500, ''))
      .mockResolvedValueOnce([studentFlat])
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your houses.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: 'Choose household' })).toHaveTextContent(
      'Student Flat',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('HouseholdPage without a house', () => {
  it('offers to create a house or join one by invitation', async () => {
    renderPage()

    expect(await screen.findByText('You are not part of a house yet.')).toBeInTheDocument()
    expect(createTrigger()).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Join a house' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose household' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Members' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this house' })).not.toBeInTheDocument()
  })

  it('keeps the create form hidden until the Create house button is pressed', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('You are not part of a house yet.')
    expect(screen.queryByRole('form', { name: 'Create a new house' })).not.toBeInTheDocument()

    await user.click(createTrigger())

    const panel = screen.getByRole('dialog', { name: 'Create a new house' })
    expect(within(panel).getByRole('form', { name: 'Create a new house' })).toBeInTheDocument()
    expect(within(panel).getByLabelText('House name')).toHaveFocus()
  })

  it('creates a house from the panel, makes it active, remembers it and closes the panel', async () => {
    const user = userEvent.setup()
    api.createHousehold.mockResolvedValue(studentFlat)
    api.listHouseholdMembers.mockResolvedValue([alex])
    renderPage()

    await screen.findByText('You are not part of a house yet.')
    await user.click(createTrigger())
    const panel = screen.getByRole('dialog', { name: 'Create a new house' })
    await user.type(within(panel).getByLabelText('House name'), 'Student Flat')
    await user.click(within(panel).getByRole('button', { name: 'Create house' }))

    await waitFor(() => expect(selector()).toHaveTextContent('Student Flat'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('You are not part of a house yet.')).not.toBeInTheDocument()
    expect(localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)).toBe('1')
    expect(await within(membersCard()).findByText('Alex Owner')).toBeInTheDocument()
  })

  it('makes a house joined through an invitation the active one', async () => {
    const user = userEvent.setup()
    api.listInvitations.mockResolvedValue([
      {
        id: 9,
        household_id: 2,
        household_name: 'Family Home',
        invited_by_user_name: 'alex',
        status: 'pending',
        created_at: '2026-11-20T10:00:00Z',
      },
    ])
    api.acceptInvitation.mockResolvedValue(familyHome)
    renderPage()

    const invitations = await screen.findByRole('region', { name: 'Join a house' })
    await user.click(await within(invitations).findByRole('button', { name: 'Accept' }))

    await waitFor(() => expect(selector()).toHaveTextContent('Family Home'))
    expect(localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)).toBe('2')
  })
})

describe('HouseholdPage with houses', () => {
  beforeEach(() => {
    api.listHouseholds.mockResolvedValue([studentFlat, familyHome])
    api.listHouseholdMembers.mockImplementation((id) =>
      Promise.resolve(id === 1 ? [alex, maya] : [alex, sam]),
    )
  })

  it('opens the same house the user worked in last', async () => {
    localStorage.setItem(ACTIVE_HOUSEHOLD_KEY, '2')
    renderPage()

    expect(await screen.findByRole('button', { name: 'Choose household' })).toHaveTextContent(
      'Family Home',
    )
    expect(await within(membersCard()).findByText('Sam Member')).toBeInTheDocument()
    expect(api.listHouseholdMembers).not.toHaveBeenCalledWith(1)
  })

  it('does not link to itself from the household panel', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Choose household' }))

    expect(screen.getByRole('listbox', { name: 'Households' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Create new house' })).not.toBeInTheDocument()
  })

  it('lists the members of the active house with their roles and no count', async () => {
    renderPage()

    await membersLoaded()
    const rows = within(membersCard()).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName('@alex')
    expect(rows[0]).toHaveTextContent('Admin')
    expect(rows[1]).toHaveTextContent('Member')
    expect(within(membersCard()).queryByText(/\d+ members?/)).not.toBeInTheDocument()
  })

  it('reloads the members when another house is chosen', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    await chooseHouse(user, /Family Home/)

    expect(await within(membersCard()).findByText('Sam Member')).toBeInTheDocument()
    expect(within(membersCard()).queryByText('Maya Member')).not.toBeInTheDocument()
    expect(localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)).toBe('2')
  })

  it('gives admins every control and members none of them', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    expect(inviteTrigger()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rename house' })).toBeInTheDocument()
    expect(deleteTrigger()).toBeInTheDocument()

    await chooseHouse(user, /Family Home/)

    await within(membersCard()).findByText('Sam Member')
    expect(membersCard()).toHaveTextContent('Only the admin can change this house.')
    expect(screen.queryByRole('button', { name: 'Invite a friend' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rename house' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this house' })).not.toBeInTheDocument()
  })

  it('shows an error when the members cannot be loaded', async () => {
    api.listHouseholdMembers.mockRejectedValue(new ApiError(500, ''))
    renderPage()

    const members = await screen.findByRole('region', { name: 'Members' })
    expect(await within(members).findByRole('alert')).toHaveTextContent(
      'Could not load the members.',
    )
  })

  it('stores nothing when the create form is left without submitting', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    await user.click(createTrigger())
    const panel = screen.getByRole('dialog', { name: 'Create a new house' })
    await user.type(within(panel).getByLabelText('House name'), 'Beach House')
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.createHousehold).not.toHaveBeenCalled()
  })

  it('can still create another house from the Create house button', async () => {
    const user = userEvent.setup()
    const newHouse = { id: 7, name: 'Beach House', role: 'owner', created_at: '2026-12-01T10:00:00Z' }
    api.createHousehold.mockResolvedValue(newHouse)
    renderPage()

    await membersLoaded()
    await user.click(createTrigger())
    const panel = screen.getByRole('dialog', { name: 'Create a new house' })
    await user.type(within(panel).getByLabelText('House name'), 'Beach House')
    await user.click(within(panel).getByRole('button', { name: 'Create house' }))

    await waitFor(() => expect(selector()).toHaveTextContent('Beach House'))
    expect(localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)).toBe('7')
  })

  it('renames the active house from the sliding rename row', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockResolvedValue({ ...studentFlat, name: 'Cozy Flat' })
    renderPage()

    await membersLoaded()
    expect(screen.queryByLabelText('House name')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rename house' }))
    const input = screen.getByLabelText('House name')
    await user.clear(input)
    await user.type(input, 'Cozy Flat')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(api.updateHousehold).toHaveBeenCalledWith(1, { name: 'Cozy Flat' })
    await waitFor(() => expect(selector()).toHaveTextContent('Cozy Flat'))
    expect(screen.queryByLabelText('House name')).not.toBeInTheDocument()
  })

  it('invites a friend from the Invite panel', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([omarFriend, mayaFriend])
    api.inviteToHousehold.mockResolvedValue({ id: 9, household_id: 1, status: 'pending' })
    renderPage()

    await membersLoaded()
    await user.click(inviteTrigger())
    const panel = screen.getByRole('dialog', { name: 'Invite a friend' })
    await within(panel).findByText('Omar Ali')
    const friends = within(panel).getByRole('list', { name: 'People you can invite' })
    expect(within(friends).getByRole('listitem', { name: '@maya' })).toHaveTextContent(
      'Already a member',
    )
    await user.click(within(friends).getByRole('button', { name: 'Invite @omarali' }))

    expect(api.inviteToHousehold).toHaveBeenCalledWith(1, 4)
    expect(await within(friends).findByText('Invited')).toBeInTheDocument()
  })

  describe('sent invitations', () => {
    const omarInvitation = {
      id: 9,
      invitee_user_id: 4,
      user_name: 'omarali',
      name: 'Omar',
      surname: 'Ali',
      created_at: '2026-12-20T10:00:00Z',
    }

    async function openInvitePanel() {
      const user = userEvent.setup()
      api.listFriends.mockResolvedValue([omarFriend, mayaFriend])
      renderPage()
      await membersLoaded()
      await user.click(inviteTrigger())
      const list = await screen.findByRole('list', { name: 'People you can invite' })
      return { user, omar: within(list).getByRole('listitem', { name: '@omarali' }) }
    }

    it('are still marked when the panel is opened again', async () => {
      api.listSentInvitations.mockResolvedValue([omarInvitation])
      const { omar } = await openInvitePanel()

      expect(api.listSentInvitations).toHaveBeenCalledWith(1)
      expect(omar).toHaveTextContent('Invited')
      expect(within(omar).queryByRole('button', { name: 'Invite @omarali' })).not.toBeInTheDocument()
    })

    it('can be cancelled, and the friend invited again', async () => {
      api.listSentInvitations.mockResolvedValue([omarInvitation])
      api.cancelInvitation.mockResolvedValue(null)
      api.inviteToHousehold.mockResolvedValue({ id: 10, invitee_user_id: 4, status: 'pending' })
      const { user, omar } = await openInvitePanel()

      await user.click(within(omar).getByRole('button', { name: 'Cancel invitation for @omarali' }))
      expect(api.cancelInvitation).toHaveBeenCalledWith(1, 9)

      await user.click(await within(omar).findByRole('button', { name: 'Invite @omarali' }))
      await user.click(
        await within(omar).findByRole('button', { name: 'Cancel invitation for @omarali' }),
      )
      // The new invitation has its own id.
      expect(api.cancelInvitation).toHaveBeenLastCalledWith(1, 10)
    })

    it('to someone who is no longer a friend can be cancelled too', async () => {
      api.listSentInvitations.mockResolvedValue([
        { ...omarInvitation, id: 11, invitee_user_id: 8, user_name: 'lina', name: 'Lina' },
      ])
      api.cancelInvitation.mockResolvedValue(null)
      const { user } = await openInvitePanel()

      const lina = screen.getByRole('listitem', { name: '@lina' })
      await user.click(within(lina).getByRole('button', { name: 'Cancel invitation for @lina' }))

      // Only friends can be invited, so there is nothing left to offer.
      await waitFor(() => expect(lina).not.toBeInTheDocument())
    })

    it('are loaded again when cancelling fails, as they may have been answered', async () => {
      api.listSentInvitations.mockResolvedValueOnce([omarInvitation]).mockResolvedValueOnce([])
      api.cancelInvitation.mockRejectedValue(
        new ApiError(409, 'Invitation is no longer pending'),
      )
      const { user, omar } = await openInvitePanel()

      await user.click(within(omar).getByRole('button', { name: 'Cancel invitation for @omarali' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Invitation is no longer pending')
      expect(await within(omar).findByRole('button', { name: 'Invite @omarali' })).toBeInTheDocument()
    })
  })

  it('asks before removing a member and says what they lose', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockResolvedValue(null)
    renderPage()

    await membersLoaded()
    expect(screen.queryByRole('button', { name: 'Remove @maya' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.queryByRole('button', { name: 'Remove @alex' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove @maya' }))

    expect(api.removeHouseholdMember).not.toHaveBeenCalled()
    const row = within(membersCard()).getByRole('listitem', { name: '@maya' })
    expect(row).toHaveTextContent('Remove Maya from Student Flat?')
    expect(row).toHaveTextContent('They will no longer see its inventory and shopping list.')
    await user.click(within(row).getByRole('button', { name: 'Yes, remove' }))

    expect(api.removeHouseholdMember).toHaveBeenCalledWith(1, 2)
    await waitFor(() =>
      expect(within(membersCard()).queryByText('Maya Member')).not.toBeInTheDocument(),
    )
  })

  it('keeps the member when the admin changes their mind', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    await user.click(screen.getByRole('button', { name: 'Remove @maya' }))
    await user.click(screen.getByRole('button', { name: 'Keep' }))

    expect(screen.queryByText(/Remove Maya from/)).not.toBeInTheDocument()
    expect(within(membersCard()).getByText('Maya Member')).toBeInTheDocument()

    // Leaving remove mode drops an open question too.
    await user.click(screen.getByRole('button', { name: 'Remove @maya' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('button', { name: 'Yes, remove' })).not.toBeInTheDocument()
    expect(api.removeHouseholdMember).not.toHaveBeenCalled()
  })

  it('keeps the member and says why when removing fails', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockRejectedValue(new ApiError(500, 'Something broke'))
    renderPage()

    await membersLoaded()
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    await user.click(screen.getByRole('button', { name: 'Remove @maya' }))
    await user.click(screen.getByRole('button', { name: 'Yes, remove' }))

    expect(await within(membersCard()).findByRole('alert')).toHaveTextContent('Something broke')
    expect(within(membersCard()).getByText('Maya Member')).toBeInTheDocument()
  })

  it('shows profile photos in the member list, and initials without one', async () => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:maya', revokeObjectURL: () => {} })
    get_user_photo.mockResolvedValue(new Blob(['png']))
    api.listHouseholdMembers.mockResolvedValue([
      { ...alex, has_photo: false },
      { ...maya, has_photo: true },
    ])
    renderPage()

    const row = await screen.findByRole('listitem', { name: '@maya' })
    await waitFor(() => expect(row.querySelector('img')).toHaveAttribute('src', 'blob:maya'))
    expect(screen.getByRole('listitem', { name: '@alex' })).toHaveTextContent(/^AO/)
    expect(get_user_photo.mock.calls).toEqual([[2]])
    vi.unstubAllGlobals()
  })

  it('puts the delete button at the very bottom and asks before deleting', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    const everything = screen.getByRole('heading', { level: 1 }).closest('section')
    const buttons = within(everything).getAllByRole('button')
    expect(buttons[buttons.length - 1]).toBe(deleteTrigger())

    await user.click(deleteTrigger())

    const panel = screen.getByRole('dialog', { name: 'Delete this house' })
    expect(within(panel).getByRole('heading', { name: 'Delete Student Flat?' })).toBeInTheDocument()
    expect(api.deleteHousehold).not.toHaveBeenCalled()
  })

  it('keeps the house when the delete panel is cancelled', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    await user.click(deleteTrigger())
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete this house' })).getByRole('button', {
        name: 'Cancel',
      }),
    )

    expect(api.deleteHousehold).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(selector()).toHaveTextContent('Student Flat')
  })

  it('moves to the next house after the active one is deleted', async () => {
    const user = userEvent.setup()
    api.deleteHousehold.mockResolvedValue(null)
    renderPage()

    await membersLoaded()
    await user.click(deleteTrigger())
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete this house' })).getByRole('button', {
        name: 'Yes, delete forever',
      }),
    )

    expect(api.deleteHousehold).toHaveBeenCalledWith(1)
    await waitFor(() => expect(selector()).toHaveTextContent('Family Home'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await within(membersCard()).findByText('Sam Member')).toBeInTheDocument()
  })

  it('offers leaving to members and deleting to the admin', async () => {
    const user = userEvent.setup()
    renderPage()

    await membersLoaded()
    expect(deleteTrigger()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leave this house' })).not.toBeInTheDocument()

    await chooseHouse(user, /Family Home/)
    expect(leaveTrigger()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this house' })).not.toBeInTheDocument()
  })

  it('asks before leaving, then opens the next house', async () => {
    const user = userEvent.setup()
    api.leaveHousehold.mockResolvedValue(null)
    renderPage()
    await membersLoaded()
    await chooseHouse(user, /Family Home/)

    await user.click(leaveTrigger())
    const panel = screen.getByRole('dialog', { name: 'Leave this house' })
    expect(within(panel).getByRole('heading', { name: 'Leave Family Home?' })).toBeInTheDocument()
    expect(api.leaveHousehold).not.toHaveBeenCalled()
    await user.click(within(panel).getByRole('button', { name: 'Yes, leave' }))

    expect(api.leaveHousehold).toHaveBeenCalledWith(2)
    await waitFor(() => expect(selector()).toHaveTextContent('Student Flat'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(selector())
    expect(screen.queryByRole('option', { name: /Family Home/ })).not.toBeInTheDocument()
  })

  it('stays in the house when leaving is cancelled or fails', async () => {
    const user = userEvent.setup()
    api.leaveHousehold.mockRejectedValue(new ApiError(500, 'Something broke'))
    renderPage()
    await membersLoaded()
    await chooseHouse(user, /Family Home/)

    await user.click(leaveTrigger())
    await user.click(screen.getByRole('button', { name: 'Stay' }))
    expect(api.leaveHousehold).not.toHaveBeenCalled()

    await user.click(leaveTrigger())
    await user.click(screen.getByRole('button', { name: 'Yes, leave' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Something broke')
    expect(selector()).toHaveTextContent('Family Home')
  })

  it('still offers pending invitations to join another house', async () => {
    renderPage()

    await screen.findByRole('button', { name: 'Choose household' })
    expect(await screen.findByRole('region', { name: 'Join a house' })).toBeInTheDocument()
  })
})

describe('House routing', () => {
  const testUser = {
    id: 1,
    email: 'chef@example.com',
    name: 'Bee',
    surname: 'Chef',
    user_name: 'beechef',
  }

  function renderApp(initialPath) {
    localStorage.setItem('access_token', 'test-token')
    api.me.mockResolvedValue(testUser)
    api.listFriendRequests.mockResolvedValue([])
    return render(
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )
  }

  it('opens the house page from the profile page', async () => {
    const user = userEvent.setup()
    renderApp('/profile')

    await user.click(await screen.findByRole('link', { name: 'Your Houses' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'My Houses' }),
    ).toBeInTheDocument()
  })

  it('serves /household inside the app layout without adding a navbar tab', async () => {
    renderApp('/household')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'My Houses' }),
    ).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getAllByRole('link')).toHaveLength(5)
  })

  it('remembers the active house per signed-in user', async () => {
    api.listHouseholds.mockResolvedValue([studentFlat, familyHome])
    localStorage.setItem(`${ACTIVE_HOUSEHOLD_KEY}.1`, '2')
    renderApp('/household')

    expect(await screen.findByRole('button', { name: 'Choose household' })).toHaveTextContent(
      'Family Home',
    )
  })
})