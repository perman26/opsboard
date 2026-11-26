import { Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, Field, Modal, PageHeader, SearchBox, type Column } from '../components/ui'
import { fmtDate, fmtMoney, invoiceTotal } from '../data/calc'
import { source } from '../data/source'
import { useData } from '../data/store'
import type { Client } from '../data/types'

type Row = Client & { billed: number; outstanding: number; invoices: number }
type Draft = Omit<Client, 'id' | 'createdAt'> & { id?: string }
const empty: Draft = { name: '', company: '', email: '', phone: '', city: '' }

export function Clients() {
  const { db, canEdit, run } = useData()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Draft | null>(null)
  const [error, setError] = useState('')

  const rows = useMemo<Row[]>(() => {
    if (!db) return []
    const term = q.trim().toLowerCase()
    return db.clients
      .filter((c) => !term || [c.name, c.company, c.email, c.city].some((v) => v.toLowerCase().includes(term)))
      .map((c) => {
        const inv = db.invoices.filter((i) => i.clientId === c.id)
        return {
          ...c,
          invoices: inv.length,
          billed: inv.filter((i) => i.status === 'Paid').reduce((s, i) => s + invoiceTotal(i), 0),
          outstanding: inv.filter((i) => i.status === 'Sent' || i.status === 'Overdue').reduce((s, i) => s + invoiceTotal(i), 0),
        }
      })
  }, [db, q])

  if (!db) return null

  const columns: Column<Row>[] = [
    {
      key: 'company',
      header: 'Client',
      render: (c) => (
        <div>
          <div className="font-medium text-ink">{c.company}</div>
          <div className="text-xs text-slate-500">{c.name}</div>
        </div>
      ),
      sort: (c) => c.company,
    },
    { key: 'email', header: 'Contact', render: (c) => <div className="text-slate-600">{c.email}<div className="text-xs text-slate-400">{c.phone}</div></div> },
    { key: 'city', header: 'City', render: (c) => c.city, sort: (c) => c.city, className: 'text-slate-600' },
    { key: 'since', header: 'Client since', render: (c) => fmtDate(c.createdAt), sort: (c) => c.createdAt, className: 'text-slate-500' },
    { key: 'billed', header: 'Paid to date', render: (c) => fmtMoney(c.billed), sort: (c) => c.billed, align: 'right' },
    {
      key: 'outstanding',
      header: 'Outstanding',
      render: (c) => <span className={c.outstanding > 0 ? 'font-medium text-amber-700' : 'text-slate-400'}>{fmtMoney(c.outstanding)}</span>,
      sort: (c) => c.outstanding,
      align: 'right',
    },
    ...(canEdit
      ? [
          {
            key: 'edit',
            header: '',
            render: (c: Row) => (
              <button className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" aria-label={`Edit ${c.company}`} onClick={() => setEditing({ id: c.id, name: c.name, company: c.company, email: c.email, phone: c.phone, city: c.city })}>
                <Pencil className="h-4 w-4" />
              </button>
            ),
            align: 'right' as const,
          },
        ]
      : []),
  ]

  const save = async () => {
    if (!editing) return
    if (!editing.company.trim() || !editing.name.trim()) return setError('Company and contact name are required.')
    if (!/^\S+@\S+\.\S+$/.test(editing.email)) return setError('Enter a valid email address.')
    const ok = await run(() => source.saveClient(editing), editing.id ? 'Client updated' : 'Client added')
    if (ok) {
      setEditing(null)
      setError('')
    }
  }

  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setEditing((d) => (d ? { ...d, [k]: e.target.value } : d))

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle={`${db.clients.length} clients · billing history and balances at a glance.`}
        actions={
          canEdit && (
            <button className="btn-primary" onClick={() => setEditing({ ...empty })}>
              <Plus className="h-4 w-4" /> Add client
            </button>
          )
        }
      />
      <div className="mb-4 flex justify-end">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, company, email, city" />
      </div>
      <DataTable rows={rows} columns={columns} rowKey={(c) => c.id} empty="No clients found." initialSort={{ key: 'outstanding', dir: 'desc' }} />

      <Modal open={!!editing} title={editing?.id ? 'Edit client' : 'Add client'} onClose={() => { setEditing(null); setError('') }}>
        {editing && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company">
                <input className="input" value={editing.company} onChange={set('company')} />
              </Field>
              <Field label="Contact name">
                <input className="input" value={editing.name} onChange={set('name')} />
              </Field>
              <Field label="Email">
                <input className="input" type="email" value={editing.email} onChange={set('email')} />
              </Field>
              <Field label="Phone">
                <input className="input" value={editing.phone} onChange={set('phone')} />
              </Field>
              <Field label="City">
                <input className="input" value={editing.city} onChange={set('city')} />
              </Field>
            </div>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => { setEditing(null); setError('') }}>
                Cancel
              </button>
              <button className="btn-primary" onClick={() => void save()}>
                Save client
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
