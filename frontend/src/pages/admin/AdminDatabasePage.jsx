import { Database } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import { MiniStat, QueryState, RefreshButton, SimpleTable, bytes, number } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getDatabaseMonitoring } from '../../services/adminService'

// PostgreSQL health: response time, size, tables and connections (read from Postgres's own statistics).
export default function AdminDatabasePage() {
  const query = useApiQuery(getDatabaseMonitoring, [])
  return (
    <>
      <PageHeader icon={Database} eyebrow="Admin portal" title="Database monitoring" description="PostgreSQL connection, size, tables and connections." actions={<RefreshButton query={query} />} />
      <QueryState query={query}>
        {(data) => (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <MiniStat label="Connection" value={data.connected ? 'Connected' : 'Down'} detail={`PostgreSQL ${data.server_version}`} />
              <MiniStat label="Query time" value={`${data.latency_ms} ms`} detail="a SELECT 1 round trip" />
              <MiniStat label="Database size" value={bytes(data.database_size_bytes)} />
              <MiniStat label="App connection pool" value={`${number(data.pool.checked_out ?? 0)} in use`} detail={`pool size ${data.pool.size ?? '-'}, overflow ${data.pool.overflow ?? '-'}`} />
            </dl>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Card>
                <CardHeader title="Tables" description="Largest first (row counts are PostgreSQL estimates)" />
                <CardBody className="pt-2">
                  <SimpleTable
                    caption="Tables"
                    rows={data.tables}
                    getKey={(r) => r.name}
                    columns={[
                      { key: 'name', header: 'Table', render: (r) => <span className="font-mono text-xs text-ink">{r.name}</span> },
                      { key: 'rows', header: 'Rows', align: 'right', render: (r) => number(r.rows) },
                      { key: 'size_bytes', header: 'Size', align: 'right', render: (r) => bytes(r.size_bytes) },
                    ]}
                  />
                </CardBody>
              </Card>
              <div className="space-y-6">
                <Card>
                  <CardHeader title="Connections" description="Sessions open on this database" />
                  <CardBody className="pt-2">
                    <SimpleTable
                      caption="Connections by state"
                      rows={data.connections}
                      getKey={(r) => r.state}
                      columns={[
                        { key: 'state', header: 'State', render: (r) => <span className="capitalize">{r.state}</span> },
                        { key: 'count', header: 'Connections', align: 'right', render: (r) => number(r.count) },
                      ]}
                    />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Slowest queries" />
                  <CardBody className="pt-2">
                    {data.slow_queries == null ? (
                      <p className="text-sm text-muted">Query statistics (pg_stat_statements) aren&apos;t enabled on this database.</p>
                    ) : (
                      <SimpleTable
                        caption="Slowest queries"
                        rows={data.slow_queries}
                        getKey={(r, i) => i}
                        columns={[
                          { key: 'query', header: 'Query', render: (r) => <code className="line-clamp-2 break-all text-xs">{r.query}</code> },
                          { key: 'mean_ms', header: 'Avg', align: 'right', render: (r) => `${r.mean_ms} ms` },
                        ]}
                      />
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}
