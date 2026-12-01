import { useState } from 'react'
import Modal from './Modal'
import Button from './Button'
import Alert from './Alert'
import { getErrorMessage } from '../../utils/apiError'

/*
  "Are you sure?" dialog for destructive actions.
  onConfirm may be async: the button shows a spinner, and errors are shown inside the dialog.

    <ConfirmDialog open={...} onClose={...} title="Delete application?"
      description="This cannot be undone." confirmLabel="Delete" onConfirm={() => deleteApplication(id)} />
*/
export default function ConfirmDialog({ open, onClose, title, description, confirmLabel = 'Delete', tone = 'danger', onConfirm }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function close() {
    if (busy) return
    setError('')
    onClose()
  }

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      setBusy(false)
      onClose()
    } catch (err) {
      setBusy(false)
      setError(getErrorMessage(err))
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={confirm} loading={busy}>{confirmLabel}</Button>
        </>
      }
    >
      {description && <p className="text-sm text-muted">{description}</p>}
      {error && <Alert className="mt-3">{error}</Alert>}
    </Modal>
  )
}
