import { Boxes, FileText, LayoutDashboard, LogOut, Menu, RotateCcw, ShoppingCart, Users, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { source } from '../data/source'
import { useData } from '../data/store'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/products', label: 'Inventory', icon: Boxes },
  { to: '/orders', label: 'Orders', icon: ShoppingCart },
]

export function Layout() {
  const { user, logout, toast, resetDemo, loading } = useData()
  const [open, setOpen] = useState(false)

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <img src="./favicon.svg" alt="" className="h-8 w-8" />
        <div>
          <div className="font-semibold text-ink">OpsBoard</div>
          <div className="text-xs text-slate-500">Invoices &amp; Inventory</div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'}`
            }
          >
            <Icon className="h-4.5 w-4.5" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
            {user?.name.split(' ').map((p) => p[0]).join('')}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-ink">{user?.name}</div>
            <div className="text-xs text-slate-500">{user?.role === 'Admin' ? 'Admin · full access' : 'Viewer · read-only'}</div>
          </div>
        </div>
        <div className="flex gap-2">
          {source.mode === 'demo' && (
            <button className="btn-ghost flex-1 justify-center px-2 py-1.5 text-xs" onClick={() => void resetDemo()} title="Restore the original sample data">
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
          <button className="btn-ghost flex-1 justify-center px-2 py-1.5 text-xs" onClick={logout}>
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-full">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebar}</div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <button className="absolute right-3 top-5 p-1 text-slate-400" onClick={() => setOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1 text-slate-600">
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-semibold text-ink">OpsBoard</span>
        </header>
        {source.mode === 'demo' && (
          <div className="border-b border-brand-100 bg-brand-50 px-4 py-2 text-center text-xs text-brand-700">
            Live demo with sample data — changes stay in your browser.<span className="hidden sm:inline"> Backend: ASP.NET Core Web API + SQL Server (see GitHub).</span>
          </div>
        )}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {loading && <div className="fixed right-4 top-4 z-50 h-2 w-2 animate-ping rounded-full bg-brand-500" aria-label="Loading" />}
          <Outlet />
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-4 py-2.5 text-sm text-white shadow-lg" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
