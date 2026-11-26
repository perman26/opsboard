export type Role = 'Admin' | 'Viewer'

export interface User {
  name: string
  email: string
  role: Role
}

export interface Client {
  id: string
  name: string
  company: string
  email: string
  phone: string
  city: string
  createdAt: string // ISO date
}

export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid' | 'Overdue'

export interface InvoiceLine {
  description: string
  quantity: number
  unitPrice: number
}

export interface Invoice {
  id: string
  number: string
  clientId: string
  issueDate: string
  dueDate: string
  status: InvoiceStatus
  lines: InvoiceLine[]
  taxRate: number // e.g. 0.18
  paidDate?: string
}

export interface Product {
  id: string
  sku: string
  name: string
  category: string
  price: number
  cost: number
  stock: number
  reorderLevel: number
}

export type OrderStatus = 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled'

export interface OrderLine {
  productId: string
  quantity: number
  unitPrice: number
}

export interface Order {
  id: string
  number: string
  clientId: string
  date: string
  status: OrderStatus
  lines: OrderLine[]
}

export interface Db {
  clients: Client[]
  invoices: Invoice[]
  products: Product[]
  orders: Order[]
}
