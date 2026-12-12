'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import TopBar from '@/components/admin/TopBar'
import { shiftApi, type ShiftSummary } from '@/lib/posApi'

const CURRENCY = 'ج.م'
const MAX_PROBE = 40

const money = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `${n} ${CURRENCY}`

// مفيش endpoint لقايمة الشيفتات، فبنجرّب الأرقام ونعرض اللي رد
async function loadShifts(): Promise<ShiftSummary[]> {
  const ids = Array.from({ length: MAX_PROBE }, (_, i) => i + 1)
  const results = await Promise.allSettled(ids.map((id) => shiftApi.summary(id)))
  return results
    .flatMap((r) =>
      r.status === 'fulfilled' && r.value && typeof r.value.shift_id === 'number'
        ? [r.value]
        : []
    )
    .sort((a, b) => b.shift_id - a.shift_id)
}

export default function ShiftsPage() {
  const queryClient = useQueryClient()

  const { data: shifts = [], isLoading, isFetching } = useQuery<ShiftSummary[]>({
    queryKey: ['admin-shifts-all'],
    queryFn: loadShifts,
    refetchInterval: 60_000,
  })

  return (
    <>
      <TopBar title="Shifts" subtitle="All shifts and their cash summaries." />
      <div className="adm-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--adm-muted)' }}>
            Shifts #1 to #{MAX_PROBE} (built from the summary endpoint).
          </span>
          <button
            className="adm-btn ghost"
            disabled={isFetching}
            onClick={() => queryClient.invalidateQueries({ queryKey: ['admin-shifts-all'] })}
          >
            {isFetching ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {isLoading && (
          <div className="adm-loading-state">
            <i className="fa-solid fa-spinner fa-spin" />
            <p>Loading shifts...</p>
          </div>
        )}

        {!isLoading && (
          <div className="adm-table-wrap" style={{ overflowX: 'auto' }}>
            <table style={{ minWidth: '820px' }}>
              <thead>
                <tr>
                  <th>Shift</th>
                  <th>Status</th>
                  <th>Opening</th>
                  <th>Orders</th>
                  <th>Sales</th>
                  <th>Cash / Card / Wallet / Instapay</th>
                  <th>Expenses</th>
                  <th>Expected</th>
                  <th>Closing</th>
                  <th>Difference</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((s) => {
                  const b = s.payment_breakdown
                  const diff = s.cash_difference
                  return (
                    <tr key={s.shift_id}>
                      <td style={{ color: 'var(--adm-gold)', fontWeight: 600 }}>#{s.shift_id}</td>
                      <td>
                        <span className={`adm-badge ${s.status === 'open' ? 'green' : 'gold'}`}>{s.status}</span>
                      </td>
                      <td>{money(s.opening_cash)}</td>
                      <td>{s.completed_orders_count}</td>
                      <td style={{ fontWeight: 600 }}>{money(s.total_completed_sales)}</td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--adm-muted)' }}>
                        {b.cash ?? 0} / {b.card ?? 0} / {b.wallet ?? 0} / {b.instapay ?? 0}
                      </td>
                      <td style={{ fontSize: '0.78rem' }}>
                        {s.drawer_cash_expenses} drawer
                        {s.non_drawer_expenses > 0 ? ` + ${s.non_drawer_expenses}` : ''}
                      </td>
                      <td>{money(s.expected_cash)}</td>
                      <td>{money(s.closing_cash)}</td>
                      <td
                        style={{
                          fontWeight: 700,
                          color: diff === null || diff === 0 ? undefined : diff < 0 ? '#ef4444' : '#22c55e',
                        }}
                      >
                        {money(diff)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {shifts.length === 0 && (
              <div className="adm-empty">
                <i className="fa-solid fa-clock" />
                <p>No shifts found.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}