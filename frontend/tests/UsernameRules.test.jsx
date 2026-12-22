import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '../src/context/AuthContext'
import LoginPage from '../src/pages/LoginPage.jsx'
import SettingsPage from '../src/pages/SettingsPage.jsx'

vi.mock('../src/context/AuthContext', () => ({ useAuth: vi.fn() }))

const LENGTH_ERROR = 'Username must be 3-30 characters long.'

const auth = {
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
  changeUsername: vi.fn(),
}

function renderPage(page, user) {
  useAuth.mockReturnValue({ ...auth, user, loading: false })
  render(<MemoryRouter>{page}</MemoryRouter>)
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('username rules when registering', () => {
  async function register(userName) {
    const user = userEvent.setup()
    renderPage(<LoginPage />, null)
    await user.click(screen.getByRole('button', { name: 'Register' }))
    const values = {
      Name: 'Maya',
      Surname: 'Chen',
      Username: userName,
      Email: 'maya@example.com',
      Password: 'secret',
    }
    for (const [field, value] of Object.entries(values)) {
      // Set directly: typing stops at maxLength, but the check must not rely on that.
      fireEvent.change(await screen.findByPlaceholderText(field), { target: { value } })
    }
    fireEvent.submit(screen.getByPlaceholderText('Username').closest('form'))
  }

  it.each([
    ['too short', 'ab'],
    ['too short without its spaces', ' ab '],
    ['too long', 'a'.repeat(31)],
  ])('refuses a username that is %s', async (_, userName) => {
    await register(userName)

    expect(await screen.findByText(LENGTH_ERROR)).toBeInTheDocument()
    expect(auth.register).not.toHaveBeenCalled()
  })

  it.each([3, 30])('accepts a username of %i characters', async (length) => {
    const userName = 'a'.repeat(length)
    await register(userName)

    await vi.waitFor(() =>
      expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ user_name: userName })),
    )
    expect(screen.queryByText(LENGTH_ERROR)).not.toBeInTheDocument()
  })
})

describe('username rules in the settings', () => {
  async function changeTo(userName) {
    const user = userEvent.setup()
    renderPage(<SettingsPage />, { user_name: 'maya', name: 'Maya', surname: 'Chen' })
    await user.click(screen.getByRole('button', { name: 'Change Username' }))
    fireEvent.change(screen.getByLabelText('New Username'), { target: { value: userName } })
    fireEvent.submit(screen.getByLabelText('New Username').closest('form'))
  }

  it.each([
    ['too short', 'ab'],
    ['too long', 'a'.repeat(31)],
  ])('refuses a username that is %s', async (_, userName) => {
    await changeTo(userName)

    expect(await screen.findByRole('alert')).toHaveTextContent(LENGTH_ERROR)
    expect(auth.changeUsername).not.toHaveBeenCalled()
  })

  it.each([3, 30])('accepts a username of %i characters', async (length) => {
    const userName = 'b'.repeat(length)
    await changeTo(userName)

    expect(await screen.findByRole('status')).toHaveTextContent('Username updated successfully!')
    expect(auth.changeUsername).toHaveBeenCalledWith(userName)
  })
})
