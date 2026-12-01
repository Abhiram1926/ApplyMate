import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ToastProvider from './context/ToastProvider'
import AuthProvider from './context/AuthProvider'
import { GuestRoute, ProtectedRoute } from './components/auth/RouteGuards'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import DashboardPage from './pages/DashboardPage'
import ApplicationsPage from './pages/ApplicationsPage'
import ApplicationDetailPage from './pages/ApplicationDetailPage'
import CompaniesPage from './pages/CompaniesPage'
import CompanyDetailPage from './pages/CompanyDetailPage'
import ResumesPage from './pages/ResumesPage'
import AIAnalyzerPage from './pages/AIAnalyzerPage'
import InterviewPrepPage from './pages/InterviewPrepPage'
import CareerAssistantPage from './pages/CareerAssistantPage'
import CalendarPage from './pages/CalendarPage'
import AnalyticsPage from './pages/AnalyticsPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import SettingsPage from './pages/SettingsPage'
import SystemStatusPage from './pages/SystemStatusPage'
import UiKitPage from './pages/UiKitPage'
import NotFoundPage from './pages/NotFoundPage'

/*
  The route table.

  Route guards are "layout routes" without a path:
    <Route element={<GuestRoute />}>      -> only for logged-OUT users (login, register)
    <Route element={<ProtectedRoute />}>  -> only for logged-IN users (everything else)
  Inside the protected group, <AppLayout /> adds the sidebar and top bar.
*/
export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route element={<GuestRoute />}>
              <Route element={<AuthLayout />}>
                <Route path="login" element={<LoginPage />} />
                <Route path="register" element={<RegisterPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="applications" element={<ApplicationsPage />} />
                <Route path="applications/:id" element={<ApplicationDetailPage />} />
                <Route path="companies" element={<CompaniesPage />} />
                <Route path="companies/:id" element={<CompanyDetailPage />} />
                <Route path="resumes" element={<ResumesPage />} />
                <Route path="ai/analyzer" element={<AIAnalyzerPage />} />
                <Route path="ai/interview-prep" element={<InterviewPrepPage />} />
                <Route path="ai/assistant" element={<CareerAssistantPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="status" element={<SystemStatusPage />} />
                {import.meta.env.DEV && <Route path="ui-kit" element={<UiKitPage />} />}
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
