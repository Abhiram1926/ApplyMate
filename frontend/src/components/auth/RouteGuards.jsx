import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Spinner from '../common/Spinner'

function FullPageSpinner() {
  return (
    <div className="grid min-h-screen place-items-center">
      <Spinner label="Loading your account…" />
    </div>
  )
}

/*
  ProtectedRoute: only logged-in users may see the child routes.
  Not logged in -> visitors opening the site root see the Welcome page; anyone who followed
  a link to a specific page goes to /login, remembering where they wanted to go (state.from),
  so after logging in we can send them back there.

  NOTE: this is for user experience only. Real protection is on the backend:
  every API endpoint checks the token. Hiding a page in React protects nothing by itself.
*/
export function ProtectedRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullPageSpinner />
  if (status === 'anonymous') {
    return location.pathname === '/' ? <Navigate to="/welcome" replace /> : <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}

/*
  GuestRoute: login/register pages. Already logged in -> leave.
  It goes to the page remembered by ProtectedRoute (state.from), not always /dashboard.
  This matters: right after a successful login this guard re-renders FIRST, so it decides
  where the user lands.
*/
export function GuestRoute() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageSpinner />
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname ?? '/dashboard'} replace />
  return <Outlet />
}
