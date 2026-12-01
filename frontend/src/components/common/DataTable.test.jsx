import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import DataTable from './DataTable'

const columns = [
  { key: 'company', header: 'Company', sortable: true },
  { key: 'status', header: 'Status', render: (row) => <strong>{row.status.toUpperCase()}</strong> },
]
const rows = [
  { id: 'a', company: 'Acme', status: 'applied' },
  { id: 'b', company: 'Blue', status: 'offer' },
]

describe('DataTable', () => {
  it('renders one row per item and uses custom render functions', () => {
    render(<DataTable columns={columns} rows={rows} />)
    const bodyRows = screen.getAllByRole('row').slice(1) // first row is the header
    expect(bodyRows).toHaveLength(2)
    expect(within(bodyRows[1]).getByText('OFFER')).toBeInTheDocument()
  })

  it('shows the empty state when there are no rows', () => {
    render(<DataTable columns={columns} rows={[]} emptyState={<p>Nothing here</p>} />)
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })

  it('shows a loading indicator instead of rows', () => {
    render(<DataTable columns={columns} rows={rows} loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading rows…')
    expect(screen.queryByText('Acme')).not.toBeInTheDocument()
  })

  it('reports sort changes and exposes aria-sort', async () => {
    const onSortChange = vi.fn()
    const { rerender } = render(<DataTable columns={columns} rows={rows} sort={null} onSortChange={onSortChange} />)

    const header = screen.getByRole('columnheader', { name: /company/i })
    expect(header).toHaveAttribute('aria-sort', 'none')

    await userEvent.click(within(header).getByRole('button'))
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'company', direction: 'asc' })

    rerender(<DataTable columns={columns} rows={rows} sort={{ key: 'company', direction: 'asc' }} onSortChange={onSortChange} />)
    expect(screen.getByRole('columnheader', { name: /company/i })).toHaveAttribute('aria-sort', 'ascending')
    await userEvent.click(within(screen.getByRole('columnheader', { name: /company/i })).getByRole('button'))
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'company', direction: 'desc' })
  })

  it('does not make non-sortable columns clickable', () => {
    render(<DataTable columns={columns} rows={rows} onSortChange={() => {}} />)
    expect(within(screen.getByRole('columnheader', { name: 'Status' })).queryByRole('button')).not.toBeInTheDocument()
  })
})
