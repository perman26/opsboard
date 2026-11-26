import { Minus, Pencil, Plus, PackagePlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Badge, DataTable, Field, Modal, PageHeader, SearchBox, Tabs, type Column } from '../components/ui'
import { fmtMoney, isLowStock } from '../data/calc'
import { source } from '../data/source'
import { useData } from '../data/store'
import type { Product } from '../data/types'

type Filter = 'all' | 'low'
type Draft = Omit<Product, 'id'> & { id?: string }
const blank: Draft = { sku: '', name: '', category: 'Hardware', price: 0, cost: 0, stock: 0, reorderLevel: 5 }

const stockLabel = (p: Product) => (p.reorderLevel === 0 ? 'Unlimited' : p.stock === 0 ? 'Out of stock' : isLowStock(p) ? 'Low stock' : 'In stock')

export function Products() {
  const { db, canEdit, run } = useData()
  const [params, setParams] = useSearchParams()
  const filter: Filter = params.get('filter') === 'low' ? 'low' : 'all'
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('All')
  const [editing, setEditing] = useState<Draft | null>(null)
  const [restock, setRestock] = useState<{ product: Product; qty: number } | null>(null)
  const [error, setError] = useState('')

  const categories = useMemo(() => ['All', ...new Set(db?.products.map((p) => p.category) ?? [])], [db])
  const rows = useMemo(() => {
    if (!db) return []
    const term = q.trim().toLowerCase()
    return db.products.filter(
      (p) => (filter === 'all' || isLowStock(p)) && (category === 'All' || p.category === category) && (!term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term)),
    )
  }, [db, q, filter, category])

  if (!db) return null
  const lowCount = db.products.filter(isLowStock).length
  const stockValue = db.products.filter((p) => p.reorderLevel > 0).reduce((s, p) => s + p.stock * p.cost, 0)

  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Product',
      render: (p) => (
        <div>
          <div className="font-medium text-ink">{p.name}</div>
          <div className="text-xs text-slate-500">{p.sku}</div>
        </div>
      ),
      sort: (p) => p.name,
    },
    { key: 'category', header: 'Category', render: (p) => p.category, sort: (p) => p.category, className: 'text-slate-600' },
    { key: 'price', header: 'Price', render: (p) => fmtMoney(p.price), sort: (p) => p.price, align: 'right' },
    { key: 'margin', header: 'Margin', render: (p) => `${Math.round(((p.price - p.cost) / p.price) * 100)}%`, sort: (p) => (p.price - p.cost) / p.price, align: 'right', className: 'text-slate-500' },
    { key: 'stock', header: 'On hand', render: (p) => (p.reorderLevel === 0 ? '—' : p.stock), sort: (p) => (p.reorderLevel === 0 ? 1e9 : p.stock), align: 'right' },
    { key: 'status', header: 'Status', render: (p) => <Badge>{stockLabel(p)}</Badge>, sort: (p) => stockLabel(p) },
    ...(canEdit
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (p: Product) => (
              <div className="flex justify-end gap-1">
                {p.reorderLevel > 0 && (
                  <button className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600" aria-label={`Restock ${p.name}`} title="Receive stock" onClick={() => setRestock({ product: p, qty: Math.max(10, p.reorderLevel * 2) })}>
                    <PackagePlus className="h-4 w-4" />
                  </button>
                )}
                <button className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" aria-label={`Edit ${p.name}`} onClick={() => setEditing({ ...p })}>
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ]

  const save = async () => {
    if (!editing) return
    if (!editing.name.trim() || !editing.sku.trim()) return setError('Name and SKU are required.')
    if (editing.price <= 0 || editing.cost < 0) return setError('Price must be above zero.')
    const ok = await run(() => source.saveProduct(editing), editing.id ? 'Product updated' : 'Product added')
    if (ok) {
      setEditing(null)
      setError('')
    }
  }

  const num = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setEditing((d) => (d ? { ...d, [k]: Number(e.target.value) } : d))
  const txt = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEditing((d) => (d ? { ...d, [k]: e.target.value } : d))

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle={`${db.products.length} products · ${fmtMoney(stockValue)} stock value at cost`}
        actions={
          canEdit && (
            <button className="btn-primary" onClick={() => setEditing({ ...blank })}>
              <Plus className="h-4 w-4" /> Add product
            </button>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs<Filter>
            value={filter}
            onChange={(v) => setParams(v === 'low' ? { filter: 'low' } : {})}
            options={[
              { value: 'all', label: 'All items', count: db.products.length },
              { value: 'low', label: 'Needs reorder', count: lowCount },
            ]}
          />
          <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <SearchBox value={q} onChange={setQ} placeholder="Search name or SKU" />
      </div>
      <DataTable rows={rows} columns={columns} rowKey={(p) => p.id} empty="No products match." initialSort={{ key: 'stock', dir: 'asc' }} />

      <Modal open={!!editing} title={editing?.id ? 'Edit product' : 'Add product'} onClose={() => { setEditing(null); setError('') }}>
        {editing && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <input className="input" value={editing.name} onChange={txt('name')} />
              </Field>
              <Field label="SKU">
                <input className="input" value={editing.sku} onChange={txt('sku')} />
              </Field>
              <Field label="Category">
                <select className="input" value={editing.category} onChange={txt('category')}>
                  {['Hardware', 'Supplies', 'Accessories', 'Software', 'Services'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Reorder level (0 = not stocked)">
                <input className="input" type="number" min={0} value={editing.reorderLevel} onChange={num('reorderLevel')} />
              </Field>
              <Field label="Sale price (USD)">
                <input className="input" type="number" min={0} step="0.01" value={editing.price} onChange={num('price')} />
              </Field>
              <Field label="Unit cost (USD)">
                <input className="input" type="number" min={0} step="0.01" value={editing.cost} onChange={num('cost')} />
              </Field>
              {!editing.id && (
                <Field label="Opening stock">
                  <input className="input" type="number" min={0} value={editing.stock} onChange={num('stock')} />
                </Field>
              )}
            </div>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => { setEditing(null); setError('') }}>
                Cancel
              </button>
              <button className="btn-primary" onClick={() => void save()}>
                Save product
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!restock} title="Receive stock" onClose={() => setRestock(null)}>
        {restock && (
          <div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-ink">{restock.product.name}</span> · {restock.product.stock} on hand, reorder level {restock.product.reorderLevel}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button className="btn-ghost p-2" aria-label="Decrease" onClick={() => setRestock((r) => r && { ...r, qty: Math.max(1, r.qty - 1) })}>
                <Minus className="h-4 w-4" />
              </button>
              <input className="input w-24 text-center text-lg font-semibold" type="number" min={1} value={restock.qty} onChange={(e) => setRestock((r) => r && { ...r, qty: Math.max(1, Number(e.target.value)) })} aria-label="Quantity received" />
              <button className="btn-ghost p-2" aria-label="Increase" onClick={() => setRestock((r) => r && { ...r, qty: r.qty + 1 })}>
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-center text-sm text-slate-500">New stock level: {restock.product.stock + restock.qty}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setRestock(null)}>
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const ok = await run(() => source.adjustStock(restock.product.id, restock.qty), `Received ${restock.qty} × ${restock.product.name}`)
                  if (ok) setRestock(null)
                }}
              >
                Receive {restock.qty} units
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
