'use client'

import { useState, useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import TopBar from '@/components/admin/TopBar'
import { overviewApi, type DashboardOverview } from '@/lib/posApi'
import { getErrorMessage } from '@/lib/errors'

const CURRENCY = 'ج.م'
const money = (n: number) => `${n.toLocaleString('en-US')} ${CURRENCY}`

const typeLabel = (t: string) => (t === 'dine_in' ? 'dine-in' : t)

export default function DashboardPage() {
  // التاريخ بيتحط بعد الـ mount عشان ما يحصلش Hydration mismatch
  const [today, setToday] = useState('')
  useEffect(() => {
    setToday(
      new Date().toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      })
    )
  }, [])

  const { data, isLoading, isError, error } = useQuery<DashboardOverview>({
    queryKey: ['dashboard-overview'],
    queryFn: overviewApi.get,
    refetchInterval: 30_000,
  })

  const cards = data?.cards
  const recent = data?.recent_orders ?? []

  // ارتفاع الأعمدة نسبة لأعلى يوم
  const weekly = useMemo(() => {
    const days = data?.sales_last_7_days ?? []
    const max = Math.max(...days.map((d) => Number(d.total)), 1)
    return days.map((d) => ({
      key: d.date,
      label: d.day,
      amount: Number(d.total),
      height: Number(d.total) > 0 ? `${Math.max((Number(d.total) / max) * 100, 4)}%` : '2%',
    }))
  }, [data])

  const dash = (v: string) => (isLoading ? '…' : v)

  const STATS = [
    {
      label: 'Total Revenue',
      value: dash(money(cards?.total_revenue ?? 0)),
      change: `${cards?.completed_orders_count ?? 0} completed orders`,
      icon: 'fa-solid fa-sack-dollar',
    },
    {
      label: 'Total Orders',
      value: dash(String(cards?.total_orders_count ?? 0)),
      change: `${cards?.completed_orders_count ?? 0} completed`,
      icon: 'fa-solid fa-cart-shopping',
    },
    {
      label: 'Dishes Served',
      value: dash((cards?.dishes_served ?? 0).toLocaleString('en-US')),
      change: `from ${cards?.completed_orders_count ?? 0} orders`,
      icon: 'fa-solid fa-utensils',
    },
    {
      label: 'Customer Rating',
      value: dash(Number(cards?.average_rating ?? 0).toFixed(1)),
      change: `${cards?.reviews_count ?? 0} ${cards?.reviews_count === 1 ? 'review' : 'reviews'}`,
      icon: 'fa-solid fa-star',
    },
  ]

  return (
    <>
      <TopBar title="Dashboard Overview" subtitle={today} />

      <div className="adm-content">

        {isError && (
          <div className="adm-empty">
            <i className="fa-solid fa-triangle-exclamation" />
            <p>{getErrorMessage(error, 'Could not load the dashboard')}</p>
          </div>
        )}

        {/* 📊 1. الكاردات الإحصائية */}
        <div className="adm-stats-grid-v2">
          {STATS.map((stat) => (
            <div key={stat.label} className="adm-stat-card-v2">
              <div className="stat-card-header">
                <div className="stat-icon-box">
                  <i className={stat.icon} />
                </div>
              </div>
              <div className="stat-card-body">
                <p className="stat-value-v2">{stat.value}</p>
                <h3 className="stat-label-v2">{stat.label}</h3>
                <span className="stat-change-v2 up">{stat.change}</span>
              </div>
            </div>
          ))}
        </div>

        {/* 📈 2. مبيعات آخر 7 أيام */}
        <div className="adm-chart-section">
          <div className="chart-header-row">
            <h2>Sales — Last 7 Days</h2>
            <span style={{ color: 'var(--adm-muted)', fontSize: '0.8rem' }}>
              Completed orders only
            </span>
          </div>

          <div className="adm-bar-chart-container">
            <div className="bars-wrapper">
              {weekly.map((day) => (
                <div key={day.key} className="bar-column">
                  <div className="bar-tooltip">{money(day.amount)}</div>
                  <div className="bar-actual-fill" style={{ height: day.height }} />
                  <span className="bar-day-label">{day.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 📑 3. آخر الطلبات */}
        <div className="adm-dashboard-section-v2">
          <div className="section-header-row">
            <h2>Recent Orders</h2>
            <a href="/admin/orders" className="view-all-link">View All</a>
          </div>

          <div className="adm-table-wrap-v2">
            <table className="adm-table-v2">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Type</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((order) => (
                  <tr key={order.id} className="adm-table-row-v2">
                    <td className="order-id-cell">#{order.id}</td>
                    <td style={{ textTransform: 'capitalize' }}>{typeLabel(order.order_type)}</td>
                    <td className="customer-cell">
                      {order.customer?.name ??
                        (order.table_number ? `Table ${order.table_number}` : '—')}
                    </td>
                    <td className="items-cell">
                      {order.items.length > 0
                        ? order.items.map((i) => `${i.product_name} x${i.quantity}`).join(', ')
                        : '—'}
                    </td>
                    <td className="total-cell">{money(Number(order.total_price))}</td>
                    <td>
                      <span className={`adm-status-v2 ${order.status}`}>{order.status}</span>
                    </td>
                  </tr>
                ))}

                {!isLoading && !isError && recent.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '2rem' }}>
                      No orders yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </>
  )
}