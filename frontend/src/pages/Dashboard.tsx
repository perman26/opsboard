import { AlertTriangle, ArrowRight, CircleDollarSign, Clock, PackageX, ShoppingCart } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, PageHeader } from '../components/ui'
import { fmtDate, fmtMoney, invoiceTotal, isLowStock, orderTotal, todayIso } from '../data/calc'
import { useData } from '../data/store'

function Kpi({ icon: Icon, label, value, note, tone }: { icon: typeof Clock; label: string; value: string; note: string; tone: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={`rounded-lg p-2 ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{note}</div>
    </div>
  )
}

export function Dashboard() {
  const { db, user } = useData()

  const stats = useMemo(() => {
    if (!db) return null
    const now = new Date()
    const monthKey = (iso: string) => iso.slice(0, 7)
    const thisMonth = todayIso().slice(0, 7)
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const lastMonth = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`

    const paid = db.invoices.filter((i) => i.status === 'Paid' && i.paidDate)
    const revThis = paid.filter((i) => monthKey(i.paidDate!) === thisMonth).reduce((s, i) => s + invoiceTotal(i), 0)
    const revLast = paid.filter((i) => monthKey(i.paidDate!) === lastMonth).reduce((s, i) => s + invoiceTotal(i), 0)
    const open = db.invoices.filter((i) => i.status === 'Sent' || i.status === 'Overdue')
    const overdue = db.invoices.filter((i) => i.status === 'Overdue')
    const liveOrders = db.orders.filter((o) => o.status !== 'Cancelled')
    const ordersThis = liveOrders.filter((o) => monthKey(o.date) === thisMonth)
    const low = db.products.filter(isLowStock)

    const months = Array.from({ length: 12 }, (_, k) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + k, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      return {
        key,
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        Invoices: Math.round(paid.filter((i) => monthKey(i.paidDate!) === key).reduce((s, i) => s + invoiceTotal(i), 0)),
        Orders: Math.round(liveOrders.filter((o) => monthKey(o.date) === key).reduce((s, o) => s + orderTotal(o), 0)),
      }
    })

    const productSales = new Map<string, number>()
    for (const o of liveOrders) for (const l of o.lines) productSales.set(l.productId, (productSales.get(l.productId) ?? 0) + l.quantity * l.unitPrice)
    const top = [...productSales.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, total]) => ({ product: db.products.find((p) => p.id === id)!, total }))

    return {
      revThis,
      revLast,
      outstanding: open.reduce((s, i) => s + invoiceTotal(i), 0),
      openCount: open.length,
      overdue,
      overdueTotal: overdue.reduce((s, i) => s + invoiceTotal(i), 0),
      ordersThis: ordersThis.length,
      ordersThisValue: ordersThis.reduce((s, o) => s + orderTotal(o), 0),
      low,
      months,
      top,
      recent: db.orders.slice(0, 6),
    }
  }, [db])

  if (!db || !stats) return <div className="text-sm text-slate-500">Loading…</div>
  const clientName = (id: string) => db.clients.find((c) => c.id === id)?.company ?? '—'
  const maxTop = Math.max(1, ...stats.top.map((t) => t.total))

  return (
    <>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}, ${user?.name.split(' ')[0]}`} subtitle="Here is how the business is doing this month." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CircleDollarSign} label="Revenue this month" value={fmtMoney(stats.revThis)} note={`Month to date · ${fmtMoney(stats.revLast)} last month`} tone="bg-emerald-50 text-emerald-600" />
        <Kpi icon={Clock} label="Outstanding" value={fmtMoney(stats.outstanding)} note={`${stats.openCount} unpaid invoices`} tone="bg-blue-50 text-blue-600" />
        <Kpi icon={AlertTriangle} label="Overdue" value={fmtMoney(stats.overdueTotal)} note={`${stats.overdue.length} invoices past due`} tone="bg-rose-50 text-rose-600" />
        <Kpi icon={ShoppingCart} label="Orders this month" value={String(stats.ordersThis)} note={`${fmtMoney(stats.ordersThisValue)} in sales`} tone="bg-amber-50 text-amber-600" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-ink">Revenue, last 12 months</h2>
              <p className="text-xs text-slate-500">Paid invoices and product orders, USD</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.months} margin={{ left: -10, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} stroke="#64748b" />
                <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="#64748b" tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v) => fmtMoney(Number(v))} cursor={{ fill: '#f1f5f9' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Invoices" stackId="r" fill="#2b55e0" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Orders" stackId="r" fill="#93b0fb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-ink">Low stock</h2>
            <Link to="/products?filter=low" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {stats.low.length === 0 ? (
            <p className="text-sm text-slate-500">All items are above their reorder level.</p>
          ) : (
            <ul className="space-y-3">
              {stats.low.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PackageX className={`h-4 w-4 shrink-0 ${p.stock === 0 ? 'text-rose-500' : 'text-amber-500'}`} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">{p.name}</div>
                      <div className="text-xs text-slate-500">Reorder at {p.reorderLevel}</div>
                    </div>
                  </div>
                  <span className={`text-sm font-semibold tabular-nums ${p.stock === 0 ? 'text-rose-600' : 'text-amber-600'}`}>{p.stock} left</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="font-semibold text-ink">Recent orders</h2>
            <Link to="/orders" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
              All orders <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <table className="mt-3 min-w-full">
            <tbody className="divide-y divide-slate-100">
              {stats.recent.map((o) => (
                <tr key={o.id}>
                  <td className="td font-medium text-ink">{o.number}</td>
                  <td className="td text-slate-600">{clientName(o.clientId)}</td>
                  <td className="td hidden text-slate-500 sm:table-cell">{fmtDate(o.date)}</td>
                  <td className="td">
                    <Badge>{o.status}</Badge>
                  </td>
                  <td className="td text-right tabular-nums">{fmtMoney(orderTotal(o))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card p-5">
          <h2 className="mb-4 font-semibold text-ink">Top products by sales</h2>
          <ul className="space-y-4">
            {stats.top.map(({ product, total }) => (
              <li key={product.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="truncate pr-3 text-slate-700">{product.name}</span>
                  <span className="font-medium tabular-nums text-ink">{fmtMoney(total)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${(total / maxTop) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}
