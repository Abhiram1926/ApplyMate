import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ToastProvider from './context/ToastProvider'
import AuthProvider from './context/AuthProvider'
import { AdminRoute, GuestRoute, ProtectedRoute } from './components/auth/RouteGuards'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './layouts/AuthLayout'
import AdminLayout from './layouts/AdminLayout'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import WelcomePage from './pages/WelcomePage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import AdminLoginPage from './pages/admin/AdminLoginPage'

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
const ProfilePage = lazy(() => import('./pages/ProfilePage'))

// The admin portal: a separate bundle, downloaded only by administrators.
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'))
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'))
const AdminApplicationsPage = lazy(() => import('./pages/admin/AdminApplicationsPage'))
const AdminResumesPage = lazy(() => import('./pages/admin/AdminResumesPage'))
const AdminAIUsagePage = lazy(() => import('./pages/admin/AdminAIUsagePage'))
const AdminSystemStatusPage = lazy(() => import('./pages/admin/AdminSystemStatusPage'))
const AdminApiMonitoringPage = lazy(() => import('./pages/admin/AdminApiMonitoringPage'))
const AdminDatabasePage = lazy(() => import('./pages/admin/AdminDatabasePage'))
const AdminLogsPage = lazy(() => import('./pages/admin/AdminLogsPage'))
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'))
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'))
const AdminProfilePage = lazy(() => import('./pages/admin/AdminProfilePage'))
// Dev-only page: in production builds DEV is false, so the bundler removes this import entirely.
const UiKitPage = import.meta.env.DEV ? lazy(() => import('./pages/UiKitPage')) : null
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

/*
  The route table.

  Route guards are "layout routes" without a path:
    <Route element={<GuestRoute />}>      -> only for logged-OUT visitors (login, register, passwords)
    <Route element={<ProtectedRoute />}>  -> the USER portal: signed-in job seekers only
    <Route element={<AdminRoute />}>      -> the ADMIN portal (/admin/*): administrators only
  Each portal has its own layout and menu. The guards are for user experience; the backend
  enforces the same rules on every API call.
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
                <Route path="forgot-password" element={<ForgotPasswordPage />} />
              </Route>
              <Route path="admin/login" element={<AdminLoginPage />} />
            </Route>
            {/* Outside GuestRoute: a reset link must work even in a browser that is signed in. */}
            <Route element={<AuthLayout />}>
              <Route path="reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route path="admin" element={<AdminRoute />}>
              <Route element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboardPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="applications" element={<AdminApplicationsPage />} />
                <Route path="resumes" element={<AdminResumesPage />} />
                <Route path="ai-usage" element={<AdminAIUsagePage />} />
                <Route path="system-status" element={<AdminSystemStatusPage />} />
                <Route path="api-monitoring" element={<AdminApiMonitoringPage />} />
                <Route path="database" element={<AdminDatabasePage />} />
                <Route path="logs" element={<AdminLogsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="profile" element={<AdminProfilePage />} />
                <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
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
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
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
