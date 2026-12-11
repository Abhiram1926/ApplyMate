import { useState } from 'react'
import { Copy, Eye, KeyRound, Power, Trash2, Users } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Alert from '../../components/common/Alert'
import Input from '../../components/common/Input'
import Modal from '../../components/common/Modal'
import Pagination from '../../components/common/Pagination'
import Spinner from '../../components/common/Spinner'
import SearchInput, { FilterBar, FilterSelect } from '../../components/common/SearchInput'
import { Card } from '../../components/common/Card'
import { SimpleTable, dateTime, number } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { useDebounce } from '../../hooks/useDebounce'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import { createResetLink, deleteUser, getUserDetail, listUsers, setUserActive } from '../../services/adminService'
import { getErrorMessage } from '../../utils/apiError'
import { getStatusMeta } from '../../utils/applicationStatus'

const PAGE_SIZE = 20

export default function AdminUsersPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [role, setRole] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(null)
  const debounced = useDebounce(search.trim())

  const query = useApiQuery(
    () => listUsers({ search: debounced, status, role, registeredFrom: from, registeredTo: to, page, pageSize: PAGE_SIZE }),
    [debounced, status, role, from, to, page],
  )
  const filter = (setter) => (value) => {
    setter(value)
    setPage(1)
  }

  return (
    <>
      <PageHeader icon={Users} eyebrow="Admin portal" title="User management" description="Find accounts, see their activity, and activate, deactivate or remove them." />

      <FilterBar>
        <SearchInput value={search} onChange={filter(setSearch)} label="Search users by name or email" placeholder="Search name or email…" className="sm:max-w-xs" />
        <FilterSelect label="Status" value={status} onChange={filter(setStatus)} allLabel="Any status" options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
        <FilterSelect label="Role" value={role} onChange={filter(setRole)} allLabel="Any role" options={[{ value: 'user', label: 'Job seekers' }, { value: 'admin', label: 'Administrators' }]} />
        <label className="flex items-center gap-2 text-sm text-muted">
          Joined from
          <input type="date" value={from} max={to || undefined} onChange={(e) => filter(setFrom)(e.target.value)} className="focus-ring h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          to
          <input type="date" value={to} min={from || undefined} onChange={(e) => filter(setTo)(e.target.value)} className="focus-ring h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink" />
        </label>
      </FilterBar>

      <Card>
        {query.error ? (
          <div className="p-5"><Alert>{getErrorMessage(query.error)}</Alert></div>
        ) : query.loading && !query.data ? (
          <div className="p-8"><Spinner label="Loading users" /></div>
        ) : (
          <>
            <div className="px-5 pt-2 sm:px-6">
              <SimpleTable
                caption="Users"
                rows={query.data.items}
                empty="No accounts match these filters."
                columns={[
                  {
                    key: 'full_name',
                    header: 'User',
                    render: (u) => (
                      <span className="block min-w-0">
                        <span className="block font-medium text-ink">{u.full_name}</span>
                        <span className="block max-w-[16rem] truncate text-xs text-muted">{u.email}</span>
                      </span>
                    ),
                  },
                  { key: 'role', header: 'Role', render: (u) => <Badge tone={u.role === 'admin' ? 'warning' : 'neutral'}>{u.role === 'admin' ? 'Admin' : 'Job seeker'}</Badge> },
                  { key: 'is_active', header: 'Status', render: (u) => <Badge tone={u.is_active ? 'success' : 'neutral'} dot>{u.is_active ? 'Active' : 'Inactive'}</Badge> },
                  { key: 'created_at', header: 'Registered', render: (u) => <span className="whitespace-nowrap">{dateTime(u.created_at)}</span> },
                  { key: 'last_seen_at', header: 'Last active', render: (u) => <span className="whitespace-nowrap text-muted">{u.last_seen_at ? dateTime(u.last_seen_at) : 'Never'}</span> },
                  { key: 'applications', header: 'Applications', align: 'right', render: (u) => number(u.applications) },
                  { key: 'resumes', header: 'Resumes', align: 'right', render: (u) => number(u.resumes) },
                  {
                    key: 'actions',
                    header: <span className="sr-only">Actions</span>,
                    align: 'right',
                    render: (u) => (
                      <Button size="sm" variant="ghost" leftIcon={Eye} onClick={() => setOpenId(u.id)} aria-label={`View ${u.full_name}`}>
                        View
                      </Button>
                    ),
                  },
                ]}
              />
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
          </>
        )}
      </Card>

      {openId && <UserDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => query.reload({ silent: true })} />}
    </>
  )
}

