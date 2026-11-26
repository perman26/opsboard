import type { Client, Db, Invoice, InvoiceStatus, Order, OrderStatus, Product } from './types'

// Deterministic pseudo-random generator so every visitor sees the same demo data.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = mulberry32(42)
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min
const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)

const firstNames = ['Olivia', 'Liam', 'Emma', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Mia', 'Lucas', 'Amelia', 'Arjun', 'Priya', 'Daniel', 'Chloe', 'Omar', 'Grace', 'Leo']
const lastNames = ['Carter', 'Nguyen', 'Patel', 'Schmidt', 'Rossi', 'Kim', 'Walker', 'Fischer', 'Silva', 'Brooks', 'Moreau', 'Sharma', 'Hughes', 'Larsen']
const companies = ['Northwind Studio', 'Bluepeak Dental', 'Greenleaf Cafe', 'Harbor Logistics', 'Summit Fitness', 'Brightside Media', 'Oakline Interiors', 'Pixelcraft Labs', 'Riverbend Clinic', 'Sterling Legal', 'Maple & Co Bakery', 'Nova Retail', 'Clearwater Realty', 'Atlas Engineering', 'Juniper Salon', 'Quartz Analytics']
const cities = ['Austin', 'Toronto', 'London', 'Berlin', 'Sydney', 'Dublin', 'Seattle', 'Amsterdam', 'Singapore', 'Denver']

const catalog: Array<[string, string, number]> = [
  ['Wireless Barcode Scanner', 'Hardware', 89],
  ['Thermal Receipt Printer', 'Hardware', 149],
  ['POS Touch Terminal 15"', 'Hardware', 629],
  ['Cash Drawer Steel', 'Hardware', 119],
  ['Label Roll 58mm (x10)', 'Supplies', 24],
  ['Receipt Paper 80mm (x20)', 'Supplies', 32],
  ['Card Reader Mini', 'Hardware', 59],
  ['Shelf Price Tags (x500)', 'Supplies', 18],
  ['Inventory App License (1 yr)', 'Software', 240],
  ['Cloud Backup Plan (1 yr)', 'Software', 120],
  ['Setup & Training (2 h)', 'Services', 150],
  ['Priority Support (1 yr)', 'Services', 300],
  ['Tablet Stand Swivel', 'Accessories', 45],
  ['USB-C Hub 7-in-1', 'Accessories', 39],
]

const serviceLines = ['Website maintenance', 'Custom report development', 'API integration', 'UI/UX design sprint', 'Hosting & monitoring', 'Data migration', 'Consulting (hours)', 'Mobile app updates']

export function buildSeed(today = new Date()): Db {
  const clients: Client[] = companies.map((company, i) => {
    const first = pick(firstNames)
    const last = pick(lastNames)
    return {
      id: `c${i + 1}`,
      name: `${first} ${last}`,
      company,
      email: `${first.toLowerCase()}@${company.toLowerCase().replace(/[^a-z]/g, '')}.com`,
      phone: `+1 555 ${between(100, 999)} ${between(1000, 9999)}`,
      city: pick(cities),
      createdAt: iso(addDays(today, -between(60, 420))),
    }
  })

  const products: Product[] = catalog.map(([name, category, price], i) => {
    const reorderLevel = category === 'Software' || category === 'Services' ? 0 : between(5, 20)
    // A few items sit at or below their reorder level so the alerts have something to show.
    const lowStock = [1, 5, 6, 13].includes(i)
    return {
      id: `p${i + 1}`,
      sku: `${category.slice(0, 3).toUpperCase()}-${String(1001 + i)}`,
      name,
      category,
      price,
      cost: Math.round(price * (0.45 + rand() * 0.2)),
      stock: reorderLevel === 0 ? 999 : i === 6 ? 0 : lowStock ? between(1, reorderLevel) : between(reorderLevel + 10, 160),
      reorderLevel,
    }
  })

  const invoices: Invoice[] = []
  for (let m = 11; m >= 0; m--) {
    const count = between(5, 9) + (11 - m > 6 ? 2 : 0) // gentle growth
    for (let k = 0; k < count; k++) {
      const issue = addDays(new Date(today.getFullYear(), today.getMonth() - m, 1), between(0, 27))
      if (issue > today) continue
      const due = addDays(issue, 30)
      const lines = Array.from({ length: between(1, 3) }, () => ({
        description: pick(serviceLines),
        quantity: between(1, 10),
        unitPrice: pick([75, 90, 120, 150, 250, 400]),
      }))
      let status: InvoiceStatus
      const age = (today.getTime() - issue.getTime()) / 86_400_000
      if (age > 45) status = rand() < 0.93 ? 'Paid' : 'Overdue'
      else if (age > 30) status = rand() < 0.6 ? 'Paid' : 'Overdue'
      else status = rand() < 0.15 ? 'Draft' : rand() < 0.5 ? 'Paid' : 'Sent'
      invoices.push({
        id: '',
        number: '',
        clientId: pick(clients).id,
        issueDate: iso(issue),
        dueDate: iso(due),
        status,
        lines,
        taxRate: 0.1,
        paidDate: status === 'Paid' ? iso(addDays(issue, between(3, Math.max(4, Math.min(30, Math.floor(age)))))) : undefined,
      })
    }
  }

  // Number invoices in date order, like a real system would.
  invoices.sort((a, b) => a.issueDate.localeCompare(b.issueDate))
  invoices.forEach((inv, k) => {
    inv.id = `i${1040 + k}`
    inv.number = `INV-${1040 + k}`
  })

  const orders: Order[] = []
  let ordNo = 5200
  const stockItems = products.filter((p) => p.reorderLevel > 0)
  for (let d = 360; d >= 0; d -= between(2, 5)) {
    const date = addDays(today, -d)
    let status: OrderStatus = d > 10 ? 'Delivered' : d > 3 ? 'Shipped' : 'Pending'
    if (rand() < 0.06) status = 'Cancelled'
    orders.push({
      id: `o${ordNo}`,
      number: `SO-${ordNo++}`,
      clientId: pick(clients).id,
      date: iso(date),
      status,
      lines: Array.from({ length: between(1, 3) }, () => {
        const p = pick(rand() < 0.8 ? stockItems : products)
        return { productId: p.id, quantity: between(1, 6), unitPrice: p.price }
      }),
    })
  }

  return { clients, invoices: invoices.reverse(), products, orders: orders.reverse() }
}
