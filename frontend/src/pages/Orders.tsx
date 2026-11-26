import { Plus, Trash2, Truck, PackageCheck, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, DataTable, Field, Modal, PageHeader, SearchBox, Tabs, type Column } from '../components/ui'
import { fmtDate, fmtMoney, orderTotal, todayIso } from '../data/calc'
import { source } from '../data/source'
import { useData } from '../data/store'
import type { Order, OrderLine, OrderStatus } from '../data/types'

type Filter = 'All' | OrderStatus

export function Orders() {
  const { db, canEdit, run } = useData()
  const [filter, setFilter] = useState<Filter>('All')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<Order | null>(null)
  const [creating, setCreating] = useState(false)

  const clientName = (id: string) => db?.clients.find((c) => c.id === id)?.company ?? '—'
  const productName = (id: string) => db?.products.find((p) => p.id === id)?.name ?? '—'

  const rows = useMemo(() => {
    if (!db) return []
    const term = q.trim().toLowerCase()
    return db.orders.filter((o) => (filter === 'All' || o.status === filter) && (!term || o.number.toLowerCase().includes(term) || clientName(o.clientId).toLowerCase().includes(term)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, filter, q])

  if (!db) return null
  const count = (s: Filter) => (s === 'All' ? db.orders.length : db.orders.filter((o) => o.status === s).length)

  const columns: Column<Order>[] = [
    { key: 'number', header: 'Order', render: (o) => <span className="font-medium text-ink">{o.number}</span>, sort: (o) => o.number },
    { key: 'client', header: 'Customer', render: (o) => clientName(o.clientId), sort: (o) => clientName(o.clientId) },
    { key: 'date', header: 'Date', render: (o) => fmtDate(o.date), sort: (o) => o.date, className: 'text-slate-500' },
    { key: 'items', header: 'Items', render: (o) => o.lines.reduce((s, l) => s + l.quantity, 0), sort: (o) => o.lines.reduce((s, l) => s + l.quantity, 0), align: 'right' },
    { key: 'status', header: 'Status', render: (o) => <Badge>{o.status}</Badge>, sort: (o) => o.status },
    { key: 'total', header: 'Total', render: (o) => fmtMoney(orderTotal(o)), sort: (o) => orderTotal(o), align: 'right' },
  ]

  const move = async (o: Order, status: OrderStatus) => {
    const ok = await run(() => source.setOrderStatus(o.id, status), status === 'Cancelled' ? `${o.number} cancelled — stock returned` : `${o.number} marked ${status.toLowerCase()}`)
    if (ok) setSelected(null)
  }

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Every order reserves stock; cancelling returns it to inventory."
        actions={
          canEdit && (
            <button className="btn-primary" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New order
            </button>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs<Filter> value={filter} onChange={setFilter} options={(['All', 'Pending', 'Shipped', 'Delivered', 'Cancelled'] as Filter[]).map((s) => ({ value: s, label: s, count: count(s) }))} />
        <SearchBox value={q} onChange={setQ} placeholder="Search order # or customer" />
      </div>
      <DataTable rows={rows} columns={columns} rowKey={(o) => o.id} onRowClick={setSelected} empty="No orders match your filters." initialSort={{ key: 'date', dir: 'desc' }} />

      <Modal open={!!selected} title={selected ? `Order ${selected.number}` : ''} onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <div className="flex items-start justify-between text-sm">
              <div>
                <div className="font-medium text-ink">{clientName(selected.clientId)}</div>
                <div className="text-slate-500">{fmtDate(selected.date)}</div>
              </div>
              <Badge>{selected.status}</Badge>
            </div>
            <ul className="mt-5 divide-y divide-slate-100 text-sm">
              {selected.lines.map((l, k) => (
                <li key={k} className="flex justify-between py-2.5">
                  <span>
                    {l.quantity} × {productName(l.productId)}
                  </span>
                  <span className="tabular-nums">{fmtMoney(l.quantity * l.unitPrice)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t border-slate-200 pt-3 font-semibold text-ink">
              <span>Total</span>
              <span className="tabular-nums">{fmtMoney(orderTotal(selected))}</span>
            </div>
            {canEdit && (selected.status === 'Pending' || selected.status === 'Shipped') && (
              <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                <button className="btn-ghost text-rose-600" onClick={() => void move(selected, 'Cancelled')}>
                  <XCircle className="h-4 w-4" /> Cancel order
                </button>
                {selected.status === 'Pending' ? (
                  <button className="btn-primary" onClick={() => void move(selected, 'Shipped')}>
                    <Truck className="h-4 w-4" /> Mark shipped
                  </button>
                ) : (
                  <button className="btn-primary" onClick={() => void move(selected, 'Delivered')}>
                    <PackageCheck className="h-4 w-4" /> Mark delivered
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <NewOrder open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function NewOrder({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, run } = useData()
  const [clientId, setClientId] = useState('')
  const [lines, setLines] = useState<OrderLine[]>([{ productId: '', quantity: 1, unitPrice: 0 }])
  const [error, setError] = useState('')
  if (!db) return null

  const products = [...db.products].sort((a, b) => a.name.localeCompare(b.name))
  const update = (k: number, patch: Partial<OrderLine>) =>
    setLines((ls) =>
      ls.map((l, i) => {
        if (i !== k) return l
        const next = { ...l, ...patch }
        if (patch.productId) next.unitPrice = db.products.find((p) => p.id === patch.productId)?.price ?? 0
        return next
      }),
    )
  const total = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0)

  const submit = async () => {
    const valid = lines.filter((l) => l.productId && l.quantity > 0)
    if (!clientId) return setError('Choose a customer.')
    if (valid.length === 0) return setError('Add at least one product.')
    setError('')
    const ok = await run(() => source.createOrder({ clientId, date: todayIso(), lines: valid }), 'Order created — stock updated')
    if (ok) {
      setClientId('')
      setLines([{ productId: '', quantity: 1, unitPrice: 0 }])
      onClose()
    }
  }

  return (
    <Modal open={open} title="New order" onClose={onClose} wide>
      <Field label="Customer">
        <select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">Select a customer…</option>
          {[...db.clients].sort((a, b) => a.company.localeCompare(b.company)).map((c) => (
            <option key={c.id} value={c.id}>
              {c.company}
            </option>
          ))}
        </select>
      </Field>
      <div className="mt-5">
        <div className="label">Products</div>
        <div className="space-y-2">
          {lines.map((l, k) => {
            const p = db.products.find((x) => x.id === l.productId)
            const short = p && p.reorderLevel > 0 && l.quantity > p.stock
            return (
              <div key={k}>
                <div className="grid grid-cols-12 gap-2">
                  <select className="input col-span-12 sm:col-span-7" value={l.productId} onChange={(e) => update(k, { productId: e.target.value })} aria-label="Product">
                    <option value="">Select product…</option>
                    {products.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} {x.reorderLevel > 0 ? `(${x.stock} in stock)` : ''}
                      </option>
                    ))}
                  </select>
                  <input className="input col-span-4 sm:col-span-2" type="number" min={1} value={l.quantity} onChange={(e) => update(k, { quantity: Number(e.target.value) })} aria-label="Quantity" />
                  <div className="col-span-6 flex items-center justify-end text-sm tabular-nums text-slate-600 sm:col-span-2">{fmtMoney(l.quantity * l.unitPrice)}</div>
                  <button className="col-span-2 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600 sm:col-span-1" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, i) => i !== k) : ls))} aria-label="Remove line">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {short && <p className="mt-1 text-xs text-rose-600">Only {p.stock} in stock.</p>}
              </div>
            )
          })}
        </div>
        <button className="mt-2 text-sm font-medium text-brand-600 hover:underline" onClick={() => setLines((ls) => [...ls, { productId: '', quantity: 1, unitPrice: 0 }])}>
          + Add product
        </button>
      </div>
      <div className="mt-5 flex justify-between border-t border-slate-200 pt-4 text-sm">
        <span className="text-slate-500">Stock is reserved as soon as the order is created.</span>
        <span>
          Total: <span className="font-semibold text-ink tabular-nums">{fmtMoney(total)}</span>
        </span>
      </div>
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={() => void submit()}>
          Create order
        </button>
      </div>
    </Modal>
  )
}
