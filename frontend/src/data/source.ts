import { buildSeed } from './seed'
import type { Client, Db, Invoice, InvoiceStatus, Order, OrderStatus, Product, Role, User } from './types'

/**
 * One interface, two implementations:
 *  - MockSource: runs entirely in the browser (localStorage) — used for the free static demo.
 *  - ApiSource:  talks to the ASP.NET Core API — used when VITE_API_URL is set.
 */
export interface DataSource {
  readonly mode: 'demo' | 'api'
  login(email: string, password: string, role?: Role): Promise<User>
  loadAll(): Promise<Db>
  saveClient(c: Omit<Client, 'id' | 'createdAt'> & { id?: string }): Promise<Client>
  createInvoice(inv: Omit<Invoice, 'id' | 'number'>): Promise<Invoice>
  setInvoiceStatus(id: string, status: InvoiceStatus): Promise<Invoice>
  saveProduct(p: Omit<Product, 'id'> & { id?: string }): Promise<Product>
  adjustStock(id: string, delta: number): Promise<Product>
  createOrder(o: Omit<Order, 'id' | 'number' | 'status'>): Promise<Order>
  setOrderStatus(id: string, status: OrderStatus): Promise<Order>
  reset?(): Promise<void>
}

const KEY = 'opsboard-demo-v1'
const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms))
const nextNum = (items: { number: string }[], prefix: string) =>
  `${prefix}-${Math.max(0, ...items.map((i) => Number(i.number.split('-')[1]) || 0)) + 1}`

class MockSource implements DataSource {
  readonly mode = 'demo' as const
  private db: Db

  constructor() {
    let stored: Db | null = null
    try {
      const raw = localStorage.getItem(KEY)
      stored = raw ? (JSON.parse(raw) as Db) : null
    } catch {
      stored = null
    }
    this.db = stored ?? buildSeed()
  }

  private persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.db))
    } catch {
      /* storage unavailable — demo keeps working in memory */
    }
  }

  async login(email: string, _password: string, role: Role = 'Admin'): Promise<User> {
    await delay(300)
    return { name: role === 'Admin' ? 'Alex Morgan' : 'Sam Lee', email: email || 'demo@opsboard.app', role }
  }

  async loadAll() {
    await delay()
    return structuredClone(this.db)
  }

  async saveClient(c: Omit<Client, 'id' | 'createdAt'> & { id?: string }) {
    await delay()
    if (c.id) {
      const i = this.db.clients.findIndex((x) => x.id === c.id)
      this.db.clients[i] = { ...this.db.clients[i], ...c, id: c.id }
      this.persist()
      return this.db.clients[i]
    }
    const created: Client = { ...c, id: `c${Date.now()}`, createdAt: new Date().toISOString().slice(0, 10) }
    this.db.clients.unshift(created)
    this.persist()
    return created
  }

  async createInvoice(inv: Omit<Invoice, 'id' | 'number'>) {
    await delay()
    const number = nextNum(this.db.invoices, 'INV')
    const created: Invoice = { ...inv, id: `i${Date.now()}`, number }
    this.db.invoices.unshift(created)
    this.persist()
    return created
  }

  async setInvoiceStatus(id: string, status: InvoiceStatus) {
    await delay()
    const inv = this.db.invoices.find((x) => x.id === id)!
    inv.status = status
    inv.paidDate = status === 'Paid' ? new Date().toISOString().slice(0, 10) : undefined
    this.persist()
    return inv
  }

  async saveProduct(p: Omit<Product, 'id'> & { id?: string }) {
    await delay()
    if (p.id) {
      const i = this.db.products.findIndex((x) => x.id === p.id)
      this.db.products[i] = { ...this.db.products[i], ...p, id: p.id }
      this.persist()
      return this.db.products[i]
    }
    const created: Product = { ...p, id: `p${Date.now()}` }
    this.db.products.unshift(created)
    this.persist()
    return created
  }

  async adjustStock(id: string, delta: number) {
    await delay()
    const p = this.db.products.find((x) => x.id === id)!
    p.stock = Math.max(0, p.stock + delta)
    this.persist()
    return p
  }

  async createOrder(o: Omit<Order, 'id' | 'number' | 'status'>) {
    await delay()
    for (const line of o.lines) {
      const p = this.db.products.find((x) => x.id === line.productId)
      if (!p) throw new Error('Unknown product')
      if (p.reorderLevel > 0 && p.stock < line.quantity) throw new Error(`Not enough stock for ${p.name} (only ${p.stock} left)`)
    }
    for (const line of o.lines) {
      const p = this.db.products.find((x) => x.id === line.productId)!
      if (p.reorderLevel > 0) p.stock -= line.quantity
    }
    const created: Order = { ...o, id: `o${Date.now()}`, number: nextNum(this.db.orders, 'SO'), status: 'Pending' }
    this.db.orders.unshift(created)
    this.persist()
    return created
  }

  async setOrderStatus(id: string, status: OrderStatus) {
    await delay()
    const o = this.db.orders.find((x) => x.id === id)!
    if (status === 'Cancelled' && o.status !== 'Cancelled') {
      for (const line of o.lines) {
        const p = this.db.products.find((x) => x.id === line.productId)
        if (p && p.reorderLevel > 0) p.stock += line.quantity // return stock
      }
    }
    o.status = status
    this.persist()
    return o
  }

  async reset() {
    this.db = buildSeed()
    this.persist()
  }
}

