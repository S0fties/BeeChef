import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  ChefHat,
  Home,
  Package,
  ShoppingCart,
  Sparkles,
  Users,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import GrowPanel from '../components/house/GrowPanel'
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../utils/accountRules.js'

const LOGO_SRC = '/icons/icon-512.png'

const inputClass =
  'w-full rounded-xl border border-[#253b2d]/25 bg-white px-3.5 py-2.5 text-sm text-[#253b2d] outline-none transition-colors focus:border-[#253b2d]'

const assetImages = import.meta.glob('../assets/*.{png,jpg,jpeg,webp,svg}', {
  eager: true,
  import: 'default',
})

function getImageCandidates(id) {
  const candidates = []
  const normalizedId = id.toLowerCase()

  for (const [path, url] of Object.entries(assetImages)) {
    const filename = path.split('/').pop() || ''
    const base = filename.replace(/\.[^.]+$/, '').toLowerCase()
    if (base === normalizedId || base === normalizedId.replace(/-/g, '_')) {
      candidates.push(url)
    }
  }

  candidates.push(
    `/adversary/${id}.jpg`,
    `/adversary/${id}.jpeg`,
    `/adversary/${id}.png`,
    `/adversary/${id}.webp`,
  )

  return candidates
}

const PAGES = [
  {
    id: 'welcome',
    title: 'Welcome to BeeChef',
    description:
      'Your smart kitchen companion. Cook with what you have, shop for what you need, and share it all!',
    images: getImageCandidates('welcome'),
    icon: ChefHat,
    accent: 'bg-[#36583b] text-white',
  },
  {
    id: 'social',
    title: 'Social',
    description:
      'Share your homemade meals, browse what friends are cooking, and get inspired every day.',
    images: getImageCandidates('social'),
    icon: Users,
    accent: 'bg-[#edf2e8] text-[#36583b]',
  },
  {
    id: 'inventory',
    title: 'Inventory',
    description:
      'Track what is in your kitchen and scan grocery receipts to update your pantry in seconds.',
    images: getImageCandidates('inventory'),
    icon: Package,
    accent: 'bg-[#f4efe2] text-[#7a5a18]',
  },
  {
    id: 'recipe-generation',
    title: 'Recipe Generation',
    description:
      'Turn the ingredients you already have into personalized recipes tailored to your taste and diet.',
    images: getImageCandidates('recipe-generation'),
    icon: Sparkles,
    accent: 'bg-[#edf2e8] text-[#253b2d]',
  },
  {
    id: 'shopping',
    title: 'Shopping',
    description:
      'Build smart shopping lists, check off items as you shop, and restock your pantry in one tap.',
    images: getImageCandidates('shopping'),
    icon: ShoppingCart,
    accent: 'bg-[#eef2f5] text-[#2b4c5e]',
  },
  {
    id: 'house',
    title: 'House',
    description:
      'Create a household, invite family or roommates, and manage your shared kitchen together.',
    images: getImageCandidates('house'),
    icon: Home,
    accent: 'bg-[#f3ede8] text-[#5e402b]',
  },
]

const SWING_VARIANTS = {
  enter: { opacity: 0, x: 96, rotate: 1.5, scale: 0.98 },
  center: { opacity: 1, x: 0, rotate: 0, scale: 1 },
  exit: { opacity: 0, x: -96, rotate: -1.5, scale: 0.98 },
}

const SWING_TRANSITION = {
  type: 'spring',
  stiffness: 300,
  damping: 28,
}

