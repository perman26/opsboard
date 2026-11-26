import { CheckCircle2, Plus, Send, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, DataTable, Field, Modal, PageHeader, SearchBox, Tabs, type Column } from '../components/ui'
import { fmtDate, fmtMoney, invoiceSubtotal, invoiceTotal, todayIso } from '../data/calc'
import { source } from '../data/source'
import { useData } from '../data/store'
import type { Invoice, InvoiceLine, InvoiceStatus } from '../data/types'

type Filter = 'All' | InvoiceStatus

export function Invoices() {
  const { db, canEdit, run } = useData()
  const [filter, setFilter] = useState<Filter>('All')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [creating, setCreating] = useState(false)

  const clientName = (id: string) => db?.clients.find((c) => c.id === id)?.company ?? '—'

  const rows = useMemo(() => {
    if (!db) return []
    const term = q.trim().toLowerCase()
    return db.invoices.filter(
      (i) => (filter === 'All' || i.status === filter) && (!term || i.number.toLowerCase().includes(term) || clientName(i.clientId).toLowerCase().includes(term)),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, filter, q])

  if (!db) return null
  const count = (s: Filter) => (s === 'All' ? db.invoices.length : db.invoices.filter((i) => i.status === s).length)

  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', render: (i) => <span className="font-medium text-ink">{i.number}</span>, sort: (i) => i.number },
    { key: 'client', header: 'Client', render: (i) => clientName(i.clientId), sort: (i) => clientName(i.clientId) },
    { key: 'issue', header: 'Issued', render: (i) => fmtDate(i.issueDate), sort: (i) => i.issueDate, className: 'text-slate-500' },
    { key: 'due', header: 'Due', render: (i) => fmtDate(i.dueDate), sort: (i) => i.dueDate, className: 'text-slate-500' },
    { key: 'status', header: 'Status', render: (i) => <Badge>{i.status}</Badge>, sort: (i) => i.status },
    { key: 'total', header: 'Amount', render: (i) => fmtMoney(invoiceTotal(i), true), sort: (i) => invoiceTotal(i), align: 'right' },
  ]

  const setStatus = async (inv: Invoice, status: InvoiceStatus) => {
    const ok = await run(() => source.setInvoiceStatus(inv.id, status), `${inv.number} marked ${status.toLowerCase()}`)
    if (ok) setSelected(null)
  }

  return (
    <>
      <PageHeader
        title="Invoices"
        subtitle="Create invoices, track payments and chase what is overdue."
        actions={
          canEdit && (
            <button className="btn-primary" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New invoice
            </button>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs<Filter> value={filter} onChange={setFilter} options={(['All', 'Draft', 'Sent', 'Overdue', 'Paid'] as Filter[]).map((s) => ({ value: s, label: s, count: count(s) }))} />
        <SearchBox value={q} onChange={setQ} placeholder="Search invoice # or client" />
      </div>
      <DataTable rows={rows} columns={columns} rowKey={(i) => i.id} onRowClick={setSelected} empty="No invoices match your filters." initialSort={{ key: 'issue', dir: 'desc' }} />

      <Modal open={!!selected} title={selected ? `Invoice ${selected.number}` : ''} onClose={() => setSelected(null)} wide>
        {selected && (
          <div>
            <div className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <div className="label">Billed to</div>
                <div className="font-medium text-ink">{clientName(selected.clientId)}</div>
                <div className="text-slate-500">{db.clients.find((c) => c.id === selected.clientId)?.email}</div>
              </div>
              <div>
                <div className="label">Issued / Due</div>
                <div>
                  {fmtDate(selected.issueDate)} → {fmtDate(selected.dueDate)}
                </div>
              </div>
              <div>
                <div className="label">Status</div>
                <Badge>{selected.status}</Badge>
                {selected.paidDate && <div className="mt-1 text-xs text-slate-500">Paid {fmtDate(selected.paidDate)}</div>}
              </div>
            </div>
            <table className="mt-6 min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr>
                  <th className="th pl-0">Item</th>
                  <th className="th text-right">Qty</th>
                  <th className="th text-right">Rate</th>
                  <th className="th pr-0 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selected.lines.map((l, k) => (
                  <tr key={k}>
                    <td className="py-2.5">{l.description}</td>
                    <td className="py-2.5 text-right tabular-nums">{l.quantity}</td>
                    <td className="py-2.5 text-right tabular-nums">{fmtMoney(l.unitPrice, true)}</td>
                    <td className="py-2.5 text-right tabular-nums">{fmtMoney(l.quantity * l.unitPrice, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto mt-4 w-56 space-y-1 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="tabular-nums">{fmtMoney(invoiceSubtotal(selected), true)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Tax ({Math.round(selected.taxRate * 100)}%)</span>
                <span className="tabular-nums">{fmtMoney(invoiceTotal(selected) - invoiceSubtotal(selected), true)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-ink">
                <span>Total</span>
                <span className="tabular-nums">{fmtMoney(invoiceTotal(selected), true)}</span>
              </div>
            </div>
            {canEdit && selected.status !== 'Paid' && (
              <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
                {selected.status === 'Draft' && (
                  <button className="btn-ghost" onClick={() => void setStatus(selected, 'Sent')}>
                    <Send className="h-4 w-4" /> Mark as sent
                  </button>
                )}
                <button className="btn-primary" onClick={() => void setStatus(selected, 'Paid')}>
                  <CheckCircle2 className="h-4 w-4" /> Record payment
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <NewInvoice open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function NewInvoice({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, run } = useData()
  const blank: InvoiceLine = { description: '', quantity: 1, unitPrice: 0 }
  const [clientId, setClientId] = useState('')
  const [dueDays, setDueDays] = useState(30)
  const [lines, setLines] = useState<InvoiceLine[]>([{ ...blank }])
  const [send, setSend] = useState(true)
  const [error, setError] = useState('')

  if (!db) return null
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0)
  const update = (k: number, patch: Partial<InvoiceLine>) => setLines((ls) => ls.map((l, i) => (i === k ? { ...l, ...patch } : l)))

  const submit = async () => {
    const valid = lines.filter((l) => l.description.trim() && l.quantity > 0 && l.unitPrice > 0)
    if (!clientId) return setError('Choose a client.')
    if (valid.length === 0) return setError('Add at least one line with a description, quantity and rate.')
    const issue = todayIso()
    const due = new Date(Date.now() + dueDays * 86_400_000).toISOString().slice(0, 10)
    const ok = await run(() => source.createInvoice({ clientId, issueDate: issue, dueDate: due, status: send ? 'Sent' : 'Draft', lines: valid, taxRate: 0.1 }), 'Invoice created')
    if (ok) {
      setClientId('')
      setLines([{ ...blank }])
      setError('')
      onClose()
    }
  }

  return (
    <Modal open={open} title="New invoice" onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client">
          <select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Select a client…</option>
            {[...db.clients].sort((a, b) => a.company.localeCompare(b.company)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.company}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Payment terms">
          <select className="input" value={dueDays} onChange={(e) => setDueDays(Number(e.target.value))}>
            {[7, 14, 30, 45].map((d) => (
              <option key={d} value={d}>
                Net {d} days
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-5">
        <div className="label">Line items</div>
        <div className="space-y-2">
          {lines.map((l, k) => (
            <div key={k} className="grid grid-cols-12 gap-2">
              <input className="input col-span-12 sm:col-span-6" placeholder="Description" value={l.description} onChange={(e) => update(k, { description: e.target.value })} />
              <input className="input col-span-4 sm:col-span-2" type="number" min={1} aria-label="Quantity" value={l.quantity} onChange={(e) => update(k, { quantity: Number(e.target.value) })} />
              <input className="input col-span-6 sm:col-span-3" type="number" min={0} step="0.01" aria-label="Rate" placeholder="Rate" value={l.unitPrice || ''} onChange={(e) => update(k, { unitPrice: Number(e.target.value) })} />
              <button className="col-span-2 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600 sm:col-span-1" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, i) => i !== k) : ls))} aria-label="Remove line">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <button className="mt-2 text-sm font-medium text-brand-600 hover:underline" onClick={() => setLines((ls) => [...ls, { ...blank }])}>
          + Add line
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Mark as sent (otherwise saved as draft)
        </label>
        <div className="text-sm">
          Total incl. 10% tax: <span className="font-semibold text-ink tabular-nums">{fmtMoney(subtotal * 1.1, true)}</span>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={() => void submit()}>
          Create invoice
        </button>
      </div>
    </Modal>
  )
}
