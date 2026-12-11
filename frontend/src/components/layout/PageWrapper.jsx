import { Outlet } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import RecipeGenerationToast from './RecipeGenerationToast.jsx'
import { RecipeGenerationProvider } from '../../context/RecipeGenerationContext.jsx'

function PageWrapper({ routes }) {
  return (
    <RecipeGenerationProvider>
      <div className="min-h-screen">
        <Navbar routes={routes} />
        <main className="mx-auto w-[calc(100%-48px)] max-w-[1120px] py-12 pb-[120px] max-[520px]:w-[calc(100%-32px)] max-[520px]:pt-8 max-[520px]:pb-[104px]">
          <Outlet />
        </main>
        <RecipeGenerationToast />
      </div>
    </RecipeGenerationProvider>
  )
}

export default PageWrapper