function AuthPanelForm({ initialMode, login, register }) {
  const [mode, setMode] = useState(initialMode)
  const [form, setForm] = useState({
    email: '',
    password: '',
    name: '',
    surname: '',
    user_name: '',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isLogin = mode === 'login'

  const update = (field) => (e) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    // Registration rules match the backend.
    if (!isLogin) {
      const userName = form.user_name.trim()
      if (userName.length < USERNAME_MIN_LENGTH || userName.length > USERNAME_MAX_LENGTH) {
        setError(`Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters long.`)
        return
      }
      if (form.password.length < PASSWORD_MIN_LENGTH) {
        setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`)
        return
      }
    }
    setSubmitting(true)
    try {
      if (isLogin) await login(form.email, form.password)
      else await register(form)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3.5 p-5">
      <div className="border-b border-[#eeefe8] pb-3">
        <h2 className="m-0 text-xl font-bold tracking-tight text-[#253b2d]">
          {isLogin ? 'Log in' : 'Create account'}
        </h2>
        <p className="m-0 mt-0.5 text-xs text-[#81867c]">
          {isLogin ? 'Welcome back to BeeChef' : 'Join BeeChef and start cooking'}
        </p>
      </div>

      {!isLogin && (
        <>
          <div className="flex gap-2.5">
            <input
              className={inputClass}
              placeholder="Name"
              value={form.name}
              onChange={update('name')}
              maxLength={50}
              required
            />
            <input
              className={inputClass}
              placeholder="Surname"
              value={form.surname}
              onChange={update('surname')}
              maxLength={20}
              required
            />
          </div>

          <input
            className={inputClass}
            placeholder="Username"
            value={form.user_name}
            onChange={update('user_name')}
            maxLength={USERNAME_MAX_LENGTH}
            autoComplete="username"
            required
          />
        </>
      )}

      <input
        className={inputClass}
        type="email"
        placeholder="Email"
        value={form.email}
        onChange={update('email')}
        autoComplete="email"
        required
      />
      <input
        className={inputClass}
        type="password"
        placeholder="Password"
        value={form.password}
        onChange={update('password')}
        autoComplete={isLogin ? 'current-password' : 'new-password'}
        required
      />

      {error && <p className="m-0 text-sm text-red-600">{error}</p>}

      <button
        disabled={submitting}
        className="rounded-xl bg-[#253b2d] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1c2e23] disabled:opacity-60"
      >
        {submitting ? 'Please wait...' : isLogin ? 'Log in' : 'Register'}
      </button>

      <button
        type="button"
        onClick={() => {
          setMode(isLogin ? 'register' : 'login')
          setError('')
        }}
        className="text-sm text-[#253b2d] underline"
      >
        {isLogin ? 'Need an account? Register' : 'Have an account? Log in'}
      </button>
    </form>
  )
}

function LoginPage() {
  const { user, loading, login, register } = useAuth()
  const [activeIndex, setActiveIndex] = useState(0)
  const [imageAttempts, setImageAttempts] = useState({})

  const nextPage = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % PAGES.length)
  }, [])

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'ArrowRight') {
        nextPage()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [nextPage])

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#fbfaf6] text-[#253b2d]">
        Loading...
      </div>
    )
  }
  if (user) return <Navigate to="/recipes" replace />

  const currentPage = PAGES[activeIndex]
  const PageIcon = currentPage.icon
  const isWelcome = currentPage.id === 'welcome'
  const attemptIndex = imageAttempts[currentPage.id] ?? 0
  const currentImage = currentPage.images[attemptIndex]
  const imageMissing = !currentImage

  const handleDragEnd = (_event, info) => {
    if (Math.abs(info.offset.x) > 55 || Math.abs(info.velocity.x) > 350) {
      nextPage()
    }
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#fbfaf6] text-[#253b2d] select-none">
      {/* Top Banner */}
      <header className="z-20 shrink-0 border-b border-[#eeece4] bg-white/90 px-4 py-3 backdrop-blur-md sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src={LOGO_SRC}
              alt=""
              draggable={false}
              className="h-12 w-12 rounded-xl object-contain sm:h-14 sm:w-14"
            />
            <div>
              <span className="text-lg font-bold tracking-tight text-[#253b2d] sm:text-xl">
                BeeChef
              </span>
              <p className="hidden text-xs text-[#777a72] sm:block">
                Smart kitchen, recipes &amp; shared pantry
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <GrowPanel
              label="Log in"
              trigger="Log in"
              surfaceClassName="border border-[#dfe3d8] bg-white shadow-xs hover:bg-[#f4f6f0]"
              triggerClassName="px-4 py-2 text-sm font-semibold text-[#253b2d]"
            >
              {() => (
                <AuthPanelForm
                  initialMode="login"
                  login={login}
                  register={register}
                />
              )}
            </GrowPanel>

            <GrowPanel
              label="Register"
              trigger="Register"
              surfaceClassName="border border-[#253b2d] bg-[#253b2d] shadow-xs hover:bg-[#1c2e23]"
              triggerClassName="px-4 py-2 text-sm font-semibold text-white"
            >
              {() => (
                <AuthPanelForm
                  initialMode="register"
                  login={login}
                  register={register}
                />
              )}
            </GrowPanel>
          </div>
        </div>
      </header>

      {/* Full-Page Non-Scrollable Snippet Showcase */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-2.5 sm:px-6 sm:py-4">
        <div className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 items-stretch">
          <AnimatePresence mode="wait">
            <motion.section
              key={currentPage.id}
              variants={SWING_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SWING_TRANSITION}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              onDragEnd={handleDragEnd}
              aria-label={`${currentPage.title} preview`}
              className="grid h-full w-full cursor-grab grid-rows-[minmax(0,1fr)_auto] gap-3 rounded-3xl border border-[#dfe3d8] bg-white p-3 shadow-sm active:cursor-grabbing sm:p-4 lg:grid-cols-[1.4fr_1fr] lg:grid-rows-1 lg:items-stretch lg:gap-7 lg:p-5"
            >
              {/* Photo Snippet */}
              <div className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden rounded-2xl border border-[#eeece4] bg-[#f4f6f0] p-2">
                {!imageMissing ? (
                  <img
                    src={currentImage}
                    alt={`${currentPage.title} page snippet`}
                    draggable={false}
                    onError={() =>
                      setImageAttempts((prev) => ({
                        ...prev,
                        [currentPage.id]: (prev[currentPage.id] ?? 0) + 1,
                      }))
                    }
                    className="max-h-full max-w-full rounded-xl object-contain"
                  />
                ) : isWelcome ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-4 rounded-xl bg-[#36583b] p-6 text-center text-white">
                    <img
                      src={LOGO_SRC}
                      alt=""
                      draggable={false}
                      className="min-h-0 w-44 shrink rounded-3xl object-contain sm:w-72"
                    />
                    <p className="m-0 text-3xl font-bold tracking-tight sm:text-5xl">
                      BeeChef
                    </p>
                    <p className="m-0 text-sm text-white/80 sm:text-base">
                      Smart kitchen, recipes &amp; shared pantry
                    </p>
                  </div>
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
                    <span
                      className={`flex h-14 w-14 items-center justify-center rounded-2xl ${currentPage.accent}`}
                    >
                      <PageIcon className="h-7 w-7" strokeWidth={1.8} />
                    </span>
                    <p className="m-0 text-sm font-semibold text-[#253b2d]">
                      {currentPage.title} Preview
                    </p>
                    <p className="m-0 text-xs text-[#81867c]">
                      Add {currentPage.id}.jpg or .png to src/assets or public/adversary
                    </p>
                  </div>
                )}
              </div>

              {/* Description & Controls */}
              <div className="flex flex-col justify-between gap-2.5 sm:gap-4 lg:h-full lg:py-4 lg:pr-12">
                <div className="flex flex-col gap-2 sm:gap-3">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9 ${currentPage.accent}`}
                      >
                        <PageIcon className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <h1 className="m-0 text-xl leading-tight font-bold tracking-tight text-[#253b2d] sm:text-4xl">
                        {currentPage.title}
                      </h1>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tracking-wider text-[#81867c] uppercase">
                      0{activeIndex} / 0{PAGES.length - 1}
                    </span>
                  </div>

                  <p className="m-0 max-w-md text-sm leading-relaxed text-[#536453] sm:text-base">
                    {currentPage.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1 sm:pt-2">
                  <div className="flex items-center gap-1.5" aria-label="Page indicators">
                    {PAGES.map((page, index) => (
                      <span
                        key={page.id}
                        className={`h-2 rounded-full transition-all duration-200 ${
                          index === activeIndex
                            ? 'w-6 bg-[#36583b]'
                            : 'w-2 bg-[#dfe3d8]'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={nextPage}
                    aria-label="Next page"
                    className="inline-flex items-center gap-2 rounded-full border border-[#dfe3d8] bg-[#fbfaf6] px-4 py-2 text-sm font-semibold text-[#253b2d] shadow-xs transition-colors hover:border-[#36583b] hover:bg-[#edf2e8]"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            </motion.section>
          </AnimatePresence>

          {/* Floating Right Arrow Button on larger screens */}
          <button
            type="button"
            onClick={nextPage}
            aria-label="Swipe to next page"
            className="absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 items-center justify-center rounded-full border border-[#dfe3d8] bg-white/95 p-3 text-[#253b2d] shadow-md backdrop-blur-sm transition-transform hover:scale-105 hover:bg-[#edf2e8] lg:flex"
          >
            <ArrowRight className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
      </main>
    </div>
  )
}

export default LoginPage