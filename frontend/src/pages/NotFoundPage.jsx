import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Card } from '../components/common/Card'
import EmptyState from '../components/common/EmptyState'

export default function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you're looking for doesn't exist or has moved."
        action={
          <Link
            to="/dashboard"
            className="focus-ring inline-flex h-10 items-center rounded-lg bg-primary-800 px-4 text-sm font-medium text-white hover:bg-primary-900"
          >
            Go to dashboard
          </Link>
        }
      />
    </Card>
  )
}
