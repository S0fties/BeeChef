import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.jsx'
import InstallPromptBanner from '../src/components/pwa/InstallPromptBanner.jsx'
import OfflineBanner from '../src/components/pwa/OfflineBanner.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { ApiError, api } from '../src/services/api'
import { registerServiceWorker } from '../src/utils/registerSW'

vi.mock('../src/services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    api: {
      register: vi.fn(),
      login: vi.fn(),
      me: vi.fn(),
      changePassword: vi.fn(),
      listFriendRequests: vi.fn(),
      searchUsers: vi.fn(),
      sendFriendRequest: vi.fn(),
      acceptFriendRequest: vi.fn(),
      declineFriendRequest: vi.fn(),
      listFriends: vi.fn(),
      listHouseholds: vi.fn(),
    },
  }
})

const testDir = path.dirname(fileURLToPath(import.meta.url))
const frontendDir = path.resolve(testDir, '..')
const publicDir = path.join(frontendDir, 'public')

const originalOnLineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine')
const originalServiceWorkerDescriptor = Object.getOwnPropertyDescriptor(
  Navigator.prototype,
  'serviceWorker',
)
const originalMatchMedia = window.matchMedia
const originalFetch = globalThis.fetch

function setNavigatorOnLine(value) {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    get: () => value,
  })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.resetAllMocks()
  // resetAllMocks makes every mock return undefined. The Recipe Generator page (the
  // default route) loads the user's households as soon as it opens, so these must
  // always return a promise.
  api.listHouseholds.mockResolvedValue([])
  api.listFriendRequests.mockResolvedValue([])
  setNavigatorOnLine(true)
})

afterEach(() => {
  if (originalOnLineDescriptor) {
    Object.defineProperty(Navigator.prototype, 'onLine', originalOnLineDescriptor)
  } else {
    delete navigator.onLine
  }
  if (originalServiceWorkerDescriptor) {
    Object.defineProperty(Navigator.prototype, 'serviceWorker', originalServiceWorkerDescriptor)
  } else {
    delete navigator.serviceWorker
  }
  window.matchMedia = originalMatchMedia
  globalThis.fetch = originalFetch
})

