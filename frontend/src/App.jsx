import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ToastProvider from './context/ToastProvider'
import AppLayout from './layouts/AppLayout'
import DashboardPage from './pages/DashboardPage'
import SystemStatusPage from './pages/SystemStatusPage'
import UiKitPage from './pages/UiKitPage'
import NotFoundPage from './pages/NotFoundPage'

/*
  The route table.

  <Route element={<AppLayout />}> has no path: it's a "layout route".
  All routes nested inside it render INSIDE AppLayout's <Outlet />,
  so they share the sidebar and top bar.
*/
export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="status" element={<SystemStatusPage />} />
            {import.meta.env.DEV && <Route path="ui-kit" element={<UiKitPage />} />}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  )
}
