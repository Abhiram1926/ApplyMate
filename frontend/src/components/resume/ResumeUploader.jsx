import { useId, useRef, useState } from 'react'
import { FileUp, UploadCloud } from 'lucide-react'
import Button from '../common/Button'
import Input from '../common/Input'
import Alert from '../common/Alert'
import { MAX_RESUME_MB, uploadResume } from '../../services/resumesService'
import { getErrorMessage } from '../../utils/apiError'
import { formatFileSize } from '../../utils/format'
import { cn } from '../../utils/cn'

/*
  Quick checks in the browser for instant feedback. They are NOT security:
  the backend re-checks the real file bytes.
*/
export function checkFile(file) {
  if (!file) return 'Choose a PDF file.'
  const looksLikePdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!looksLikePdf) return 'Only PDF files are allowed.'
  if (file.size > MAX_RESUME_MB * 1024 * 1024) return `The file is too large. Maximum size is ${MAX_RESUME_MB} MB.`
  if (file.size === 0) return 'The file is empty.'
  return null
}

export default function ResumeUploader({ onUploaded }) {
  const inputRef = useRef(null)
  const inputId = useId()
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(null)
  const [dragging, setDragging] = useState(false)

  function choose(selected) {
    setError(checkFile(selected) ?? '')
    setFile(selected ?? null)
  }

  async function submit(event) {
    event.preventDefault()
    const problem = checkFile(file)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setProgress(0)
    try {
      const resume = await uploadResume({ file, title: title.trim(), onProgress: setProgress })
      setFile(null)
      setTitle('')
      if (inputRef.current) inputRef.current.value = ''
      onUploaded(resume)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setProgress(null)
    }
  }

  const uploading = progress !== null

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault() // required, or the browser opens the dropped file itself
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          choose(event.dataTransfer.files?.[0])
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all duration-200',
          dragging ? 'scale-[1.01] border-primary-500 bg-primary-50' : file ? 'border-primary-300 bg-primary-50/40' : 'border-slate-300 hover:border-primary-400 hover:bg-primary-50/30',
        )}
      >
        <span className="grid size-12 place-items-center rounded-2xl bg-surface text-primary-600 shadow-card ring-1 ring-primary-100">
          <UploadCloud className="size-6" aria-hidden="true" />
        </span>
        <span className="mt-3 text-sm font-semibold text-ink [overflow-wrap:anywhere]">{file ? file.name : 'Drop your PDF here, or click to browse'}</span>
        <span className="mt-1 text-xs text-muted">{file ? formatFileSize(file.size) : `PDF only · up to ${MAX_RESUME_MB} MB · max 10 pages`}</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label="Resume PDF file"
          onChange={(event) => choose(event.target.files?.[0])}
        />
      </label>

      <Input label="Title (optional)" placeholder="e.g. Frontend resume v2" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />

      {error && <Alert>{error}</Alert>}
      {uploading && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted"><span>Uploading…</span><span className="tabular-nums">{progress}%</span></div>
          <div role="progressbar" aria-label="Upload progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-primary-500 to-secondary-600 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}
      <Button type="submit" className="w-full" leftIcon={FileUp} loading={uploading} disabled={!file || Boolean(error)}>
        Upload resume
      </Button>
    </form>
  )
}