class ApiSource implements DataSource {
  readonly mode = 'api' as const
  private token = sessionStorage.getItem('opsboard-token') ?? ''
  private base: string
  constructor(base: string) {
    this.base = base
  }

  private async req<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}), ...init.headers },
    })
    if (!res.ok) {
      const body = await res.text()
      let message = body
      try {
        const parsed = JSON.parse(body) as unknown
        message = typeof parsed === 'string' ? parsed : ((parsed as { title?: string; detail?: string }).detail ?? (parsed as { title?: string }).title ?? body)
      } catch {
        /* plain-text body */
      }
      throw new Error(message || `${res.status} ${res.statusText}`)
    }
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
  }

  async login(email: string, password: string) {
    const r = await this.req<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
    this.token = r.token
    sessionStorage.setItem('opsboard-token', r.token)
    return r.user
  }

  async loadAll(): Promise<Db> {
    const [clients, invoices, products, orders] = await Promise.all([
      this.req<Db['clients']>('/api/clients'),
      this.req<Db['invoices']>('/api/invoices'),
      this.req<Db['products']>('/api/products'),
      this.req<Db['orders']>('/api/orders'),
    ])
    return { clients, invoices, products, orders }
  }

  saveClient(c: Omit<Client, 'id' | 'createdAt'> & { id?: string }) {
    return c.id
      ? this.req<Client>(`/api/clients/${c.id}`, { method: 'PUT', body: JSON.stringify(c) })
      : this.req<Client>('/api/clients', { method: 'POST', body: JSON.stringify(c) })
  }
  createInvoice(inv: Omit<Invoice, 'id' | 'number'>) {
    return this.req<Invoice>('/api/invoices', { method: 'POST', body: JSON.stringify(inv) })
  }
  setInvoiceStatus(id: string, status: InvoiceStatus) {
    return this.req<Invoice>(`/api/invoices/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) })
  }
  saveProduct(p: Omit<Product, 'id'> & { id?: string }) {
    return p.id
      ? this.req<Product>(`/api/products/${p.id}`, { method: 'PUT', body: JSON.stringify(p) })
      : this.req<Product>('/api/products', { method: 'POST', body: JSON.stringify(p) })
  }
  adjustStock(id: string, delta: number) {
    return this.req<Product>(`/api/products/${id}/stock`, { method: 'PUT', body: JSON.stringify({ delta }) })
  }
  createOrder(o: Omit<Order, 'id' | 'number' | 'status'>) {
    return this.req<Order>('/api/orders', { method: 'POST', body: JSON.stringify(o) })
  }
  setOrderStatus(id: string, status: OrderStatus) {
    return this.req<Order>(`/api/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) })
  }
}

const apiUrl = import.meta.env.VITE_API_URL as string | undefined
export const source: DataSource = apiUrl ? new ApiSource(apiUrl.replace(/\/$/, '')) : new MockSource()
