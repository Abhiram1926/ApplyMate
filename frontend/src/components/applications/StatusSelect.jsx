import Dropdown from '../common/Dropdown'
import { APPLICATION_STATUSES } from '../../utils/applicationStatus'

// Compact status dropdown used on Kanban cards and the detail page. Needs an accessible label.
export default function StatusSelect({ value, onChange, label = 'Status', disabled, className }) {
  return (
    <Dropdown
      aria-label={label}
      size="sm"
      value={value}
      disabled={disabled}
      onChange={(next) => onChange(String(next))}
      options={APPLICATION_STATUSES}
      className={className}
    />
  )
}
