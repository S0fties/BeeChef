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

// HouseholdPage is rendered without an AuthProvider here, so the remembered
// household uses the key without a user id.
const ACTIVE_HOUSEHOLD_KEY = 'beechef.activeHousehold'

const studentFlat = { id: 1, name: 'Student Flat', role: 'owner', created_at: '2026-11-01T10:00:00Z' }
const familyHome = { id: 2, name: 'Family Home', role: 'member', created_at: '2026-11-02T10:00:00Z' }

const alex = { user_id: 1, user_name: 'alex', name: 'Alex', surname: 'Owner', role: 'owner' }
const maya = { user_id: 2, user_name: 'maya', name: 'Maya', surname: 'Member', role: 'member' }
const sam = { user_id: 3, user_name: 'sam', name: 'Sam', surname: 'Member', role: 'member' }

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
    expect(screen.getByRole('form', { name: 'Create a new house' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Join a house' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose household' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Members' })).not.toBeInTheDocument()
  })

  it('makes a newly created house the active one and remembers it', async () => {
    const user = userEvent.setup()
    api.createHousehold.mockResolvedValue(studentFlat)
    api.listHouseholdMembers.mockResolvedValue([alex])
    renderPage()

    await user.type(await screen.findByLabelText('House name'), 'Student Flat')
    await user.click(screen.getByRole('button', { name: 'Create house' }))

    await waitFor(() => expect(selector()).toHaveTextContent('Student Flat'))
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

  it('does not link to itself from the household dropdown', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Choose household' }))

    expect(screen.getByRole('listbox', { name: 'Households' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Create or join a house' })).not.toBeInTheDocument()
  })

  it('lists the members of the active house with their roles', async () => {
    renderPage()

    expect(await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')).toBeInTheDocument()
    const rows = within(membersCard()).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAccessibleName('@alex')
    expect(rows[0]).toHaveTextContent('Admin')
    expect(rows[1]).toHaveTextContent('Member')
    expect(within(membersCard()).getByText('2 members')).toBeInTheDocument()
  })

  it('reloads the members when another house is chosen', async () => {
    const user = userEvent.setup()
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    await user.click(selector())
    await user.click(screen.getByRole('option', { name: /Family Home/ }))

    expect(await within(membersCard()).findByText('Sam Member')).toBeInTheDocument()
    expect(within(membersCard()).queryByText('Maya Member')).not.toBeInTheDocument()
    expect(localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)).toBe('2')
  })

  it('tells admins where to manage members and members who can', async () => {
    const user = userEvent.setup()
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    expect(membersCard()).toHaveTextContent('Use the pencil icon to rename the house or manage members.')

    await user.click(selector())
    await user.click(screen.getByRole('option', { name: /Family Home/ }))

    await within(membersCard()).findByText('Sam Member')
    expect(membersCard()).toHaveTextContent('Only the admin can change this house.')
    expect(screen.queryByRole('button', { name: 'Edit household' })).not.toBeInTheDocument()
  })

  it('shows an error when the members cannot be loaded', async () => {
    api.listHouseholdMembers.mockRejectedValue(new ApiError(500, ''))
    renderPage()

    const members = await screen.findByRole('region', { name: 'Members' })
    expect(await within(members).findByRole('alert')).toHaveTextContent(
      'Could not load the members.',
    )
  })

  it('refreshes the member list after a member is removed in the edit dialog', async () => {
    const user = userEvent.setup()
    api.removeHouseholdMember.mockResolvedValue(null)
    renderPage()

    await within(await screen.findByRole('region', { name: 'Members' })).findByText('Maya Member')
    await user.click(screen.getByRole('button', { name: 'Edit household' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit household' })
    const mayaRow = await within(dialog).findByRole('listitem', { name: '@maya' })

    api.listHouseholdMembers.mockResolvedValue([alex])
    await user.click(within(mayaRow).getByRole('button', { name: 'Remove @maya' }))
    await user.click(within(mayaRow).getByRole('button', { name: 'Yes, remove' }))
    await user.click(within(dialog).getByRole('button', { name: 'Back' }))

    await waitFor(() =>
      expect(within(membersCard()).queryByText('Maya Member')).not.toBeInTheDocument(),
    )
    expect(within(membersCard()).getByText('1 member')).toBeInTheDocument()
  })

  it('renames the active house from the edit dialog', async () => {
    const user = userEvent.setup()
    api.updateHousehold.mockResolvedValue({ ...studentFlat, name: 'Cozy Flat' })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Edit household' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit household' })
    const input = within(dialog).getByLabelText('Household name')
    await user.clear(input)
    await user.type(input, 'Cozy Flat')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(selector()).toHaveTextContent('Cozy Flat'))
  })

  it('moves to the next house after the active one is deleted', async () => {
    const user = userEvent.setup()
    api.deleteHousehold.mockResolvedValue(null)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete household' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete household?' })).getByRole('button', {
        name: 'Delete',
      }),
    )

    await waitFor(() => expect(selector()).toHaveTextContent('Family Home'))
    expect(await within(membersCard()).findByText('Sam Member')).toBeInTheDocument()
  })

  it('still offers to create or join another house', async () => {
    renderPage()

    await screen.findByRole('button', { name: 'Choose household' })
    expect(screen.getByRole('form', { name: 'Create a new house' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Join a house' })).toBeInTheDocument()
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

  it('remembers the active house per signed-in user', async () => {
    api.listHouseholds.mockResolvedValue([studentFlat, familyHome])
    localStorage.setItem(`${ACTIVE_HOUSEHOLD_KEY}.1`, '2')
    renderApp('/household')

    expect(await screen.findByRole('button', { name: 'Choose household' })).toHaveTextContent(
      'Family Home',
    )
  })
})
