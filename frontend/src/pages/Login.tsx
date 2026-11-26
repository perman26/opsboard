import { ShieldCheck, Eye } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { source } from '../data/source'
import { useData } from '../data/store'
import type { Role } from '../data/types'

export function Login() {
  const { login } = useData()
  const [email, setEmail] = useState('admin@opsboard.app')
  const [password, setPassword] = useState('demo1234')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const signIn = async (role: Role, e?: FormEvent) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      login(await source.login(role === 'Viewer' ? 'viewer@opsboard.app' : email, password, role))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-600 to-brand-700 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <img src="./favicon.svg" alt="" className="h-9 w-9 rounded-lg ring-2 ring-white/30" />
          <span className="text-lg font-semibold">OpsBoard</span>
        </div>
        <div>
          <h1 className="text-4xl font-semibold leading-tight">Invoices, clients, stock and orders — in one place.</h1>
          <p className="mt-4 max-w-md text-brand-100">
            A small-business operations dashboard: track revenue and overdue invoices, manage clients, and keep inventory in sync with every order.
          </p>
          <ul className="mt-8 space-y-2 text-sm text-brand-100">
            <li>• React + TypeScript front-end</li>
            <li>• ASP.NET Core Web API, EF Core, SQL Server</li>
            <li>• JWT sign-in with Admin and Viewer roles</li>
          </ul>
        </div>
        <p className="text-xs text-brand-100/80">Portfolio demo · sample data only</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form className="w-full max-w-sm" onSubmit={(e) => void signIn('Admin', e)}>
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src="./favicon.svg" alt="" className="h-9 w-9" />
            <div>
              <div className="font-semibold text-ink">OpsBoard</div>
              <div className="text-xs text-slate-500">Invoices, clients, stock and orders</div>
            </div>
          </div>
          <h2 className="text-2xl font-semibold text-ink">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use the demo account below, or try the read-only role.</p>
          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="label">Email</span>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button className="btn-primary w-full justify-center py-2.5" disabled={busy}>
              <ShieldCheck className="h-4 w-4" /> Sign in as Admin
            </button>
            <button type="button" className="btn-ghost w-full justify-center py-2.5" disabled={busy} onClick={() => void signIn('Viewer')}>
              <Eye className="h-4 w-4" /> Continue as Viewer (read-only)
            </button>
          </div>
          {source.mode === 'demo' && <p className="mt-6 text-center text-xs text-slate-400">Demo mode: any email and password are accepted.</p>}
        </form>
      </div>
    </div>
  )
}
