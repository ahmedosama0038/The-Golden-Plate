'use client'

import { useState } from 'react'
import type { PaymentMethod } from '@/lib/posApi'

interface Props {
  orderId: number
  total: number
  methods: PaymentMethod[]
  pending: boolean
  onClose: () => void
  onConfirm: (method: PaymentMethod) => void
}

export default function PaymentModal({ orderId, total, methods, pending, onClose, onConfirm }: Props) {
  const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? 'cash')

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div style={{ background: 'var(--adm-card)', border: '1px solid var(--adm-border)', borderRadius: '12px', padding: '1.5rem', width: '100%', maxWidth: '340px' }}>
        <h3 style={{ marginBottom: '0.4rem', color: 'var(--adm-gold)' }}>Close order #{orderId}</h3>
        <p style={{ fontSize: '0.85rem', marginBottom: '1rem' }}>
          Total: <strong>{total} ج.م</strong>
        </p>

        <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '1.2rem' }}>
          {methods.map((m) => (
            <label
              key={m}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer',
                padding: '0.6rem', borderRadius: '8px', textTransform: 'capitalize',
                border: `1px solid ${method === m ? 'var(--adm-gold)' : 'var(--adm-border)'}`,
              }}
            >
              <input type="radio" name="payment-method" checked={method === m} onChange={() => setMethod(m)} style={{ width: 'auto' }} />
              {m}
            </label>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
          <button className="adm-btn ghost" onClick={onClose}>Cancel</button>
          <button className="adm-btn primary" disabled={pending} onClick={() => onConfirm(method)}>
            {pending ? 'Closing...' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  )
}