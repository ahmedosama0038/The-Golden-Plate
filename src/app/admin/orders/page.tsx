// ============================================================
//  admin/orders/page.tsx — طلبات الدليفري والصالة (من باك )
// ============================================================
"use client";
import { getErrorMessage } from "@/lib/errors";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import TopBar from "@/components/admin/TopBar";
import { orderApi } from "@/lib/api";
import {
  posApi,
  paymentMethodApi,
  ALL_PAYMENT_METHODS,
  type PaymentMethod,
} from "@/lib/posApi";
import { toast } from "@/lib/toast";
import { openCustomerWhatsApp } from "@/lib/adminWhatsApp";
import type { ApiOrder, ApiOrderStatus } from "@/types";

const CURRENCY = "ج.م";
const STATUS_COLORS: Record<ApiOrderStatus, string> = {
  pending: "yellow",
  preparing: "blue",
  ready: "blue",
  delivered: "green",
  completed: "gold",
  cancelled: "red",
};

const STATUSES: ApiOrderStatus[] = [
  "pending",
  "preparing",
  "ready",
  "delivered",
  "completed",
  "cancelled",
];
const ALL_FILTERS: ("all" | ApiOrderStatus)[] = ["all", ...STATUSES];

const formatTime = (s: string) =>
  new Date(s.replace(" ", "T") + "Z").toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | ApiOrderStatus>("all");

  // قفل الطلب (completed) محتاج طريقة دفع
  const [payFor, setPayFor] = useState<ApiOrder | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("cash");

  const {
    data: orders = [],
    isLoading,
    isError,
    error,
  } = useQuery<ApiOrder[]>({
    queryKey: ["admin-orders"],
    queryFn: orderApi.getAll,
    refetchInterval: 30_000,
  });

  const { data: payMethods = ALL_PAYMENT_METHODS } = useQuery<PaymentMethod[]>({
    queryKey: ["payment-methods"],
    queryFn: paymentMethodApi.getEnabled,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ApiOrderStatus }) =>
      orderApi.updateStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      toast.success("تم تحديث الحالة");
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "تعذر تحديث الحالة"));
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, method }: { id: number; method: PaymentMethod }) =>
      posApi.complete(id, method),
    onSuccess: (_res, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["kitchen-orders"] });
      toast.success(`تم قفل الطلب #${id}`);
      setPayFor(null);
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "تعذر قفل الطلب"));
    },
  });

  const handleStatusChange = (order: ApiOrder, status: ApiOrderStatus) => {
    if (status === order.status) return;

    if (status === "completed") {
      setPayMethod(payMethods[0] ?? "cash");
      setPayFor(order);
      return;
    }

    if (status === "cancelled") {
      toast.confirm("Cancel Order", `إلغاء الطلب #${order.id}؟`, () =>
        statusMutation.mutate({ id: order.id, status }),
      );
      return;
    }
    statusMutation.mutate({ id: order.id, status });
  };

  // دليفري وصالة (الحجوزات ليها صفحتها)
  const visibleOrders = orders
    .filter((o) => o.order_type !== "reservation")
    .sort((a, b) => b.id - a.id);

  const filtered = visibleOrders.filter(
    (o) => filter === "all" || o.status === filter,
  );

  return (
    <>
      <TopBar title="Orders" />
      <div className="adm-content">
        {/* Filter Tabs */}
        <div
          style={{
            display: "flex",
            gap: "0.4rem",
            marginBottom: "1.2rem",
            flexWrap: "wrap",
          }}
        >
          {ALL_FILTERS.map((s) => {
            const count =
              s === "all"
                ? visibleOrders.length
                : visibleOrders.filter((o) => o.status === s).length;
            return (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className="adm-btn ghost"
                style={{
                  fontSize: "0.72rem",
                  borderColor: filter === s ? "var(--adm-gold)" : undefined,
                  color: filter === s ? "var(--adm-gold)" : undefined,
                  textTransform: "capitalize",
                }}
              >
                {s} ({count})
              </button>
            );
          })}
        </div>

        {isLoading && (
          <div className="adm-loading-state">
            <i className="fa-solid fa-spinner fa-spin" />
            <p>Loading orders...</p>
          </div>
        )}

        {isError && (
          <div className="adm-empty">
            <i className="fa-solid fa-triangle-exclamation" />
            <p>{getErrorMessage(error, "Could not load orders")}</p>
          </div>
        )}

        {!isLoading && !isError && (
          <div className="adm-table-wrap">
            <div className="adm-table-header">
              <div className="adm-table-title">
                Orders{" "}
                <span
                  style={{
                    color: "var(--adm-muted)",
                    fontSize: "0.8rem",
                    fontFamily: "Montserrat",
                  }}
                >
                  ({filtered.length})
                </span>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Address</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr key={order.id}>
                    <td style={{ color: "var(--adm-gold)", fontWeight: 600 }}>
                      #{order.id}
                      <div
                        style={{
                          fontSize: "0.68rem",
                          color: "var(--adm-muted)",
                          fontWeight: 400,
                        }}
                      >
                        {order.order_type === "dine_in" ? "dine-in" : "delivery"}
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {order.customer?.name ??
                        (order.table_number ? `Table ${order.table_number}` : "—")}
                    </td>
                    <td style={{ color: "var(--adm-muted)" }}>
                      {order.customer?.phone ?? "—"}
                    </td>
                    <td
                      style={{ color: "var(--adm-muted)", maxWidth: "180px" }}
                    >
                      {order.address ?? "—"}
                    </td>
                    <td
                      style={{ color: "var(--adm-muted)", maxWidth: "240px" }}
                    >
                      {order.items.map((i) => (
                        <div key={i.id}>
                          {i.product_name}
                          {i.size_name ? ` (${i.size_name})` : ""} x{i.quantity}
                          {i.extras && i.extras.length > 0 && (
                            <div
                              style={{
                                fontSize: "0.72rem",
                                opacity: 0.8,
                                paddingInlineStart: "0.6rem",
                              }}
                            >
                              +{" "}
                              {i.extras
                                .map(
                                  (e) =>
                                    e.name +
                                    (e.size_name ? ` (${e.size_name})` : ""),
                                )
                                .join(", ")}
                            </div>
                          )}
                        </div>
                      ))}
                      {order.notes && (
                        <div
                          style={{
                            fontSize: "0.72rem",
                            marginTop: "0.3rem",
                            opacity: 0.8,
                          }}
                        >
                          📝 {order.notes}
                        </div>
                      )}
                    </td>
                    <td style={{ fontWeight: 700 }}>
                      {order.total_price} {CURRENCY}
                    </td>
                    <td>
                      <span
                        className={`adm-badge ${STATUS_COLORS[order.status]}`}
                      >
                        {order.status}
                      </span>
                      <select
                        value={order.status}
                        disabled={
                          statusMutation.isPending || completeMutation.isPending
                        }
                        onChange={(e) =>
                          handleStatusChange(
                            order,
                            e.target.value as ApiOrderStatus,
                          )
                        }
                        style={{
                          display: "block",
                          marginTop: "0.4rem",
                          background: "var(--adm-bg)",
                          border: "1px solid var(--adm-border)",
                          borderRadius: "6px",
                          color: "var(--adm-text)",
                          padding: "0.25rem 0.4rem",
                          fontSize: "0.72rem",
                        }}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      {order.customer && (
                        <button
                          type="button"
                          onClick={() => openCustomerWhatsApp(order)}
                          style={{
                            display: "block",
                            marginTop: "0.4rem",
                            background: "#25D366",
                            color: "#000",
                            border: "none",
                            borderRadius: "6px",
                            padding: "0.3rem 0.6rem",
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          <i className="fa-brands fa-whatsapp" /> WhatsApp
                        </button>
                      )}
                    </td>
                    <td
                      style={{ color: "var(--adm-muted)", fontSize: "0.75rem" }}
                    >
                      {formatTime(order.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filtered.length === 0 && (
              <div className="adm-empty">
                <i className="fa-solid fa-bag-shopping" />
                <p>No orders found.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* اختيار طريقة الدفع عند القفل */}
      {payFor && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => e.target === e.currentTarget && setPayFor(null)}
        >
          <div
            style={{
              background: "var(--adm-card)",
              border: "1px solid var(--adm-border)",
              borderRadius: "12px",
              padding: "1.5rem",
              width: "100%",
              maxWidth: "340px",
            }}
          >
            <h3 style={{ marginBottom: "0.4rem", color: "var(--adm-gold)" }}>
              Close order #{payFor.id}
            </h3>
            <p style={{ fontSize: "0.85rem", marginBottom: "1rem" }}>
              Total:{" "}
              <strong>
                {payFor.total_price} {CURRENCY}
              </strong>
            </p>

            <div
              style={{ display: "grid", gap: "0.5rem", marginBottom: "1.2rem" }}
            >
              {payMethods.map((m) => (
                <label
                  key={m}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    cursor: "pointer",
                    padding: "0.6rem",
                    borderRadius: "8px",
                    border: `1px solid ${payMethod === m ? "var(--adm-gold)" : "var(--adm-border)"}`,
                    textTransform: "capitalize",
                  }}
                >
                  <input
                    type="radio"
                    name="admin-payment-method"
                    checked={payMethod === m}
                    onChange={() => setPayMethod(m)}
                    style={{ width: "auto" }}
                  />
                  {m}
                </label>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                gap: "0.5rem",
                justifyContent: "flex-end",
              }}
            >
              <button className="adm-btn ghost" onClick={() => setPayFor(null)}>
                Cancel
              </button>
              <button
                className="adm-btn primary"
                disabled={completeMutation.isPending}
                onClick={() =>
                  completeMutation.mutate({ id: payFor.id, method: payMethod })
                }
              >
                {completeMutation.isPending ? "Closing..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}