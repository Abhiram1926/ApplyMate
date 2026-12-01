import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import SystemStatusPage from './pages/SystemStatusPage'

/*
  App = the route table. Each <Route> maps a URL to a page component.
  More routes (dashboard, applications, login ...) are added phase by phase.
*/
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/status" element={<SystemStatusPage />} />
        <Route path="*" element={<Navigate to="/status" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
