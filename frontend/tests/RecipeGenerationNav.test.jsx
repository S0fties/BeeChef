import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Package, Sparkles } from 'lucide-react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Navbar from '../src/components/layout/Navbar.jsx'
import RecipeGenerationToast from '../src/components/layout/RecipeGenerationToast.jsx'
import { RecipeGenerationProvider } from '../src/context/RecipeGenerationContext.jsx'
import { useRecipeGeneration } from '../src/context/recipeGeneration.js'
import { generateRecipe } from '../src/api/recipes.js'

vi.mock('../src/api/recipes.js', () => ({ generateRecipe: vi.fn() }))

const routes = [
  { path: '/recipes', navLabel: 'Recipe Generator', icon: Sparkles },
  { path: '/inventory', navLabel: 'Inventory', icon: Package },
]

// A tiny stand-in for the Recipe Generator page: starts a generation, shows state.
function Starter() {
  const { running, start, markSeen } = useRecipeGeneration()
  return (
    <>
      <button type="button" onClick={() => start({ household_id: 1 })}>
        start
      </button>
      <button type="button" onClick={markSeen}>
        seen
      </button>
      <span>{running ? 'running' : 'idle'}</span>
    </>
  )
}

function renderShell(path = '/inventory') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RecipeGenerationProvider>
        <Navbar routes={routes} />
        <Starter />
        <RecipeGenerationToast />
      </RecipeGenerationProvider>
    </MemoryRouter>,
  )
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('recipe generation across pages', () => {
  it('marks the navigation while generating and when a result is waiting', async () => {
    const user = userEvent.setup()
    const call = deferred()
    generateRecipe.mockReturnValue(call.promise)
    renderShell()

    expect(screen.getByRole('link', { name: 'Recipe Generator' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'start' }))
    expect(
      screen.getByRole('link', { name: 'Recipe Generator (generating recipes)' }),
    ).toBeInTheDocument()

    await act(async () => call.resolve([{ meal_id: 'a' }, { meal_id: 'b' }]))
    expect(screen.getByRole('link', { name: 'Recipe Generator (new result)' })).toBeInTheDocument()
    expect(screen.getByText('2 new recipe ideas are ready.')).toBeInTheDocument()

    // Once the page has shown it, the marks go away.
    await user.click(screen.getByRole('button', { name: 'seen' }))
    expect(screen.getByRole('link', { name: 'Recipe Generator' })).toBeInTheDocument()
    expect(screen.queryByText('2 new recipe ideas are ready.')).not.toBeInTheDocument()
  })

  it('runs one generation at a time', async () => {
    const user = userEvent.setup()
    generateRecipe.mockReturnValue(new Promise(() => {}))
    renderShell()

    await user.click(screen.getByRole('button', { name: 'start' }))
    await user.click(screen.getByRole('button', { name: 'start' }))

    expect(generateRecipe).toHaveBeenCalledTimes(1)
    expect(screen.getByText('running')).toBeInTheDocument()
  })

  it('reports a failure on other pages, but not on the Recipe Generator page', async () => {
    const user = userEvent.setup()
    generateRecipe.mockRejectedValue(new Error('busy'))
    const { unmount } = renderShell('/inventory')

    await user.click(screen.getByRole('button', { name: 'start' }))
    expect(await screen.findByText('Recipe generation failed.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Details' })).toHaveAttribute('href', '/recipes')
    unmount()

    renderShell('/recipes')
    await user.click(screen.getByRole('button', { name: 'start' }))
    expect(await screen.findByText('idle')).toBeInTheDocument()
    expect(screen.queryByText('Recipe generation failed.')).not.toBeInTheDocument()
  })

  it('can be dismissed from the toast', async () => {
    const user = userEvent.setup()
    generateRecipe.mockResolvedValue([{ meal_id: 'a' }])
    renderShell()

    await user.click(screen.getByRole('button', { name: 'start' }))
    expect(await screen.findByText('1 new recipe idea is ready.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByText('1 new recipe idea is ready.')).not.toBeInTheDocument()
  })
})
