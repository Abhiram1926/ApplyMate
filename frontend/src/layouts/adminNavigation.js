import {
  Activity,
  BarChart3,
  Briefcase,
  Database,
  FileText,
  LayoutDashboard,
  ScrollText,
  Server,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  Users,
} from 'lucide-react'

/*
  The ADMIN portal's own menu. It is deliberately separate from the job seeker menu
  (navigation.js): the two portals never share a navigation list.
*/
export const ADMIN_NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
      { label: 'User Management', to: '/admin/users', icon: Users },
    ],
  },
  {
    title: 'Platform data',
    items: [
      { label: 'Applications Overview', to: '/admin/applications', icon: Briefcase },
      { label: 'Resume Overview', to: '/admin/resumes', icon: FileText },
      { label: 'AI Usage Analytics', to: '/admin/ai-usage', icon: Sparkles },
    ],
  },
  {
    title: 'Monitoring',
    items: [
      { label: 'System Status', to: '/admin/system-status', icon: Activity },
      { label: 'API Monitoring', to: '/admin/api-monitoring', icon: Server },
      { label: 'Database Monitoring', to: '/admin/database', icon: Database },
      { label: 'Error Logs', to: '/admin/logs', icon: ScrollText },
    ],
  },
  {
    title: 'Administration',
    items: [
      { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
      { label: 'Platform Settings', to: '/admin/settings', icon: SlidersHorizontal },
      { label: 'Admin Profile', to: '/admin/profile', icon: UserCog },
    ],
  },
]

export function findAdminPage(pathname) {
  for (const section of ADMIN_NAV_SECTIONS) {
    for (const item of section.items) {
      if (pathname.startsWith(item.to)) return { ...item, section: section.title }
    }
  }
  return null
}
