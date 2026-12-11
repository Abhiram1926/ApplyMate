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
  Route guards for the two portals. They decide which pages render and where people land.

  NOTE: this is for user experience only. Real protection is on the backend: every API
  checks the token, the account's role (from the database) and the portal the token came
  from. Hiding a page in React protects nothing by itself.
*/

// The home page for a signed-in account.
export const homeFor = (user) => (user?.role === 'admin' ? '/admin/dashboard' : '/dashboard')

/*
  ProtectedRoute: the USER portal (job seekers).
    not signed in -> the site root shows the Welcome page, any other page goes to /login
    administrator -> sent to the admin portal (admins have no job-search pages)
*/
export function ProtectedRoute() {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullPageSpinner />
  if (status === 'anonymous') {
    return location.pathname === '/' ? <Navigate to="/welcome" replace /> : <Navigate to="/login" replace />
  }
  if (user?.role === 'admin') return <Navigate to="/admin/dashboard" replace />
  return <Outlet />
}

/*
  AdminRoute: the ADMIN portal.
    not signed in -> /admin/login
    a job seeker  -> back to their own dashboard (no admin page ever renders for them)
*/
export function AdminRoute() {
  const { status, user } = useAuth()

  if (status === 'loading') return <FullPageSpinner />
  if (status === 'anonymous') return <Navigate to="/admin/login" replace />
  if (user?.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <Outlet />
}

/*
  GuestRoute: the login / register / password pages. Already signed in -> your home page.
  Right after a successful login this guard re-renders FIRST, so it decides where you land:
  job seekers on /dashboard, administrators on /admin/dashboard.
*/
export function GuestRoute() {
  const { status, user } = useAuth()
  if (status === 'loading') return <FullPageSpinner />
  if (status === 'authenticated') return <Navigate to={homeFor(user)} replace />
  return <Outlet />
}
