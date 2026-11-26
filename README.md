# OpsBoard — Invoices, Clients, Inventory & Orders

A small-business operations dashboard: track revenue and overdue invoices, manage clients, and keep inventory in sync with every order.

**Live demo:** _link added after GitHub Pages deploy_ · runs in the browser with sample data.

| Dashboard | Invoices |
|---|---|
| ![Dashboard](docs/dashboard.png) | ![Invoices](docs/invoices.png) |

## Features

- **Dashboard**: month-to-date revenue, outstanding and overdue totals, 12-month revenue chart, low-stock alerts, recent orders, top products
- **Invoices**: create with line items and tax, filter by status (Draft / Sent / Overdue / Paid), record payments
- **Clients**: search, add and edit, paid-to-date and outstanding balance per client
- **Inventory**: stock levels with reorder alerts, receive stock, margins, stock value at cost
- **Orders**: creating an order reserves stock (blocked if not enough on hand), cancelling returns it
- **Roles**: Admin (full access) and Viewer (read-only)
- Sortable, paginated tables, responsive layout down to phone width

## Tech stack

| Layer | Tech |
|---|---|
| Front-end | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts |
| Back-end | ASP.NET Core Web API, EF Core, SQL Server, JWT auth _(in `backend/`)_ |

## How the data layer works

The UI talks to a single `DataSource` interface (`frontend/src/data/source.ts`) with two implementations:

- **MockSource**: seeded, deterministic sample data stored in `localStorage`. Used for the free static demo.
- **ApiSource**: calls the ASP.NET Core API with a JWT bearer token. Used when `VITE_API_URL` is set.

Switching from demo to real backend is one environment variable; no UI code changes.

### API contract

| Method | Route | Body |
|---|---|---|
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| GET / POST | `/api/clients` | client |
| PUT | `/api/clients/{id}` | client |
| GET / POST | `/api/invoices` | invoice with lines |
| PUT | `/api/invoices/{id}/status` | `{ status }` |
| GET / POST | `/api/products` | product |
| PUT | `/api/products/{id}` | product |
| PUT | `/api/products/{id}/stock` | `{ delta }` |
| GET / POST | `/api/orders` | order with lines (server checks and reserves stock) |
| PUT | `/api/orders/{id}/status` | `{ status }` (cancel returns stock) |

## Run locally

```bash
cd frontend
npm install
npm run dev            # demo mode, sample data
# or against the API:
VITE_API_URL=https://localhost:7080 npm run dev
```

## License

MIT
