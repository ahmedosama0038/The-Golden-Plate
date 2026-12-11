'use client'

import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import TopBar from '@/components/admin/TopBar'
import PaymentModal from '@/components/admin/PaymentModal'
import { productApi } from '@/lib/api'
import {
  posApi,
  shiftApi,
  dineInApi,
  paymentMethodApi,
  ALL_PAYMENT_METHODS,
  type PaymentMethod,
  type Shift,
  type ShiftSummary,
} from '@/lib/posApi'
import { pickLocalized } from '@/lib/localized'
import { toast } from '@/lib/toast'
import { getErrorMessage } from '@/lib/errors'
import type { ApiProduct, ApiOrder } from '@/types'

interface LineExtra {
  id: number
  sizeId: number | null
  name: string
  sizeLabel: string | null
  price: number
}

interface Line {
  key: string
  productId: number
  sizeId: number | null
  name: string
  sizeLabel: string | null
  price: number
  extras: LineExtra[]
  quantity: number
}

const CURRENCY = 'ج.م'
const ACTIVE = ['pending', 'preparing', 'ready'] as const

const STATUS_COLORS: Record<string, string> = {
  pending: 'yellow',
  preparing: 'blue',
  ready: 'green',
}

type Tab = 'new' | 'orders' | 'carry'

const lineUnit = (l: Line) => l.price + l.extras.reduce((s, e) => s + e.price, 0)

const inputStyle = {
  background: 'transparent',
  border: '1px solid var(--adm-border)',
  borderRadius: '6px',
  color: 'var(--adm-text)',
  padding: '0.6rem',
  outline: 'none',
} as const

const orderWhere = (o: ApiOrder) => {
  if (o.order_type === 'dine_in') return `Table ${o.table_number ?? '—'}`
  if (o.order_type === 'reservation') {
    return `Reservation · ${o.number_of_guests ?? '?'} guests · ${o.date_only ?? ''} ${o.time_only?.slice(0, 5) ?? ''}`
  }
  return `Delivery${o.customer?.name ? ` · ${o.customer.name}` : ''}`
}

