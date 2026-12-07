import {
  Activity,
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  CalendarDays,
  FilePenLine,
  FileText,
  LayoutDashboard,
  MessagesSquare,
  Palette,
  Settings,
  ScanSearch,
  Sparkles,
} from 'lucide-react'

/*
  Single source of truth for the sidebar.
  - Items WITH `to` are real, working pages.
  - Items WITHOUT `to` are planned modules: rendered disabled with a "Soon" badge.
    When a module is built, we add its `to` and its <Route> in App.jsx, and it lights up.
  - devOnly items are hidden in production builds.
*/
export const NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Job search',
    items: [
      { label: 'Applications', to: '/applications', icon: Briefcase },
      { label: 'Companies', to: '/companies', icon: Building2 },
      { label: 'Resumes', to: '/resumes', icon: FileText, end: true },
      { label: 'Resume Builder', to: '/resumes/builder', icon: FilePenLine },
      { label: 'Calendar', to: '/calendar', icon: CalendarDays },
    ],
  },
  {
    title: 'AI tools',
    items: [
      { label: 'Resume Analyzer', to: '/ai/analyzer', icon: ScanSearch },
      { label: 'Smart Search', to: '/ai/search', icon: Sparkles },
      { label: 'Interview Prep', to: '/ai/interview-prep', icon: MessagesSquare },
      { label: 'Career Assistant', to: '/ai/assistant', icon: Bot },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Settings', to: '/settings', icon: Settings },
      { label: 'System status', to: '/status', icon: Activity },
      { label: 'UI kit', to: '/ui-kit', icon: Palette, devOnly: true },
    ],
  },
]

export function getVisibleSections(isDev = import.meta.env.DEV) {
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => isDev || !item.devOnly),
  })).filter((section) => section.items.length > 0)
}

// '/dashboard' -> 'Dashboard' (used by the top bar)
export function findPageTitle(pathname) {
  return findPage(pathname)?.label ?? null
}

// '/applications/123' -> { label: 'Applications', section: 'Job search', to: '/applications', ... }
export function findPage(pathname) {
  // The longest matching path wins, so '/resumes/builder' is not mistaken for '/resumes'.
  let best = null
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.to && pathname.startsWith(item.to) && (!best || item.to.length > best.to.length)) best = { ...item, section: section.title }
    }
  }
  return best
}

// Every page you can open, flattened: used by the command palette (Ctrl+K).
export function allPages(isDev = import.meta.env.DEV) {
  return getVisibleSections(isDev).flatMap((section) => section.items.filter((item) => item.to).map((item) => ({ ...item, section: section.title })))
}
