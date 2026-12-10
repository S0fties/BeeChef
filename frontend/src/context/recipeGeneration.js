import { createContext, useContext } from 'react'

// Shared state of the running recipe generation; see RecipeGenerationContext.jsx.
export const RecipeGenerationContext = createContext(null)

export function useRecipeGeneration() {
  const context = useContext(RecipeGenerationContext)
  if (!context) {
    throw new Error('useRecipeGeneration must be used inside <RecipeGenerationProvider>')
  }
  return context
}
