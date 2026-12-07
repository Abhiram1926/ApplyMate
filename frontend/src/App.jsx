import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ToastProvider from './context/ToastProvider'
import AuthProvider from './context/AuthProvider'
import { GuestRoute, ProtectedRoute } from './components/auth/RouteGuards'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import WelcomePage from './pages/WelcomePage'

/*
  CODE SPLITTING: lazy(() => import(...)) downloads a page's JavaScript only when the
  user first visits it. Login stays small and fast; heavy pages (charts) load on demand.
  AppLayout wraps pages in <Suspense> to show a spinner while a page downloads.
*/
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const ApplicationsPage = lazy(() => import('./pages/ApplicationsPage'))
const ApplicationDetailPage = lazy(() => import('./pages/ApplicationDetailPage'))
const CompaniesPage = lazy(() => import('./pages/CompaniesPage'))
const CompanyDetailPage = lazy(() => import('./pages/CompanyDetailPage'))
const ResumesPage = lazy(() => import('./pages/ResumesPage'))
const ResumeBuilderPage = lazy(() => import('./pages/ResumeBuilderPage'))
const AIAnalyzerPage = lazy(() => import('./pages/AIAnalyzerPage'))
const InterviewPrepPage = lazy(() => import('./pages/InterviewPrepPage'))
const CareerAssistantPage = lazy(() => import('./pages/CareerAssistantPage'))
const SmartSearchPage = lazy(() => import('./pages/SmartSearchPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const SystemStatusPage = lazy(() => import('./pages/SystemStatusPage'))
// Dev-only page: in production builds DEV is false, so the bundler removes this import entirely.
const UiKitPage = import.meta.env.DEV ? lazy(() => import('./pages/UiKitPage')) : null
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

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
              <Route path="welcome" element={<WelcomePage />} />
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
                <Route path="resumes/builder" element={<ResumeBuilderPage />} />
                <Route path="ai/analyzer" element={<AIAnalyzerPage />} />
                <Route path="ai/interview-prep" element={<InterviewPrepPage />} />
                <Route path="ai/assistant" element={<CareerAssistantPage />} />
                <Route path="ai/search" element={<SmartSearchPage />} />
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
