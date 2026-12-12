"use client";
import { logout } from "@/lib/auth";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
const NAV = [
  {
    section: "Main",
    links: [
      {
        href: "/admin/dashboard",
        label: "Dashboard",
        icon: "fa-solid fa-chart-line",
      },
      {
        href: "/admin/analytics",
        label: "Analytics",
        icon: "fa-solid fa-chart-pie",
      },
      {
        href: "/admin/orders",
        label: "Orders",
        icon: "fa-solid fa-bag-shopping",
      },
      {
        href: "/admin/reservations",
        label: "Reservations",
        icon: "fa-solid fa-calendar-days",
      },
      { href: "/admin/reviews", label: "Reviews", icon: "fa-solid fa-star" },
      {
        href: "/admin/customers",
        label: "Customers",
        icon: "fa-solid fa-users",
      },
      { href: "/admin/shifts", label: "Shifts", icon: "fa-solid fa-clock" },
      {
        href: "/admin/kitchen",
        label: "Kitchen",
        icon: "fa-solid fa-fire-burner",
      },
      {
        href: "/admin/cashier",
        label: "Cashier",
        icon: "fa-solid fa-cash-register",
      },
    ],
  },
  {
    section: "Content",
    links: [
      {
        href: "/admin/menu",
        label: "Menu Items",
        icon: "fa-solid fa-utensils",
      },
      {
        href: "/admin/categories",
        label: "Categories",
        icon: "fa-solid fa-folder-open",
      },
      {
        href: "/admin/extras",
        label: "Extras",
        icon: "fa-solid fa-plus-minus",
      },
      { href: "/admin/hero", label: "Hero Section", icon: "fa-solid fa-image" },
      {
        href: "/admin/about",
        label: "About Page",
        icon: "fa-solid fa-circle-info",
      },
      {
        href: "/admin/contact-info",
        label: "Contact Info",
        icon: "fa-solid fa-phone",
      },
      {
        href: "/admin/images",
        label: "Images",
        icon: "fa-solid fa-photo-film",
      },
    ],
  },
  {
    section: "System",
    links: [
      {
        href: "/admin/payments",
        label: "Payment Methods",
        icon: "fa-solid fa-credit-card",
      },
      {
        href: "/admin/cashiers",
        label: "Cashiers",
        icon: "fa-solid fa-user-plus",
      },
      { href: "/admin/account", label: "Account", icon: "fa-solid fa-user" },
      { href: "/admin/settings", label: "Settings", icon: "fa-solid fa-gear" },
    ],
  },
];
const ROLE_LINKS: Record<string, string[]> = {
  kitchen: ["/admin/kitchen"],
  cashier: ["/admin/cashier"],
};
interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [roles, setRoles] = useState<string[]>([]);
  useEffect(() => {
    const m = document.cookie.match(/(?:^|; )roles=([^;]*)/);
    if (m) setRoles(decodeURIComponent(m[1]).split(",").filter(Boolean));
  }, []);

  // أي role تاني (أدمن) بيشوف كل حاجة
  const allowed = roles.includes("kitchen")
    ? ROLE_LINKS.kitchen
    : roles.includes("cashier")
      ? ROLE_LINKS.cashier
      : null;
  const handleLogout = async () => {
    await logout();
    router.push("/admin");
  };

  return (
    <>
      {isOpen && <div className="adm-sidebar-overlay" onClick={onClose} />}

      <aside className={`adm-sidebar ${isOpen ? "mobile-open" : ""}`}>
        <div className="adm-logo">
          The Golden Plate
          <span>Admin Panel</span>
          <button className="adm-sidebar-close" onClick={onClose}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <nav className="adm-nav">
          {NAV.map(({ section, links }) => {
            const visible = links.filter(
              (l) => !allowed || allowed.includes(l.href),
            );
            if (visible.length === 0) return null;
            return (
              <div key={section}>
                <div className="adm-nav-section">{section}</div>
                {visible.map(({ href, label, icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className={`adm-nav-link${pathname === href ? " active" : ""}`}
                    onClick={onClose}
                  >
                    <i className={icon} />
                    {label}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="adm-sidebar-footer">
          <button className="adm-logout" onClick={handleLogout}>
            <i className="fa-solid fa-right-from-bracket" />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
}
