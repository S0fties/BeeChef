import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import HouseholdPage from '../src/pages/HouseholdPage.jsx'
import { ApiError, api } from '../src/services/api'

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
      inviteToHousehold: vi.fn(),
      listInvitations: vi.fn(),
      acceptInvitation: vi.fn(),
      declineInvitation: vi.fn(),
    },
  }
})

const studentFlat = { id: 1, name: 'Student Flat', role: 'owner', created_at: '2026-11-01T10:00:00Z' }
const familyHome = { id: 2, name: 'Family Home', role: 'member', created_at: '2026-11-02T10:00:00Z' }

const alex = { user_id: 1, user_name: 'alex', name: 'Alex', surname: 'Owner', role: 'owner' }
const maya = { user_id: 2, user_name: 'maya', name: 'Maya', surname: 'Member', role: 'member' }
const sam = { user_id: 3, user_name: 'sam', name: 'Sam', surname: 'Member', role: 'member' }

const mayaFriend = { id: 2, user_name: 'maya', name: 'Maya', surname: 'Member' }
const denizFriend = { id: 4, user_name: 'deniz', name: 'Deniz', surname: 'Friend' }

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

const houseSwitcher = () => screen.getByRole('group', { name: 'Your houses' })
const houseButton = (name) => within(houseSwitcher()).getByRole('button', { name })
const details = () => screen.getByRole('region', { name: 'House details' })
const membersRegion = () => screen.getByRole('region', { name: 'Members' })
const inviteRegion = () => screen.getByRole('region', { name: 'Invite friends' })
const memberRow = (userName) =>
  within(membersRegion()).getByRole('listitem', { name: `@${userName}` })
const friendRow = (userName) =>
  within(inviteRegion()).getByRole('listitem', { name: `@${userName}` })

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  api.listHouseholds.mockResolvedValue([])
  api.listHouseholdMembers.mockResolvedValue([])
  api.listFriends.mockResolvedValue([])
  api.listInvitations.mockResolvedValue([])
})