function OrderCard({ o, onServe }: { o: ApiOrder; onServe: (o: ApiOrder) => void }) {
  const placed = new Date(o.created_at.replace(' ', 'T') + 'Z').toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div style={{ background: 'var(--adm-card)', border: '1px solid var(--adm-border)', borderRadius: '12px', padding: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
        <strong style={{ color: 'var(--adm-gold)' }}>#{o.id}</strong>
        <span className={`adm-badge ${STATUS_COLORS[o.status] ?? ''}`}>{o.status}</span>
      </div>
      <div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>{orderWhere(o)}</div>
      <div style={{ fontSize: '0.72rem', color: 'var(--adm-muted)', marginBottom: '0.6rem' }}>{placed}</div>

      <div style={{ fontSize: '0.85rem', marginBottom: '0.6rem' }}>
        {o.items.map((i) => (
          <div key={i.id}>
            {i.quantity}× {i.product_name}
            {i.size_name ? ` (${i.size_name})` : ''}
            {i.extras && i.extras.length > 0 && (
              <div style={{ fontSize: '0.72rem', color: 'var(--adm-muted)', paddingInlineStart: '0.8rem' }}>
                + {i.extras.map((e) => e.name + (e.size_name ? ` (${e.size_name})` : '')).join(', ')}
              </div>
            )}
          </div>
        ))}
      </div>

      {o.notes && (
        <div style={{ fontSize: '0.78rem', color: 'var(--adm-gold)', marginBottom: '0.6rem' }}>📝 {o.notes}</div>
      )}
      <div style={{ fontWeight: 700 }}>{o.total_price} {CURRENCY}</div>

      <button
        className="adm-btn primary"
        style={{ width: '100%', justifyContent: 'center', marginTop: '0.7rem' }}
        onClick={() => onServe(o)}
      >
        <i className="fa-solid fa-check-double" /> Served
      </button>
    </div>
  )
}

export default function CashierPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('new')

  const [table, setTable] = useState('')
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [sizePick, setSizePick] = useState<Record<number, number>>({})
  const [extrasSel, setExtrasSel] = useState<Record<number, number[]>>({})
  const [extraSizePick, setExtraSizePick] = useState<Record<number, number>>({})

  // الشيفت
  const [openingCash, setOpeningCash] = useState('')
  const [showClose, setShowClose] = useState(false)
  const [closingCash, setClosingCash] = useState('')
  const [closedSummary, setClosedSummary] = useState<ShiftSummary | null>(null)

  // المصروفات
  const [showExpense, setShowExpense] = useState(false)
  const [expTitle, setExpTitle] = useState('')
  const [expAmount, setExpAmount] = useState('')
  const [expFromDrawer, setExpFromDrawer] = useState(true)
  const [expNotes, setExpNotes] = useState('')

  // قفل طلب
  const [payFor, setPayFor] = useState<ApiOrder | null>(null)

  const { data: products = [], isLoading } = useQuery<ApiProduct[]>({
    queryKey: ['products'],
    queryFn: productApi.getActive,
  })

  const shiftQuery = useQuery<Shift | null>({
    queryKey: ['shift-current'],
    queryFn: shiftApi.current,
  })
  const shift = shiftQuery.data ?? null
  const noShift = shiftQuery.isSuccess && !shift

  const { data: payMethods = ALL_PAYMENT_METHODS } = useQuery<PaymentMethod[]>({
    queryKey: ['payment-methods'],
    queryFn: paymentMethodApi.getEnabled,
  })

  const ordersQuery = useQuery<ApiOrder[]>({
    queryKey: ['cashier-dine-in'],
    queryFn: () => dineInApi.getAll(),
    refetchInterval: 15_000,
  })

  const carryQuery = useQuery<ApiOrder[]>({
    queryKey: ['cashier-carry-over'],
    queryFn: shiftApi.carryOver,
    refetchInterval: 30_000,
  })
  const carryOrders = useMemo(
    () => [...(carryQuery.data ?? [])].sort((a, b) => a.id - b.id),
    [carryQuery.data]
  )

  const activeOrders = useMemo(
    () =>
      (ordersQuery.data ?? [])
        .filter((o) => (ACTIVE as readonly string[]).includes(o.status))
        .sort((a, b) => a.id - b.id),
    [ordersQuery.data]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products
      .filter((p) => p.is_active !== false)
      .filter((p) => !q || pickLocalized(p, 'name', 'en').toLowerCase().includes(q))
  }, [products, search])

  const toggleExtra = (productId: number, extraId: number) =>
    setExtrasSel((prev) => {
      const cur = prev[productId] ?? []
      return {
        ...prev,
        [productId]: cur.includes(extraId) ? cur.filter((x) => x !== extraId) : [...cur, extraId],
      }
    })

  const addProduct = (p: ApiProduct) => {
    const name = pickLocalized(p, 'name', 'en')
    const hasSizes = (p.sizes ?? []).length > 0
    const size = hasSizes
      ? p.sizes.find((s) => s.id === (sizePick[p.id] ?? p.sizes[0].id)) ?? p.sizes[0]
      : null

    const chosen = extrasSel[p.id] ?? []
    const extras: LineExtra[] = (p.extras ?? [])
      .filter((e) => chosen.includes(e.id))
      .map((e) => {
        const sizes = e.sizes ?? []
        const sz =
          sizes.length > 0
            ? sizes.find((s) => s.id === extraSizePick[e.id]) ?? sizes[0]
            : null
        return {
          id: e.id,
          sizeId: sz?.id ?? null,
          name: pickLocalized(e, 'name', 'en'),
          sizeLabel: sz?.size_name ?? null,
          price: sz ? Number(sz.price) : Number(e.base_price ?? 0),
        }
      })

    const key = `${p.id}:${size?.id ?? 'n'}:${extras.map((e) => `${e.id}-${e.sizeId ?? 'n'}`).join(',')}`

    setLines((prev) => {
      const existing = prev.find((l) => l.key === key)
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l))
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          sizeId: size?.id ?? null,
          name,
          sizeLabel: size?.size_name ?? null,
          price: size ? Number(size.price) : Number(p.base_price ?? 0),
          extras,
          quantity: 1,
        },
      ]
    })

    setExtrasSel((prev) => ({ ...prev, [p.id]: [] }))
  }

  const changeQty = (key: string, delta: number) =>
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    )

  // تقدير للعرض بس، السعر الحقيقي من الباك
  const estimate = lines.reduce((s, l) => s + lineUnit(l) * l.quantity, 0)

  const refreshOrders = () => {
    queryClient.invalidateQueries({ queryKey: ['cashier-dine-in'] })
    queryClient.invalidateQueries({ queryKey: ['cashier-carry-over'] })
    queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      posApi.createDineIn({
        customer_id: null,
        order_type: 'dine_in',
        table_number: table.trim(),
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({
          product_id: l.productId,
          size_id: l.sizeId,
          quantity: l.quantity,
          ...(l.extras.length > 0
            ? { extras: l.extras.map((e) => ({ id: e.id, size_id: e.sizeId })) }
            : {}),
        })),
      }),
    onSuccess: (res) => {
      const id = Number(res?.data?.id)
      const total = Number(res?.data?.total_price ?? 0)
      toast.success(`تم تسجيل الطلب${Number.isFinite(id) ? ` #${id}` : ''}${total ? ` — ${total} ${CURRENCY}` : ''}`)
      setLines([])
      setNotes('')
      setTable('')
      refreshOrders()
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر تسجيل الطلب'))
    },
  })

  // ── الشيفت ──
  const openShiftMutation = useMutation({
    mutationFn: () => shiftApi.open(Number(openingCash)),
    onSuccess: () => {
      toast.success('تم فتح الشيفت')
      setOpeningCash('')
      setClosedSummary(null)
      queryClient.invalidateQueries({ queryKey: ['shift-current'] })
      queryClient.invalidateQueries({ queryKey: ['cashier-carry-over'] })
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر فتح الشيفت'))
    },
  })

  const closeShiftMutation = useMutation({
    mutationFn: async () => {
      if (!shift) throw new Error('مفيش شيفت مفتوح')
      await shiftApi.close(shift.id, Number(closingCash))
      try {
        return await shiftApi.summary(shift.id)
      } catch {
        return null
      }
    },
    onSuccess: (summary) => {
      toast.success('تم قفل الشيفت')
      setClosedSummary(summary)
      setShowClose(false)
      setClosingCash('')
      queryClient.invalidateQueries({ queryKey: ['shift-current'] })
      queryClient.invalidateQueries({ queryKey: ['cashier-carry-over'] })
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر قفل الشيفت'))
    },
  })

  // ── مصروف على الشيفت ──
  const expenseMutation = useMutation({
    mutationFn: () =>
      shiftApi.addExpense({
        title: expTitle.trim(),
        amount: Number(expAmount),
        from_drawer: expFromDrawer,
        notes: expNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('تم تسجيل المصروف')
      setExpTitle('')
      setExpAmount('')
      setExpNotes('')
      setExpFromDrawer(true)
      setShowExpense(false)
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر تسجيل المصروف'))
    },
  })

  const expenseValid = expTitle.trim() !== '' && Number(expAmount) > 0

  // ── قفل طلب (Served) ──
  const completeMutation = useMutation({
    mutationFn: ({ id, method }: { id: number; method: PaymentMethod }) =>
      posApi.complete(id, method),
    onSuccess: (_res, { id }) => {
      refreshOrders()
      toast.success(`تم قفل الطلب #${id}`)
      setPayFor(null)
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر قفل الطلب'))
    },
  })

  const canSubmit =
    table.trim() !== '' && lines.length > 0 && !createMutation.isPending && !noShift

  const tabBtn = (key: Tab, label: string) => (
    <button
      key={key}
      onClick={() => setTab(key)}
      className="adm-btn ghost"
      style={{
        borderColor: tab === key ? 'var(--adm-gold)' : undefined,
        color: tab === key ? 'var(--adm-gold)' : undefined,
      }}
    >
      {label}
    </button>
  )

  const money = (n: number | null | undefined) =>
    n === null || n === undefined ? '—' : `${n} ${CURRENCY}`

  return (
    <>
      <TopBar title="Cashier" subtitle="Create dine-in orders." />
      <div className="adm-content">

        {/* ── الشيفت ── */}
        <div className="adm-table-wrap" style={{ padding: '1rem', marginBottom: '1.2rem' }}>
          {shiftQuery.isLoading && (
            <p style={{ color: 'var(--adm-muted)', fontSize: '0.85rem' }}>Checking shift...</p>
          )}

          {shiftQuery.isError && (
            <p style={{ color: '#ef4444', fontSize: '0.82rem' }}>
              {getErrorMessage(shiftQuery.error, 'Could not check the current shift')}
            </p>
          )}

          {noShift && (
            <div>
              <div style={{ fontWeight: 600, marginBottom: '0.6rem', color: 'var(--adm-gold)' }}>
                No open shift. Open one to start taking orders.
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="number"
                  min={0}
                  placeholder="Opening cash"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  style={{ ...inputStyle, width: '180px' }}
                />
                <button
                  className="adm-btn primary"
                  disabled={
                    openShiftMutation.isPending ||
                    openingCash.trim() === '' ||
                    !(Number(openingCash) >= 0)
                  }
                  onClick={() => openShiftMutation.mutate()}
                >
                  {openShiftMutation.isPending ? 'Opening...' : 'Open shift'}
                </button>
              </div>
            </div>
          )}

          {shift && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.8rem', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '0.85rem' }}>
                  <strong style={{ color: '#22c55e' }}>Shift #{shift.id} open</strong>
                  <span style={{ color: 'var(--adm-muted)' }}>
                    {' '}
                    since{' '}
                    {new Date(shift.opened_at).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · opening {Number(shift.opening_cash)} {CURRENCY}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    className="adm-btn ghost"
                    onClick={() => {
                      setShowExpense((v) => !v)
                      setShowClose(false)
                    }}
                  >
                    Add expense
                  </button>
                  <button
                    className="adm-btn ghost"
                    onClick={() => {
                      setShowClose((v) => !v)
                      setShowExpense(false)
                    }}
                  >
                    Close shift
                  </button>
                </div>
              </div>

              {showExpense && (
                <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.8rem', maxWidth: '420px' }}>
                  <input
                    type="text"
                    placeholder="What was it for? (e.g. packaging)"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    style={inputStyle}
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Amount"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    style={inputStyle}
                  />
                  <input
                    type="text"
                    placeholder="Notes (optional)"
                    value={expNotes}
                    onChange={(e) => setExpNotes(e.target.value)}
                    style={inputStyle}
                  />
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={expFromDrawer}
                      onChange={(e) => setExpFromDrawer(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    Paid from the cash drawer
                  </label>
                  <button
                    className="adm-btn primary"
                    disabled={!expenseValid || expenseMutation.isPending}
                    onClick={() => expenseMutation.mutate()}
                  >
                    {expenseMutation.isPending ? 'Saving...' : 'Save expense'}
                  </button>
                </div>
              )}

              {showClose && (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.8rem' }}>
                  <input
                    type="number"
                    min={0}
                    placeholder="Cash in drawer (closing cash)"
                    value={closingCash}
                    onChange={(e) => setClosingCash(e.target.value)}
                    style={{ ...inputStyle, width: '240px' }}
                  />
                  <button
                    className="adm-btn primary"
                    disabled={
                      closeShiftMutation.isPending ||
                      closingCash.trim() === '' ||
                      !(Number(closingCash) >= 0)
                    }
                    onClick={() => closeShiftMutation.mutate()}
                  >
                    {closeShiftMutation.isPending ? 'Closing...' : 'Confirm close'}
                  </button>
                </div>
              )}
            </div>
          )}

          {closedSummary && (
            <div style={{ marginTop: '0.8rem', fontSize: '0.82rem', borderTop: '1px solid var(--adm-border)', paddingTop: '0.8rem' }}>
              <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>
                Shift #{closedSummary.shift_id} closed
              </div>
              <div>Completed orders: {closedSummary.completed_orders_count}</div>
              <div>Total sales: {money(closedSummary.total_completed_sales)}</div>
              {Object.entries(closedSummary.payment_breakdown).map(([m, v]) => (
                <div key={m} style={{ color: 'var(--adm-muted)', paddingInlineStart: '0.8rem' }}>
                  {m}: {money(v)}
                </div>
              ))}
              <div>Drawer expenses: {money(closedSummary.drawer_cash_expenses)}</div>
              <div>Other expenses: {money(closedSummary.non_drawer_expenses)}</div>
              <div>Expected cash: {money(closedSummary.expected_cash)}</div>
              <div>Closing cash: {money(closedSummary.closing_cash)}</div>
              <div style={{ fontWeight: 600 }}>Difference: {money(closedSummary.cash_difference)}</div>
              <button
                className="adm-btn ghost"
                style={{ marginTop: '0.6rem' }}
                onClick={() => setClosedSummary(null)}
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.2rem', flexWrap: 'wrap' }}>
          {tabBtn('new', 'New order')}
          {tabBtn('orders', `Orders (${activeOrders.length})`)}
          {tabBtn('carry', `Carry-over (${carryOrders.length})`)}
        </div>

        {tab === 'new' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>

            <div className="adm-table-wrap" style={{ padding: '1rem' }}>
              <input
                type="text"
                placeholder="Search dishes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ ...inputStyle, width: '100%', marginBottom: '0.8rem' }}
              />

              {isLoading && <p style={{ color: 'var(--adm-muted)' }}>Loading...</p>}

              {filtered.map((p) => {
                const hasSizes = (p.sizes ?? []).length > 0
                const productExtras = (p.extras ?? []).filter((e) => e.is_active !== false)
                const chosen = extrasSel[p.id] ?? []

                return (
                  <div key={p.id} style={{ padding: '0.6rem 0', borderBottom: '1px solid var(--adm-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{pickLocalized(p, 'name', 'en')}</div>
                        {!hasSizes && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-muted)' }}>
                            {p.base_price} {CURRENCY}
                          </div>
                        )}
                      </div>

                      {hasSizes && (
                        <select
                          value={sizePick[p.id] ?? p.sizes[0].id}
                          onChange={(e) => setSizePick({ ...sizePick, [p.id]: Number(e.target.value) })}
                          style={{ background: 'var(--adm-bg)', border: '1px solid var(--adm-border)', borderRadius: '6px', color: 'var(--adm-text)', padding: '0.35rem' }}
                        >
                          {p.sizes.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.size_name} — {s.price}
                            </option>
                          ))}
                        </select>
                      )}

                      <button className="adm-btn primary" onClick={() => addProduct(p)}>
                        <i className="fa-solid fa-plus" />
                      </button>
                    </div>

                    {productExtras.length > 0 && (
                      <div style={{ marginTop: '0.5rem', paddingInlineStart: '0.4rem' }}>
                        {productExtras.map((e) => {
                          const esizes = e.sizes ?? []
                          const checked = chosen.includes(e.id)
                          return (
                            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', marginBottom: '0.25rem' }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', flex: 1 }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleExtra(p.id, e.id)}
                                  style={{ width: 'auto' }}
                                />
                                <span>+ {pickLocalized(e, 'name', 'en')}</span>
                                {esizes.length === 0 && (
                                  <span style={{ color: 'var(--adm-muted)' }}>({e.base_price})</span>
                                )}
                              </label>
                              {esizes.length > 0 && (
                                <select
                                  value={extraSizePick[e.id] ?? esizes[0].id}
                                  onChange={(ev) => setExtraSizePick({ ...extraSizePick, [e.id]: Number(ev.target.value) })}
                                  style={{ background: 'var(--adm-bg)', border: '1px solid var(--adm-border)', borderRadius: '6px', color: 'var(--adm-text)', padding: '0.2rem' }}
                                >
                                  {esizes.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.size_name} — {s.price}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}

              {!isLoading && filtered.length === 0 && (
                <p style={{ color: 'var(--adm-muted)' }}>No dishes found.</p>
              )}
            </div>

            <div className="adm-table-wrap" style={{ padding: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--adm-muted)', marginBottom: '0.3rem' }}>
                Table number *
              </label>
              <input
                type="text"
                placeholder="T-03"
                value={table}
                onChange={(e) => setTable(e.target.value)}
                style={{ ...inputStyle, width: '100%', marginBottom: '0.8rem' }}
              />

              {lines.length === 0 ? (
                <p style={{ color: 'var(--adm-muted)', fontSize: '0.85rem' }}>No items yet.</p>
              ) : (
                lines.map((l) => (
                  <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0', borderBottom: '1px solid var(--adm-border)' }}>
                    <div style={{ flex: 1, minWidth: 0, fontSize: '0.85rem' }}>
                      {l.name}
                      {l.sizeLabel ? ` (${l.sizeLabel})` : ''}
                      {l.extras.length > 0 && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--adm-muted)' }}>
                          + {l.extras.map((e) => e.name + (e.sizeLabel ? ` (${e.sizeLabel})` : '')).join(', ')}
                        </div>
                      )}
                    </div>
                    <button className="adm-btn ghost" onClick={() => changeQty(l.key, -1)}>−</button>
                    <strong>{l.quantity}</strong>
                    <button className="adm-btn ghost" onClick={() => changeQty(l.key, 1)}>+</button>
                  </div>
                ))
              )}

              <textarea
                rows={2}
                placeholder="Notes (e.g. no onions)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ ...inputStyle, width: '100%', marginTop: '0.8rem', resize: 'vertical', fontFamily: 'inherit' }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', margin: '0.8rem 0', fontWeight: 600 }}>
                <span>Estimate</span>
                <span>{estimate} {CURRENCY}</span>
              </div>
              <p style={{ fontSize: '0.72rem', color: 'var(--adm-muted)', marginBottom: '0.8rem' }}>
                The final total is calculated by the server.
              </p>

              {noShift && (
                <p style={{ fontSize: '0.78rem', color: 'var(--adm-gold)', marginBottom: '0.6rem' }}>
                  Open a shift first to send orders.
                </p>
              )}

              <button
                className="adm-btn primary"
                style={{ width: '100%', justifyContent: 'center', padding: '0.8rem', opacity: canSubmit ? 1 : 0.5, cursor: canSubmit ? 'pointer' : 'not-allowed' }}
                disabled={!canSubmit}
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? 'Sending...' : 'Send to kitchen'}
              </button>
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <>
            <p style={{ fontSize: '0.78rem', color: 'var(--adm-muted)', marginBottom: '1rem' }}>
              Active dine-in orders, refreshed every 15 seconds. Close an order once it is served and paid.
            </p>

            {ordersQuery.isLoading && <p style={{ color: 'var(--adm-muted)' }}>Loading orders...</p>}

            {ordersQuery.isError && (
              <div className="adm-empty">
                <i className="fa-solid fa-triangle-exclamation" />
                <p>{getErrorMessage(ordersQuery.error, 'Could not load orders')}</p>
              </div>
            )}

            {ordersQuery.isSuccess && activeOrders.length === 0 && (
              <div className="adm-empty">
                <i className="fa-solid fa-utensils" />
                <p>No active orders.</p>
              </div>
            )}

            {activeOrders.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
                {activeOrders.map((o) => (
                  <OrderCard key={o.id} o={o} onServe={setPayFor} />
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'carry' && (
          <>
            <p style={{ fontSize: '0.78rem', color: 'var(--adm-muted)', marginBottom: '1rem' }}>
              Open orders carried over from earlier shifts (all types). Dine-in orders also appear in the Orders tab.
            </p>

            {carryQuery.isLoading && <p style={{ color: 'var(--adm-muted)' }}>Loading...</p>}

            {carryQuery.isError && (
              <div className="adm-empty">
                <i className="fa-solid fa-triangle-exclamation" />
                <p>{getErrorMessage(carryQuery.error, 'Could not load carried-over orders')}</p>
              </div>
            )}

            {carryQuery.isSuccess && carryOrders.length === 0 && (
              <div className="adm-empty">
                <i className="fa-solid fa-check" />
                <p>Nothing carried over.</p>
              </div>
            )}

            {carryOrders.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
                {carryOrders.map((o) => (
                  <OrderCard key={o.id} o={o} onServe={setPayFor} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {payFor && (
        <PaymentModal
          key={payFor.id}
          orderId={payFor.id}
          total={payFor.total_price}
          methods={payMethods}
          pending={completeMutation.isPending}
          onClose={() => setPayFor(null)}
          onConfirm={(method) => completeMutation.mutate({ id: payFor.id, method })}
        />
      )}
    </>
  )
}