# The Golden Plate

A bilingual (Arabic / English) restaurant website and ordering system: browse the menu, order for delivery, book a table, track your order, and manage everything from an admin panel.

**Live demo:** https://the-golden-plate.vercel.app

## Screenshots

| Home | Extras modal | Checkout |
|------|--------------|----------|
| ![Home](docs/screenshots/home.png) | ![Extras modal](docs/screenshots/extras-modal.png) | ![Checkout](docs/screenshots/checkout.png) |

## Features

**Customer site**
- Menu with categories, search, item sizes, and per-product extras (extras can have their own sizes and prices)
- Cart with automatic price calculation
- Delivery orders and table reservations through a single checkout flow
- Order confirmation sent to the restaurant via WhatsApp
- Live order tracking by phone number (auto-refreshes every 30 seconds)
- Customer reviews tied to completed orders
- Arabic / English with full RTL support
- Responsive layout and splash screen

**Admin panel**
- Role-based access (admin, cashier, kitchen): each role sees only its own pages and lands on its own screen after login
- Dashboard and analytics (revenue, orders, weekly sales)
- Orders and reservations with status updates and a WhatsApp button to contact the customer
- Kitchen screen: live dine-in orders refreshed every 15 seconds, with start-preparing and ready actions
- Cashier screen: create dine-in orders by table, with sizes and extras, sent straight to the kitchen
- New-order sound alert
- Menu management: add, edit, hide products, upload images, link extras to products
- Extras, categories, customers and reviews management


## Tech stack

- **Framework:** Next.js 16 (App Router, Turbopack) with TypeScript
- **State and data:** Redux Toolkit (cart), TanStack Query, Axios
- **Forms and validation:** react-hook-form with Zod
- **Backend:** a separate Laravel REST API (not part of this repository)
- **Hosting:** Vercel

## Getting started

```bash
npm install
npm run dev
```

Create a `.env.local` file in the project root:

```env
API_URL=https://your-backend-url/api
```

In the browser, requests go through a Next.js route handler (`/api/remote/...`) that proxies to `API_URL`.

Open http://localhost:3000.

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build (includes type checking) |
| `npm run start` | Run the production build |

## Known limitations

- The cashier can close orders but cannot read them: the backend restricts the orders list to the admin role, so the cashier's "Sent orders" list is kept in the browser (localStorage). The kitchen tracks preparation status, and the backend does not enforce the order of status changes.orders" list is kept in the browser (localStorage) and the kitchen tracks status.
- `/admin/settings` and `/admin/contact-info` are UI-only (settings are not saved to the backend; contact info is stored in localStorage).
- The login cookie is httpOnly and set from a server action; the role cookie only drives the UI (the real authorization is enforced by the Laravel API).

The cashier opens/closes shifts, creates dine-in orders through the POS endpoint, and closes them with a payment method. Sent orders are still kept in the browser (localStorage), since the cashier has no endpoint to list orders.

## Notes

- The frontend was built against a Laravel API developed by a teammate. The API contract (products, sizes, extras, orders) is documented through its Postman collection.
- Written in strict TypeScript with no `any` types.