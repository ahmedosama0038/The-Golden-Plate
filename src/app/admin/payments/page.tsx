'use client'

import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import TopBar from '@/components/admin/TopBar'
import { paymentSettingsApi, type PaymentMethod, type PaymentSettings } from '@/lib/posApi'
import { toast } from '@/lib/toast'
import { getErrorMessage } from '@/lib/errors'

export default function PaymentMethodsPage() {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<PaymentMethod[]>([])

  const { data, isLoading, isError, error } = useQuery<PaymentSettings>({
    queryKey: ['payment-settings'],
    queryFn: paymentSettingsApi.get,
  })

  useEffect(() => {
    if (data) setSelected(data.enabled)
  }, [data])

  const saveMutation = useMutation({
    mutationFn: () => paymentSettingsApi.update(selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-settings'] })
      queryClient.invalidateQueries({ queryKey: ['payment-methods'] })
      toast.success('تم تحديث طرق الدفع')
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, 'تعذر تحديث طرق الدفع'))
    },
  })

  const toggle = (m: PaymentMethod) =>
    setSelected((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]))

  const unchanged =
    !!data &&
    data.enabled.length === selected.length &&
    data.enabled.every((m) => selected.includes(m))

  return (
    <>
      <TopBar title="Payment Methods" subtitle="Choose which methods the cashier can use." />
      <div className="adm-content" style={{ maxWidth: '520px' }}>
        {isLoading && <p style={{ color: 'var(--adm-muted)' }}>Loading...</p>}

        {isError && (
          <div className="adm-empty">
            <i className="fa-solid fa-triangle-exclamation" />
            <p>{getErrorMessage(error, 'Could not load payment methods')}</p>
          </div>
        )}

        {data && (
          <div className="adm-table-wrap" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'grid', gap: '0.6rem', marginBottom: '1.2rem' }}>
              {data.available.map((m) => (
                <label
                  key={m}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer',
                    padding: '0.7rem', borderRadius: '8px', textTransform: 'capitalize',
                    border: `1px solid ${selected.includes(m) ? 'var(--adm-gold)' : 'var(--adm-border)'}`,
                  }}
                >
                  <input type="checkbox" checked={selected.includes(m)} onChange={() => toggle(m)} style={{ width: 'auto' }} />
                  {m}
                </label>
              ))}
            </div>

            {selected.length === 0 && (
              <p style={{ color: '#ef4444', fontSize: '0.8rem', marginBottom: '0.8rem' }}>
                Keep at least one method enabled.
              </p>
            )}

            <button
              className="adm-btn primary"
              disabled={selected.length === 0 || unchanged || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        )}
      </div>
    </>
  )
}