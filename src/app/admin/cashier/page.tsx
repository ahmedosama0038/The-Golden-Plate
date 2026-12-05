'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import TopBar from '@/components/admin/TopBar'
import { productApi, cashierApi, orderApi } from '@/lib/api'
import { pickLocalized } from '@/lib/localized'
import { toast } from '@/lib/toast'
import { getErrorMessage } from '@/lib/errors'
import type { ApiProduct } from '@/types'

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

// سجل الطلبات اللي الكاشير بعتها من الجهاز ده
interface SentOrder {
  id: number
  table: string
  total: number
  items: string[]
  time: string
  served?: boolean
}

const CURRENCY = 'ج.م'
const SENT_KEY = 'cashier_sent_orders'
const MAX_SENT = 20

type Tab = 'new' | 'sent'

const lineUnit = (l: Line) => l.price + l.extras.reduce((s, e) => s + e.price, 0)

export default function CashierPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('new')

  const [table, setTable] = useState('')
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [sizePick, setSizePick] = useState<Record<number, number>>({})
  // الإضافات المختارة لكل منتج (قبل الإضافة للطلب)، وحجم كل إضافة
  const [extrasSel, setExtrasSel] = useState<Record<number, number[]>>({})
  const [extraSizePick, setExtraSizePick] = useState<Record<number, number>>({})
  const [sent, setSent] = useState<SentOrder[]>([])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SENT_KEY)
      if (raw) setSent(JSON.parse(raw) as SentOrder[])
    } catch {}
  }, [])

  const saveSent = (list: SentOrder[]) => {
    setSent(list)
    try {
      localStorage.setItem(SENT_KEY, JSON.stringify(list))
    } catch {}
  }

  const { data: products = [], isLoading } = useQuery<ApiProduct[]>({
    queryKey: ['products'],
    queryFn: productApi.getActive,
  })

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

    // نفضّي اختيار الإضافات للمنتج ده
    setExtrasSel((prev) => ({ ...prev, [p.id]: [] }))
  }

  const changeQty = (key: string, delta: number) =>
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    )

  // تقدير للعرض بس، السعر الحقيقي من الباك (والباك هو اللي بيضرب الإضافة في الكمية)
  const estimate = lines.reduce((s, l) => s + lineUnit(l) * l.quantity, 0)

  const createMutation = useMutation({
    mutationFn: () =>
      cashierApi.createDineIn({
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

      if (Number.isFinite(id)) {
        const entry: SentOrder = {
          id,
          table: table.trim(),
          total,
          items: lines.map(
            (l) =>
              `${l.quantity}× ${l.name}${l.sizeLabel ? ` (${l.sizeLabel})` : ''}` +
              (l.extras.length > 0
                ? ` + ${l.extras.map((e) => e.name + (e.sizeLabel ? ` (${e.sizeLabel})` : '')).join(', ')}`
                : '')
          ),
          time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        }
        saveSent([entry, ...sent].slice(0, MAX_SENT))
      }

      toast.success(`تم تسجيل الطلب${Number.isFinite(id) ? ` #${id}` : ''}${total ? ` — ${total} ${CURRENCY}` : ''}`)
      setLines([])
      setNotes('')
      setTable('')
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] })
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر تسجيل الطلب'))
    },
  })

  // قفل الطلب (الكاشير مسموحله PATCH بالحالة completed)
  const serveMutation = useMutation({
    mutationFn: (id: number) => orderApi.updateStatus(id, 'completed'),
    onSuccess: (_res, id) => {
      saveSent(sent.map((o) => (o.id === id ? { ...o, served: true } : o)))
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] })
      toast.success('تم قفل الطلب')
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر قفل الطلب'))
    },
  })

  const canSubmit = table.trim() !== '' && lines.length > 0 && !createMutation.isPending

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

  return (
    <>
      <TopBar title="Cashier" subtitle="Create dine-in orders." />
      <div className="adm-content">

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.2rem' }}>
          {tabBtn('new', 'New order')}
          {tabBtn('sent', `Sent orders (${sent.length})`)}
        </div>

        {tab === 'new' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>

            <div className="adm-table-wrap" style={{ padding: '1rem' }}>
              <input
                type="text"
                placeholder="Search dishes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: '100%', marginBottom: '0.8rem', background: 'transparent', border: '1px solid var(--adm-border)', borderRadius: '6px', color: 'var(--adm-text)', padding: '0.6rem', outline: 'none' }}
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
                style={{ width: '100%', marginBottom: '0.8rem', background: 'transparent', border: '1px solid var(--adm-border)', borderRadius: '6px', color: 'var(--adm-text)', padding: '0.6rem', outline: 'none' }}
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
                style={{ width: '100%', marginTop: '0.8rem', background: 'transparent', border: '1px solid var(--adm-border)', borderRadius: '6px', color: 'var(--adm-text)', padding: '0.6rem', outline: 'none', resize: 'vertical', fontFamily: 'inherit' }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', margin: '0.8rem 0', fontWeight: 600 }}>
                <span>Estimate</span>
                <span>{estimate} {CURRENCY}</span>
              </div>
              <p style={{ fontSize: '0.72rem', color: 'var(--adm-muted)', marginBottom: '0.8rem' }}>
                The final total is calculated by the server.
              </p>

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

        {tab === 'sent' && (
          <>
            <p style={{ fontSize: '0.78rem', color: 'var(--adm-muted)', marginBottom: '1rem' }}>
              Orders sent from this device. The kitchen tracks their preparation status.
            </p>

            {sent.length === 0 ? (
              <div className="adm-empty">
                <i className="fa-solid fa-utensils" />
                <p>No orders sent yet.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
                {sent.map((o) => (
                  <div
                    key={o.id}
                    style={{ background: 'var(--adm-card)', border: '1px solid var(--adm-border)', borderRadius: '12px', padding: '1rem' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                      <strong style={{ color: 'var(--adm-gold)' }}>#{o.id}</strong>
                      <span style={{ fontSize: '0.75rem', color: 'var(--adm-muted)' }}>{o.time}</span>
                    </div>
                    <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>Table {o.table}</div>
                    <div style={{ fontSize: '0.85rem', marginBottom: '0.6rem' }}>
                      {o.items.map((it, i) => (
                        <div key={i}>{it}</div>
                      ))}
                    </div>
                    <div style={{ fontWeight: 700 }}>{o.total} {CURRENCY}</div>

                    {o.served ? (
                      <div style={{ marginTop: '0.6rem', color: '#22c55e', fontSize: '0.8rem' }}>
                        <i className="fa-solid fa-check-double" /> Served
                      </div>
                    ) : (
                      <button
                        className="adm-btn primary"
                        style={{ width: '100%', justifyContent: 'center', marginTop: '0.7rem' }}
                        disabled={serveMutation.isPending}
                        onClick={() =>
                          toast.confirm('Mark as served', `قفل الطلب #${o.id}؟`, () => serveMutation.mutate(o.id))
                        }
                      >
                        <i className="fa-solid fa-check-double" /> Served
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {sent.length > 0 && (
              <button className="adm-btn ghost" style={{ marginTop: '1rem' }} onClick={() => saveSent([])}>
                Clear list
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}