import { api, type CreateDineInPayload } from '@/lib/api'

export type PaymentMethod = 'cash' | 'card' | 'wallet' | 'instapay'

export const ALL_PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'wallet', 'instapay']

export interface Shift {
  id: number
  cashier_id: number
  opening_cash: string | number
  closing_cash: string | number | null
  status: string
  opened_at: string
  notes: string | null
}

export interface ShiftSummary {
  shift_id: number
  status: string
  opening_cash: number
  completed_orders_count: number
  payment_breakdown: Partial<Record<PaymentMethod, number>>
  non_cash_sales: number
  total_completed_sales: number
  drawer_cash_expenses: number
  non_drawer_expenses: number
  expected_cash: number | null
  closing_cash: number | null
  cash_difference: number | null
}

// طلب صالة من الكاشير: مربوط بالشيفت المفتوح
export const posApi = {
  createDineIn: async (payload: CreateDineInPayload) => {
    const response = await api.post('/pos/orders', payload)
    return response.data
  },

  // قفل الطلب: payment_method إجباري مع completed
  complete: (id: string | number, paymentMethod: PaymentMethod) =>
    api.patch(`/orders/${Number(id)}/status`, {
      status: 'completed',
      payment_method: paymentMethod,
    }),
}

export const shiftApi = {
  current: async (): Promise<Shift | null> => {
    const response = await api.get('/shifts/current')
    return (response.data?.data?.shift as Shift | null | undefined) ?? null
  },

  open: (openingCash: number) =>
    api.post('/shifts/open', { opening_cash: openingCash }),

  close: (id: number, closingCash: number) =>
    api.post(`/shifts/${id}/close`, { closing_cash: closingCash }),

  summary: async (id: number): Promise<ShiftSummary> => {
    const response = await api.get(`/shifts/${id}/summary`)
    return response.data.data as ShiftSummary
  },
}

export const paymentMethodApi = {
  // الطرق المفعّلة من الأدمن، ولو الطلب فشل نرجع للكل والباك هو اللي بيتحقق
  getEnabled: async (): Promise<PaymentMethod[]> => {
    try {
      const response = await api.get('/settings/payment-methods')
      const list: unknown = response.data?.data?.enabled_methods
      if (!Array.isArray(list)) return ALL_PAYMENT_METHODS
      const valid = ALL_PAYMENT_METHODS.filter((m) => list.includes(m))
      return valid.length > 0 ? valid : ALL_PAYMENT_METHODS
    } catch {
      return ALL_PAYMENT_METHODS
    }
  },
}