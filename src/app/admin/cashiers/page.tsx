'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import TopBar from '@/components/admin/TopBar'
import { userApi } from '@/lib/posApi'
import { toast } from '@/lib/toast'
import { getErrorMessage } from '@/lib/errors'

const inputStyle = {
  background: 'transparent',
  border: '1px solid var(--adm-border)',
  borderRadius: '6px',
  color: 'var(--adm-text)',
  padding: '0.6rem',
  outline: 'none',
  width: '100%',
} as const

export default function CashiersPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  const mismatch = confirm !== '' && password !== confirm
  const valid =
    name.trim() !== '' && /^\S+@\S+\.\S+$/.test(email.trim()) && password.length >= 8 && password === confirm

  const addMutation = useMutation({
    mutationFn: () =>
      userApi.addCashier({
        name: name.trim(),
        email: email.trim(),
        password,
        password_confirmation: confirm,
      }),
    onSuccess: () => {
      toast.success('تم إضافة الكاشير')
      setName('')
      setEmail('')
      setPassword('')
      setConfirm('')
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر إضافة الكاشير'))
    },
  })

  return (
    <>
      <TopBar title="Cashiers" subtitle="Create a new cashier account." />
      <div className="adm-content" style={{ maxWidth: '460px' }}>
        <div className="adm-table-wrap" style={{ padding: '1.5rem', display: 'grid', gap: '0.9rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--adm-muted)', marginBottom: '0.3rem' }}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--adm-muted)', marginBottom: '0.3rem' }}>Email</label>
            <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--adm-muted)', marginBottom: '0.3rem' }}>Password (8+ characters)</label>
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--adm-muted)', marginBottom: '0.3rem' }}>Confirm password</label>
            <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={inputStyle} />
            {mismatch && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>Passwords do not match.</span>}
          </div>

          <button className="adm-btn primary" disabled={!valid || addMutation.isPending} onClick={() => addMutation.mutate()}>
            {addMutation.isPending ? 'Adding...' : 'Add cashier'}
          </button>
        </div>
      </div>
    </>
  )
}