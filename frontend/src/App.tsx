import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { DataProvider, useData } from './data/store'
import { Clients } from './pages/Clients'
import { Dashboard } from './pages/Dashboard'
import { Invoices } from './pages/Invoices'
import { Login } from './pages/Login'
import { Orders } from './pages/Orders'
import { Products } from './pages/Products'

function Routed() {
  const { user } = useData()
  if (!user) return <Login />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="clients" element={<Clients />} />
        <Route path="products" element={<Products />} />
        <Route path="orders" element={<Orders />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

// HashRouter keeps deep links working on static hosting such as GitHub Pages.
export default function App() {
  return (
    <DataProvider>
      <HashRouter>
        <Routed />
      </HashRouter>
    </DataProvider>
  )
}