describe('PWA manifest, HTML meta, and icons (FR-04)', () => {
  it('provides a valid standalone manifest and referenced PNG/SVG icons', () => {
    const manifestPath = path.join(publicDir, 'manifest.webmanifest')
    expect(fs.existsSync(manifestPath)).toBe(true)

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    expect(manifest.name).toBe('BeeChef')
    expect(manifest.short_name).toBe('BeeChef')
    expect(manifest.start_url).toBe('/')
    expect(manifest.display).toBe('standalone')

    const sizes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`)
    expect(sizes).toContain('192x192:any')
    expect(sizes).toContain('512x512:any')
    expect(sizes).toContain('512x512:maskable')

    for (const icon of manifest.icons) {
      const iconPath = path.join(publicDir, icon.src.replace(/^\//, ''))
      expect(fs.existsSync(iconPath)).toBe(true)
      const header = fs.readFileSync(iconPath).subarray(0, 8)
      expect(Array.from(header)).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    }

    expect(fs.existsSync(path.join(publicDir, 'favicon.svg'))).toBe(true)
    expect(fs.existsSync(path.join(publicDir, 'icons', 'apple-touch-icon.png'))).toBe(true)
    const swPath = path.join(publicDir, 'sw.js')
    expect(fs.existsSync(swPath)).toBe(true)
    expect(fs.readFileSync(swPath, 'utf8')).toContain('ignoreVary: true')
  })

  it('links manifest, icons, theme-color, and viewport-fit=cover in index.html', () => {
    const html = fs.readFileSync(path.join(frontendDir, 'index.html'), 'utf8')
    expect(html).toContain('href="/manifest.webmanifest"')
    expect(html).toContain('href="/favicon.svg"')
    expect(html).toContain('href="/icons/apple-touch-icon.png"')
    expect(html).toContain('viewport-fit=cover')
    expect(html).toContain('name="theme-color"')
  })
})

describe('Service Worker registration (FR-05)', () => {
  it('registers /sw.js with root scope when supported', async () => {
    const registration = { scope: '/' }
    const register = vi.fn().mockResolvedValue(registration)
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    })

    const result = await registerServiceWorker()
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    expect(result).toBe(registration)
  })

  it('returns null gracefully when serviceWorker is unsupported or registration fails', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: undefined,
    })
    expect(await registerServiceWorker()).toBeNull()

    const register = vi.fn().mockRejectedValue(new Error('SW registration failed'))
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    })
    expect(await registerServiceWorker()).toBeNull()
  })
})

describe('InstallPromptBanner (FR-04 & Flow A1)', () => {
  it('appears on beforeinstallprompt and invokes native prompt when accepted', async () => {
    const user = userEvent.setup()
    render(<InstallPromptBanner />)

    expect(screen.queryByRole('region', { name: 'Install BeeChef' })).not.toBeInTheDocument()

    const promptEvent = new Event('beforeinstallprompt', { cancelable: true })
    promptEvent.prompt = vi.fn().mockResolvedValue(undefined)
    promptEvent.userChoice = Promise.resolve({ outcome: 'accepted' })

    act(() => {
      window.dispatchEvent(promptEvent)
    })

    expect(promptEvent.defaultPrevented).toBe(true)
    expect(screen.getByRole('region', { name: 'Install BeeChef' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Install BeeChef' }))

    expect(promptEvent.prompt).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Install BeeChef' })).not.toBeInTheDocument()
    })
  })

  it('lets the user continue in the browser (Flow A1) and remembers dismissal for the session', async () => {
    const user = userEvent.setup()
    render(<InstallPromptBanner />)

    const promptEvent = new Event('beforeinstallprompt', { cancelable: true })
    promptEvent.prompt = vi.fn()
    promptEvent.userChoice = Promise.resolve({ outcome: 'dismissed' })

    act(() => {
      window.dispatchEvent(promptEvent)
    })

    await user.click(screen.getByRole('button', { name: 'Continue in browser' }))

    expect(screen.queryByRole('region', { name: 'Install BeeChef' })).not.toBeInTheDocument()
    expect(sessionStorage.getItem('beechef_pwa_install_dismissed')).toBe('1')
  })

  it('waits for the next page instead of pushing down the open one', () => {
    const banner = () => screen.queryByRole('region', { name: 'Install BeeChef' })
    const { rerender } = render(<InstallPromptBanner page="/recipes" />)

    act(() => {
      window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }))
    })
    expect(banner()).not.toBeInTheDocument()

    rerender(<InstallPromptBanner page="/social" />)
    expect(banner()).toBeInTheDocument()

    // It stays when the user goes back to the first page.
    rerender(<InstallPromptBanner page="/recipes" />)
    expect(banner()).toBeInTheDocument()
  })

  it('stays hidden when running in standalone mode', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true })
    render(<InstallPromptBanner />)

    const promptEvent = new Event('beforeinstallprompt', { cancelable: true })
    promptEvent.prompt = vi.fn()
    promptEvent.userChoice = Promise.resolve({ outcome: 'dismissed' })

    act(() => {
      window.dispatchEvent(promptEvent)
    })

    expect(screen.queryByRole('region', { name: 'Install BeeChef' })).not.toBeInTheDocument()
  })
})

describe('OfflineBanner (FR-05 & UI-01)', () => {
  it('shows offline banner with Retry button on disconnect and hides when back online', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true })

    render(<OfflineBanner onRetry={onRetry} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    act(() => {
      setNavigatorOnLine(false)
      window.dispatchEvent(new Event('offline'))
    })

    expect(screen.getByRole('status')).toHaveTextContent(/offline/i)
    const retryButton = screen.getByRole('button', { name: 'Retry' })
    await user.click(retryButton)
    expect(onRetry).toHaveBeenCalledTimes(1)

    act(() => {
      setNavigatorOnLine(true)
      window.dispatchEvent(new Event('online'))
    })

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('AuthContext offline resilience (FR-05)', () => {
  it('preserves token and restores cached user shell when api.me() fails offline', async () => {
    const cachedUser = {
      id: 1,
      email: 'chef@example.com',
      name: 'Bee',
      surname: 'Chef',
      user_name: 'beechef',
    }
    localStorage.setItem('access_token', 'offline-valid-token')
    localStorage.setItem('cached_user', JSON.stringify(cachedUser))
    api.me.mockRejectedValue(new TypeError('Failed to fetch'))

    render(
      <MemoryRouter initialEntries={['/recipes']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(
      await screen.findByRole('heading', { name: 'Recipe Generator' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
    expect(localStorage.getItem('access_token')).toBe('offline-valid-token')
  })

  it('clears token and cached_user when api.me() returns 401', async () => {
    localStorage.setItem('access_token', 'expired-token')
    localStorage.setItem('cached_user', JSON.stringify({ id: 1, email: 'chef@example.com' }))
    api.me.mockRejectedValue(new ApiError(401, 'Invalid or expired token'))

    render(
      <MemoryRouter initialEntries={['/inventory']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument()
    expect(localStorage.getItem('access_token')).toBeNull()
    expect(localStorage.getItem('cached_user')).toBeNull()
  })
})