describe('HouseholdPage loading', () => {
  it('shows a loader until the houses arrive', async () => {
    const pending = deferred()
    api.listHouseholds.mockReturnValue(pending.promise)
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'My Houses' })).toBeInTheDocument()
    expect(screen.getByLabelText('Loading houses')).toBeInTheDocument()

    pending.resolve([])
    await waitFor(() =>
      expect(screen.queryByLabelText('Loading houses')).not.toBeInTheDocument(),
    )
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

    expect(await screen.findByRole('heading', { level: 2, name: 'Student Flat' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('HouseholdPage without a house', () => {
  it('offers to create a house or join one by invitation', async () => {
    renderPage()

    expect(await screen.findByText('You are not part of a house yet.')).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Create a new house' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Join a house' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'House details' })).not.toBeInTheDocument()
  })

  it('opens the dashboard of a newly created house', async () => {
    const user = userEvent.setup()
    api.createHousehold.mockResolvedValue(studentFlat)
    api.listHouseholdMembers.mockResolvedValue([alex])
    renderPage()

    await user.type(await screen.findByLabelText('House name'), 'Student Flat')
    await user.click(screen.getByRole('button', { name: 'Create house' }))

    expect(
      await within(details()).findByRole('heading', { level: 2, name: 'Student Flat' }),
    ).toBeInTheDocument()
    expect(houseButton('Student Flat')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('You are not part of a house yet.')).not.toBeInTheDocument()
    await waitFor(() => expect(api.listHouseholdMembers).toHaveBeenCalledWith(1))
  })

  it('opens the dashboard of a house joined through an invitation', async () => {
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

    expect(
      await within(details()).findByRole('heading', { level: 2, name: 'Family Home' }),
    ).toBeInTheDocument()
    expect(houseButton('Family Home')).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('HouseholdPage dashboard', () => {
  it('selects the first house and lets the user switch between houses', async () => {
    const user = userEvent.setup()
    api.listHouseholds.mockResolvedValue([studentFlat, familyHome])
    api.listHouseholdMembers.mockImplementation((id) =>
      Promise.resolve(id === 1 ? [alex, maya] : [alex, sam]),
    )
    renderPage()

    const houseDetails = await screen.findByRole('region', { name: 'House details' })
    expect(within(houseDetails).getByRole('heading', { name: 'Student Flat' })).toBeInTheDocument()
    expect(houseButton('Student Flat')).toHaveAttribute('aria-pressed', 'true')
    expect(houseButton('Family Home')).toHaveAttribute('aria-pressed', 'false')
    expect(await within(membersRegion()).findByText('Maya Member')).toBeInTheDocument()

    await user.click(houseButton('Family Home'))

    expect(within(details()).getByRole('heading', { name: 'Family Home' })).toBeInTheDocument()
    expect(await within(membersRegion()).findByText('Sam Member')).toBeInTheDocument()
    expect(within(membersRegion()).queryByText('Maya Member')).not.toBeInTheDocument()
    expect(api.listHouseholdMembers).toHaveBeenLastCalledWith(2)
  })

  it('lists members with their roles, owner first', async () => {
    api.listHouseholds.mockResolvedValue([familyHome])
    api.listHouseholdMembers.mockResolvedValue([alex, maya])
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Alex Owner')
    const rows = within(membersRegion()).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName('@alex')
    expect(rows[0]).toHaveTextContent('Owner')
    expect(rows[1]).toHaveTextContent('Maya Member')
    expect(rows[1]).toHaveTextContent('Member')
  })

  it('shows an error when the members cannot be loaded', async () => {
    api.listHouseholds.mockResolvedValue([studentFlat])
    api.listHouseholdMembers.mockRejectedValue(new ApiError(500, ''))
    renderPage()

    const members = await screen.findByRole('region', { name: 'Members' })
    expect(await within(members).findByRole('alert')).toHaveTextContent(
      'Could not load the members.',
    )
  })
})

describe('HouseholdPage as a member', () => {
  beforeEach(() => {
    api.listHouseholds.mockResolvedValue([familyHome])
    api.listHouseholdMembers.mockResolvedValue([alex, maya])
  })

  it('shows the member role and hides owner-only controls', async () => {
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    expect(within(details()).getByText('Member')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rename house' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete house' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove @/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Invite friends' })).not.toBeInTheDocument()
    expect(api.listFriends).not.toHaveBeenCalled()
  })
})

describe('HouseholdPage owner settings', () => {
  beforeEach(() => {
    api.listHouseholds.mockResolvedValue([studentFlat, familyHome])
    api.listHouseholdMembers.mockResolvedValue([alex, maya])
  })

  it('renames the house and updates the switcher', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockResolvedValue({ ...studentFlat, name: 'Cozy Flat' })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Rename house' }))
    const input = within(details()).getByLabelText('New house name')
    expect(input).toHaveValue('Student Flat')
    await user.clear(input)
    await user.type(input, '  Cozy Flat ')
    await user.click(within(details()).getByRole('button', { name: 'Save' }))

    expect(api.updateHousehold).toHaveBeenCalledWith(1, { name: 'Cozy Flat' })
    expect(
      await within(details()).findByRole('heading', { level: 2, name: 'Cozy Flat' }),
    ).toBeInTheDocument()
    expect(houseButton('Cozy Flat')).toHaveAttribute('aria-pressed', 'true')
    expect(within(details()).queryByLabelText('New house name')).not.toBeInTheDocument()
  })

  it('cancels renaming without calling the API', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Rename house' }))
    await user.type(within(details()).getByLabelText('New house name'), ' changed')
    await user.click(within(details()).getByRole('button', { name: 'Cancel' }))

    expect(api.updateHousehold).not.toHaveBeenCalled()
    expect(within(details()).getByRole('heading', { name: 'Student Flat' })).toBeInTheDocument()
  })

  it('does not save a blank name', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Rename house' }))
    await user.clear(within(details()).getByLabelText('New house name'))

    expect(within(details()).getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('keeps the form open and shows the error when renaming fails', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockRejectedValue(
      new ApiError(403, 'Insufficient permissions in this household'),
    )
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Rename house' }))
    await user.type(within(details()).getByLabelText('New house name'), '!')
    await user.click(within(details()).getByRole('button', { name: 'Save' }))

    expect(await within(details()).findByRole('alert')).toHaveTextContent(
      'Insufficient permissions in this household',
    )
    expect(within(details()).getByLabelText('New house name')).toHaveValue('Student Flat!')
  })

  it('asks for confirmation before deleting and then switches to the next house', async () => {
    const user = userEvent.setup()
    api.deleteHousehold.mockResolvedValue(null)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete house' }))
    expect(api.deleteHousehold).not.toHaveBeenCalled()
    expect(within(details()).getByText(/delete student flat\?/i)).toBeInTheDocument()

    await user.click(within(details()).getByRole('button', { name: 'Yes, delete' }))

    expect(api.deleteHousehold).toHaveBeenCalledWith(1)
    expect(
      await within(details()).findByRole('heading', { level: 2, name: 'Family Home' }),
    ).toBeInTheDocument()
    expect(within(houseSwitcher()).queryByRole('button', { name: 'Student Flat' })).not.toBeInTheDocument()
  })

  it('backs out of deleting when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete house' }))
    await user.click(within(details()).getByRole('button', { name: 'Cancel' }))

    expect(api.deleteHousehold).not.toHaveBeenCalled()
    expect(within(details()).getByRole('button', { name: 'Delete house' })).toBeInTheDocument()
  })

  it('returns to the empty state after deleting the only house', async () => {
    const user = userEvent.setup()
    api.listHouseholds.mockResolvedValue([studentFlat])
    api.deleteHousehold.mockResolvedValue(null)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete house' }))
    await user.click(within(details()).getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByText('You are not part of a house yet.')).toBeInTheDocument()
  })
})

describe('HouseholdPage member management', () => {
  beforeEach(() => {
    api.listHouseholds.mockResolvedValue([studentFlat])
    api.listHouseholdMembers.mockResolvedValue([alex, maya, sam])
  })

  it('lets the owner remove members but never themselves', async () => {
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    expect(within(memberRow('maya')).getByRole('button', { name: 'Remove @maya' })).toBeInTheDocument()
    expect(within(memberRow('sam')).getByRole('button', { name: 'Remove @sam' })).toBeInTheDocument()
    expect(within(memberRow('alex')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('removes a member after confirmation', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockResolvedValue(null)
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    await user.click(within(memberRow('maya')).getByRole('button', { name: 'Remove @maya' }))
    expect(api.removeHouseholdMember).not.toHaveBeenCalled()

    await user.click(within(memberRow('maya')).getByRole('button', { name: 'Yes, remove' }))

    expect(api.removeHouseholdMember).toHaveBeenCalledWith(1, 2)
    await waitFor(() =>
      expect(within(membersRegion()).queryByText('Maya Member')).not.toBeInTheDocument(),
    )
    expect(within(membersRegion()).getByText('Sam Member')).toBeInTheDocument()
  })

  it('keeps the member when the removal is cancelled', async () => {
    const user = userEvent.setup()
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    await user.click(within(memberRow('maya')).getByRole('button', { name: 'Remove @maya' }))
    await user.click(within(memberRow('maya')).getByRole('button', { name: 'Cancel' }))

    expect(api.removeHouseholdMember).not.toHaveBeenCalled()
    expect(within(memberRow('maya')).getByRole('button', { name: 'Remove @maya' })).toBeInTheDocument()
  })

  it('keeps the member and shows the error when the removal fails', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockRejectedValue(new ApiError(404, 'Member not found'))
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    await user.click(within(memberRow('maya')).getByRole('button', { name: 'Remove @maya' }))
    await user.click(within(memberRow('maya')).getByRole('button', { name: 'Yes, remove' }))

    expect(await within(membersRegion()).findByRole('alert')).toHaveTextContent('Member not found')
    expect(within(membersRegion()).getByText('Maya Member')).toBeInTheDocument()
  })
})

describe('HouseholdPage invitations', () => {
  beforeEach(() => {
    api.listHouseholds.mockResolvedValue([studentFlat])
    api.listHouseholdMembers.mockResolvedValue([alex, maya])
  })

  it('offers only friends who are not already in the house', async () => {
    api.listFriends.mockResolvedValue([mayaFriend, denizFriend])
    renderPage()

    const invite = await screen.findByRole('region', { name: 'Invite friends' })
    expect(await within(invite).findByText('Deniz Friend')).toBeInTheDocument()
    expect(within(invite).queryByText('Maya Member')).not.toBeInTheDocument()
    expect(within(invite).getAllByRole('listitem')).toHaveLength(1)
  })

  it('invites a friend and marks them as invited', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([denizFriend])
    api.inviteToHousehold.mockResolvedValue({
      id: 30,
      household_id: 1,
      invitee_user_id: 4,
      status: 'pending',
    })
    renderPage()

    await within(await screen.findByRole('region', { name: 'Invite friends' })).findByText('Deniz Friend')
    await user.click(within(friendRow('deniz')).getByRole('button', { name: 'Invite @deniz' }))

    expect(api.inviteToHousehold).toHaveBeenCalledWith(1, 4)
    expect(await within(friendRow('deniz')).findByText('Invited')).toBeInTheDocument()
    expect(within(friendRow('deniz')).queryByRole('button', { name: 'Invite @deniz' })).not.toBeInTheDocument()
  })

  it('shows the backend reason when an invitation cannot be sent', async () => {
    const user = userEvent.setup()
    api.listFriends.mockResolvedValue([denizFriend])
    api.inviteToHousehold.mockRejectedValue(
      new ApiError(409, 'An invitation is already pending for this user'),
    )
    renderPage()

    await within(await screen.findByRole('region', { name: 'Invite friends' })).findByText('Deniz Friend')
    await user.click(within(friendRow('deniz')).getByRole('button', { name: 'Invite @deniz' }))

    expect(await within(inviteRegion()).findByRole('alert')).toHaveTextContent(
      'An invitation is already pending for this user',
    )
    expect(within(friendRow('deniz')).getByRole('button', { name: 'Invite @deniz' })).toBeEnabled()
  })

  it('points to the Social page when the owner has no friends yet', async () => {
    renderPage()

    const invite = await screen.findByRole('region', { name: 'Invite friends' })
    expect(await within(invite).findByText('You have no friends to invite yet.')).toBeInTheDocument()
    expect(within(invite).getByRole('link', { name: 'Find friends' })).toHaveAttribute(
      'href',
      '/social',
    )
  })

  it('says so when every friend is already in the house', async () => {
    api.listFriends.mockResolvedValue([mayaFriend])
    renderPage()

    const invite = await screen.findByRole('region', { name: 'Invite friends' })
    expect(
      await within(invite).findByText('All your friends are already in this house.'),
    ).toBeInTheDocument()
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

    await user.click(await screen.findByRole('link', { name: 'My Houses' }))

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
})
