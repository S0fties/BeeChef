import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Package, ShoppingBasket, Sparkles, UserRound, Users } from 'lucide-react'
import PageWrapper from './components/layout/PageWrapper.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import InstallPromptBanner from './components/pwa/InstallPromptBanner.jsx'
import OfflineBanner from './components/pwa/OfflineBanner.jsx'
import HouseholdLayout from './components/layout/HouseholdLayout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import SocialPage from './pages/SocialPage.jsx'
import InventoryPage from './pages/InventoryPage.jsx'
import RecipeGeneratorPage from './pages/RecipeGeneratorPage.jsx'
import ShoppingPage from './pages/ShoppingPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import PreferencesPage from './pages/PreferencesPage.jsx'
import DietsPage from './pages/DietsPage.jsx'
import HouseholdPage from './pages/HouseholdPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import MyPostsPage from './pages/MyPostsPage.jsx'

// `household: true` marks the pages that show the household bar.
const routes = [
  { path: '/recipes', navLabel: 'Recipe Generator', icon: Sparkles, component: RecipeGeneratorPage, household: true },
  { path: '/social', navLabel: 'Social', icon: Users, component: SocialPage },
  { path: '/inventory', navLabel: 'Inventory', icon: Package, component: InventoryPage, household: true },
  { path: '/shopping', navLabel: 'Shopping', icon: ShoppingBasket, component: ShoppingPage, household: true },
  { path: '/profile', navLabel: 'Profile', icon: UserRound, component: ProfilePage },
]

const householdRoutes = routes.filter((route) => route.household)
const plainRoutes = routes.filter((route) => !route.household)

function FriendsRoute() {
  const navigate = useNavigate()
  return <SocialPage initialFriendsOpen onCloseFriends={() => navigate(-1)} />
}

function App() {
  const { pathname } = useLocation()
  return (
    <>
      <OfflineBanner />
      <InstallPromptBanner page={pathname} />
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<PageWrapper routes={routes} />}>
            <Route index element={<Navigate to={routes[0].path} replace />} />

            {/* Pages with the household bar: HouseholdLayout renders the bar once, children render in its <Outlet /> */}
            <Route element={<HouseholdLayout />}>
              {householdRoutes.map(({ path, component: Page }) => (
                <Route key={path} path={path.slice(1)} element={<Page />} />
              ))}
            </Route>

            {/* Pages without it */}
            {plainRoutes.map(({ path, component: Page }) => (
              <Route key={path} path={path.slice(1)} element={<Page />} />
            ))}
            <Route path="preferences" element={<PreferencesPage />} />
            <Route path="diets"       element={<DietsPage       />} />
            <Route path="household"   element={<HouseholdPage   />} />
            <Route path="settings"    element={<SettingsPage    />} />
            <Route path="friends"     element={<FriendsRoute    />} />
            {/* Only linked from the Shares count on the profile for now. */}
            <Route path="profile/posts" element={<MyPostsPage />} />
            <Route path="*" element={<Navigate to={routes[0].path} replace />} />
          </Route>
        </Route>
      </Routes>
    </>
  )
}

export default App