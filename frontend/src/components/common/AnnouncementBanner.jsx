import { useState } from 'react'
import { Megaphone, X } from 'lucide-react'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getPlatformNotice } from '../../services/profileService'

const DISMISSED_KEY = 'applymate.dismissedAnnouncement'

function readDismissed() {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY)
  } catch {
    return null
  }
}

/*
  The message an administrator set in Platform settings, shown above every job seeker page.
  Dismissing hides that exact message for this browser session; a new message shows again.
  If loading it fails, nothing is shown (it's optional information).
*/
export default function AnnouncementBanner() {
  const { data } = useApiQuery(getPlatformNotice, [])
  const [dismissed, setDismissed] = useState(readDismissed)
  const message = data?.announcement
  if (!message || dismissed === message) return null

  function dismiss() {
    setDismissed(message)
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, message)
    } catch {
      /* not critical */
    }
  }

  return (
    <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900">
      <Megaphone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="flex-1 whitespace-pre-line">{message}</p>
      <button type="button" onClick={dismiss} aria-label="Dismiss announcement" className="focus-ring -m-1 rounded p-1 text-primary-700 hover:bg-primary-100">
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
