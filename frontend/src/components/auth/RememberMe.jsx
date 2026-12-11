// "Remember me" checkbox shared by the user and admin login pages.
export default function RememberMe({ checked, onChange, hint }) {
  return (
    <label className="flex cursor-pointer select-none items-start gap-2.5 text-sm text-ink">
      <input
        type="checkbox"
        name="remember"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="focus-ring mt-0.5 size-4 shrink-0 cursor-pointer rounded border-line accent-primary-600"
      />
      <span>
        Remember me
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  )
}