function UserDetailModal({ id, onClose, onChanged }) {
  const { user: me } = useAuth()
  const { showToast } = useToast()
  const detail = useApiQuery(() => getUserDetail(id), [id])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [link, setLink] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [typedEmail, setTypedEmail] = useState('')
  const u = detail.data

  async function run(name, action) {
    setBusy(name)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy('')
    }
  }

  const toggleActive = () =>
    run('status', async () => {
      const updated = await setUserActive(u.id, !u.is_active)
      detail.setData(updated)
      onChanged()
      showToast({ title: updated.is_active ? 'Account activated' : 'Account deactivated and signed out', tone: 'success' })
    })

  const makeLink = () =>
    run('link', async () => {
      setLink(await createResetLink(u.id))
    })

  const remove = () =>
    run('delete', async () => {
      await deleteUser(u.id, typedEmail)
      onChanged()
      showToast({ title: 'Account deleted', tone: 'success' })
      onClose()
    })

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link.reset_url)
      showToast({ title: 'Link copied', tone: 'success' })
    } catch {
      showToast({ title: 'Copy failed: select the link and copy it', tone: 'error' })
    }
  }

  const isSelf = u && u.id === me?.id
  const protectedAccount = u && (isSelf || u.role === 'admin')

  return (
    <Modal open onClose={onClose} size="lg" title={u ? u.full_name : 'User details'} description={u?.email}>
      {detail.loading && !u ? (
        <Spinner label="Loading user" />
      ) : detail.error ? (
        <Alert>{getErrorMessage(detail.error)}</Alert>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge tone={u.role === 'admin' ? 'warning' : 'neutral'}>{u.role === 'admin' ? 'Administrator' : 'Job seeker'}</Badge>
            <Badge tone={u.is_active ? 'success' : 'neutral'} dot>{u.is_active ? 'Active' : 'Inactive'}</Badge>
            {u.target_role && <Badge tone="info">Target: {u.target_role}</Badge>}
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Fact label="Registered" value={dateTime(u.created_at)} />
            <Fact label="Last active" value={u.last_seen_at ? dateTime(u.last_seen_at) : 'Never'} />
            <Fact label="Last application" value={u.last_application_at ? dateTime(u.last_application_at) : '-'} />
            <Fact label="Applications" value={number(u.applications)} />
            <Fact label="Resumes" value={number(u.resumes)} />
            <Fact label="Companies" value={number(u.companies)} />
            <Fact label="Interviews" value={`${number(u.interviews)} (${number(u.upcoming_interviews)} upcoming)`} />
            <Fact label="AI requests" value={number(u.ai_requests)} />
            <Fact label="AI tokens" value={number(u.ai_tokens)} />
          </dl>

          {u.applications > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Applications by status</h3>
              <ul className="flex flex-wrap gap-2">
                {u.applications_by_status.filter((s) => s.count > 0).map((s) => (
                  <li key={s.status} className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs ring-1 ring-inset ring-slate-100">
                    {getStatusMeta(s.status).label}: <span className="font-semibold tabular-nums">{s.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && <Alert>{error}</Alert>}

          {link && (
            <Alert tone="info" title="One-time password reset link">
              <p className="break-all font-mono text-xs">{link.reset_url}</p>
              <p className="mt-1 text-xs">Valid until {dateTime(link.expires_at)}. Send it to the user privately; it works once.</p>
              <Button size="sm" variant="outline" leftIcon={Copy} onClick={copyLink} className="mt-2">Copy link</Button>
            </Alert>
          )}

          {protectedAccount ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">
              {isSelf ? 'This is your own account: manage it from Admin Profile.' : 'Administrator accounts are managed on the server with the create_admin command.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Button variant="outline" leftIcon={Power} onClick={toggleActive} loading={busy === 'status'} disabled={!!busy}>
                {u.is_active ? 'Deactivate' : 'Activate'}
              </Button>
              <Button variant="outline" leftIcon={KeyRound} onClick={makeLink} loading={busy === 'link'} disabled={!!busy || !u.is_active}>
                Create reset link
              </Button>
              <Button variant="danger" leftIcon={Trash2} onClick={() => setConfirmDelete(true)} disabled={!!busy} className="sm:ml-auto">
                Delete account
              </Button>
            </div>
          )}

          {confirmDelete && !protectedAccount && (
            <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-4">
              <p className="text-sm text-red-900">
                This permanently deletes <strong>{u.full_name}</strong> and all of their applications, resumes, interviews and AI history. It cannot be undone.
              </p>
              <Input label={`Type ${u.email} to confirm`} name="confirm-email" value={typedEmail} onChange={(e) => setTypedEmail(e.target.value)} autoComplete="off" />
              <div className="flex gap-2">
                <Button variant="danger" onClick={remove} loading={busy === 'delete'} disabled={typedEmail.trim().toLowerCase() !== u.email.toLowerCase() || !!busy}>
                  Delete permanently
                </Button>
                <Button variant="ghost" onClick={() => { setConfirmDelete(false); setTypedEmail('') }}>Cancel</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function Fact({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-100">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium tabular-nums text-ink">{value}</dd>
    </div>
  )
}
