import type { Invoice, Order, Product } from './types'

export const invoiceSubtotal = (inv: Invoice) => inv.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0)
export const invoiceTotal = (inv: Invoice) => Math.round(invoiceSubtotal(inv) * (1 + inv.taxRate) * 100) / 100
export const orderTotal = (o: Order) => o.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0)
export const isLowStock = (p: Product) => p.reorderLevel > 0 && p.stock <= p.reorderLevel

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const fmtMoney = (n: number, cents = false) => (cents ? money2 : money).format(n)
export const fmtDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const todayIso = () => new Date().toISOString().slice(0, 10)
