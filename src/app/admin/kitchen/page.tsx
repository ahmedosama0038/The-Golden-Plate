
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import TopBar from "@/components/admin/TopBar";
import { kitchenApi, type KitchenStatus } from "@/lib/api";
import { toast } from "@/lib/toast";
import { getErrorMessage, getErrorStatus } from "@/lib/errors";
import type { ApiOrder } from "@/types";

const ACTIVE = ["pending", "preparing", "ready"] as const;

const STATUS_COLORS: Record<string, string> = {
  pending: "yellow",
  preparing: "blue",
  ready: "green",
};

const typeLabel = (o: ApiOrder) => {
  if (o.order_type === "dine_in") return `Table ${o.table_number ?? "—"}`;
  if (o.order_type === "reservation") return "Reservation";
  return "Delivery";
};

export default function KitchenPage() {
  const queryClient = useQueryClient();

  const {
    data: orders = [],
    isLoading,
    isError,
    error,
  } = useQuery<ApiOrder[]>({
    queryKey: ["kitchen-orders"],
    queryFn: kitchenApi.getAll,
    refetchInterval: 15_000,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: KitchenStatus }) =>
      kitchenApi.updateStatus(id, status),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kitchen-orders"] });
      toast.success("تم تحديث الحالة");
    },

    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "تعذر تحديث الحالة"));
    },
  });

  // الأقدم الأول، وبس الطلبات اللي لسه شغالة
  const active = orders
    .filter((o) => (ACTIVE as readonly string[]).includes(o.status))
    .sort((a, b) => a.id - b.id);

  return (
    <>
      <TopBar
        title="Kitchen"
        subtitle="Live orders, refreshed every 15 seconds."
      />

      <div className="adm-content">
        {isLoading && (
          <div className="adm-loading-state">
            <i className="fa-solid fa-spinner fa-spin" />
            <p>Loading kitchen orders...</p>
          </div>
        )}

       {isError && (
  <div className="adm-empty">
    <i className="fa-solid fa-lock" />
    <p>
      {getErrorStatus(error) === 403
        ? 'Your account does not have access to the kitchen screen.'
        : getErrorMessage(error, 'Could not load kitchen orders')}
    </p>
  </div>
)}

        {!isLoading && !isError && active.length === 0 && (
          <div className="adm-empty">
            <i className="fa-solid fa-fire-burner" />
            <p>No active orders.</p>
          </div>
        )}

        {!isLoading && !isError && active.length > 0 && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "1rem",
              alignItems: "stretch",
            }}
          >
            {active.map((o) => (
              <div
                key={o.id}
                style={{
                  background: "var(--adm-card)",
                  border: "1px solid var(--adm-border)",
                  borderRadius: "12px",
                  padding: "1rem",
                  display: "flex",
                  flexDirection: "column",
                  height: "100%",
                }}
              >
                {/* Order Header */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "0.6rem",
                  }}
                >
                  <strong style={{ color: "var(--adm-gold)" }}>
                    #{o.id}
                  </strong>

                  <span
                    className={`adm-badge ${STATUS_COLORS[o.status] ?? ""}`}
                  >
                    {o.status}
                  </span>
                </div>

                {/* Order Type */}
                <div style={{ fontWeight: 600, marginBottom: "0.2rem" }}>
                  {typeLabel(o)}
                </div>

                {/* Order Date */}
                <div
                  style={{
                    fontSize: "0.72rem",
                    color: "var(--adm-muted)",
                    marginBottom: "0.7rem",
                  }}
                >
                  {new Date(
                    o.created_at.replace(" ", "T") + "Z",
                  ).toLocaleString("en-GB", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>

                {/* Order Items */}
                <div style={{ fontSize: "0.85rem", marginBottom: "0.7rem" }}>
                  {o.items.map((i) => (
                    <div key={i.id} style={{ marginBottom: "0.3rem" }}>
                      <strong>{i.quantity}×</strong> {i.product_name}
                      {i.size_name ? ` (${i.size_name})` : ""}

                      {i.extras && i.extras.length > 0 && (
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--adm-muted)",
                            paddingInlineStart: "0.8rem",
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
                </div>

                {/* Order Notes */}
                {o.notes && (
                  <div
                    style={{
                      fontSize: "0.78rem",
                      color: "var(--adm-gold)",
                      marginBottom: "0.7rem",
                    }}
                  >
                    📝 {o.notes}
                  </div>
                )}

                {/* Actions */}
                {o.status === "pending" && (
                  <button
                    className="adm-btn primary"
                    style={{
                      width: "100%",
                      justifyContent: "center",
                      marginTop: "auto",
                    }}
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        id: o.id,
                        status: "preparing",
                      })
                    }
                  >
                    <i className="fa-solid fa-fire" />
                    Start preparing
                  </button>
                )}

                {o.status === "preparing" && (
                  <button
                    className="adm-btn primary"
                    style={{
                      width: "100%",
                      justifyContent: "center",
                      marginTop: "auto",
                    }}
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        id: o.id,
                        status: "ready",
                      })
                    }
                  >
                    <i className="fa-solid fa-check" />
                    Mark ready
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
