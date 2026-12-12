import { api, type CreateDineInPayload } from '@/lib/api'
import type { ApiOrder } from '@/types'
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
    addExpense: (data: { title: string; amount: number; from_drawer: boolean; notes?: string }) =>
    api.post('/shifts/expenses', data),

  // أوردرات مفتوحة ومرحّلة من شيفتات قديمة (كل الأنواع)
  carryOver: async (): Promise<ApiOrder[]> => {
    const response = await api.get('/shifts/carry-over-orders')
    const list: unknown = response.data?.data
    return Array.isArray(list) ? (list as ApiOrder[]) : []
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

export const dineInApi = {
  getAll: async (status?: string): Promise<ApiOrder[]> => {
    const response = await api.get('/dashboard/dine-in', {
      params: status ? { status } : undefined,
    })
    const list: unknown = response.data?.data
    return Array.isArray(list) ? (list as ApiOrder[]) : []
  },
}
export interface PaymentSettings {
  available: PaymentMethod[]
  enabled: PaymentMethod[]
}

const toMethods = (v: unknown): PaymentMethod[] =>
  Array.isArray(v) ? ALL_PAYMENT_METHODS.filter((m) => v.includes(m)) : []

export const paymentSettingsApi = {
  get: async (): Promise<PaymentSettings> => {
    const response = await api.get('/settings/payment-methods')
    const d = response.data?.data
    return {
      available: toMethods(d?.available_methods),
      enabled: toMethods(d?.enabled_methods),
    }
  },
  update: (enabled: PaymentMethod[]) =>
    api.put('/settings/payment-methods', { enabled_payment_methods: enabled }),
}

export const userApi = {
  addCashier: (data: {
    name: string
    email: string
    password: string
    password_confirmation: string
  }) => api.post('/users/cashiers', data),
}

export interface DashboardOverview {
  cards: {
    total_revenue: number
    completed_orders_count: number
    total_orders_count: number
    reviews_count: number
    dishes_served: number
    average_rating: number
  }
  sales_last_7_days: { day: string; date: string; total: number }[]
  recent_orders: ApiOrder[]
}

export const overviewApi = {
  get: async (): Promise<DashboardOverview> => {
    const response = await api.get('/dashboard/overview')
    return response.data.data as DashboardOverview
  },
}