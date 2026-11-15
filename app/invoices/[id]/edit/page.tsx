'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useParams } from 'next/navigation'
import { ArrowLeft, Save, Plus, Trash2 } from 'lucide-react'
import { Customer, Vehicle } from '@/lib/utils'

type EditItem = {
  description: string
  quantity: number
  unit_price: number
  vat_percent: number
  vat_amount: number
  total: number
}

export default function EditInvoicePage() {
  const supabase = createClient()
  const router = useRouter()
  const params = useParams()
  const id = params.id as string

  const [customers, setCustomers] = useState<Customer[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    customer_id: '',
    vehicle_id: '',
    date: '',
    due_date: '',
    notes: '',
  })
  const [items, setItems] = useState<EditItem[]>([])

  async function loadData() {
    setLoading(true)

    const { data: invoice } = await supabase
      .from('invoices').select('*').eq('id', id).single()

    if (invoice) {
      setInvoiceNumber(invoice.invoice_number)
      setForm({
        customer_id: invoice.customer_id,
        vehicle_id: invoice.vehicle_id || '',
        date: invoice.date,
        due_date: invoice.due_date || '',
        notes: invoice.notes || '',
      })
    }

    const { data: itemsData } = await supabase
      .from('invoice_items').select('*').eq('invoice_id', id)

    setItems((itemsData || []).map(i => ({
      description: i.description,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      vat_percent: Number(i.vat_percent),
      vat_amount: Number(i.vat_amount),
      total: Number(i.total),
    })))

    const { data: c } = await supabase.from('customers').select('*').order('name')
    const { data: v } = await supabase.from('vehicles').select('*').order('plate_number')
    setCustomers(c || [])
    setVehicles(v || [])
    setLoading(false)
  }

  function updateItem(index: number, field: string, value: string | number) {
    setItems(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: value }
      const item = updated[index]
      const sub = item.quantity * item.unit_price
      const vat = sub * (item.vat_percent / 100)
      updated[index].vat_amount = Math.round(vat * 100) / 100
      updated[index].total = Math.round((sub + vat) * 100) / 100
      return updated
    })
  }

  function addItem() {
    setItems(prev => [...prev, {
      description: '', quantity: 1, unit_price: 0, vat_percent: 21, vat_amount: 0, total: 0,
    }])
  }

  function removeItem(index: number) {
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unit_price, 0)
  const vatTotal = items.reduce((s, i) => s + i.vat_amount, 0)
  const grandTotal = items.reduce((s, i) => s + i.total, 0)

  async function handleSave() {
    if (!form.customer_id) { setError('Please select a customer.'); return }
    if (items.length === 0 || items.some(i => !i.description.trim())) {
      setError('All items must have a description.')
      return
    }

    setSaving(true)
    setError('')

    const { error: invErr } = await supabase
      .from('invoices')
      .update({
        customer_id: form.customer_id,
        vehicle_id: form.vehicle_id || null,
        date: form.date,
        due_date: form.due_date || null,
        notes: form.notes || null,
        subtotal: Math.round(subtotal * 100) / 100,
        vat_amount: Math.round(vatTotal * 100) / 100,
        total: Math.round(grandTotal * 100) / 100,
      })
      .eq('id', id)

    if (invErr) {
      setError('Failed to update invoice.')
      setSaving(false)
      return
    }

    await supabase.from('invoice_items').delete().eq('invoice_id', id)
    const { error: itemsErr } = await supabase.from('invoice_items').insert(
      items.map(i => ({ invoice_id: id, ...i }))
    )

    if (itemsErr) {
      setError('Failed to save invoice items.')
      setSaving(false)
      return
    }

    router.push(`/invoices/${id}`)
  }

  useEffect(() => { loadData() }, [id])

  if (loading) return <div className="text-center py-16 text-gray-400">Loading...</div>

  const inputCls = 'w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500'
  const smallCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500'

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b shadow-sm sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push(`/invoices/${id}`)}
              className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-gray-900">Edit {invoiceNumber}</h1>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-300 text-white rounded-lg font-medium"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        <div className="bg-white rounded-xl border shadow-sm p-6">
          <h2 className="font-bold text-gray-900 mb-4">Invoice Details</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Customer *</label>
              <select value={form.customer_id} className={inputCls}
                onChange={e => setForm(p => ({ ...p, customer_id: e.target.value }))}>
                <option value="">Select a customer...</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Vehicle (optional)</label>
              <select value={form.vehicle_id} className={inputCls}
                onChange={e => setForm(p => ({ ...p, vehicle_id: e.target.value }))}>
                <option value="">No vehicle</option>
                {vehicles.map(v => <option key={v.id} value={v.id}>{v.plate_number} — {v.company}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Invoice Date *</label>
              <input type="date" value={form.date} className={inputCls}
                onChange={e => setForm(p => ({ ...p, date: e.target.value }))} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Due Date</label>
              <input type="date" value={form.due_date} className={inputCls}
                onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Notes</label>
              <textarea rows={2} value={form.notes} className={inputCls + ' resize-none'}
                onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900">Invoice Items</h2>
            <button onClick={addItem}
              className="flex items-center gap-2 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium">
              <Plus className="w-4 h-4" /> Add line
            </button>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-12 gap-2 text-xs font-bold text-gray-500 px-1">
              <div className="col-span-5">Description</div>
              <div className="col-span-2 text-right">Qty</div>
              <div className="col-span-2 text-right">Unit price</div>
              <div className="col-span-2 text-right">Total</div>
              <div className="col-span-1"></div>
            </div>

            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-5">
                  <input type="text" value={item.description} className={smallCls}
                    onChange={e => updateItem(index, 'description', e.target.value)} />
                </div>
                <div className="col-span-2">
                  <input type="number" value={item.quantity} className={smallCls + ' text-right'}
                    onChange={e => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="col-span-2">
                  <input type="number" step="0.01" value={item.unit_price} className={smallCls + ' text-right'}
                    onChange={e => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="col-span-2 text-right font-medium text-sm text-gray-900 pr-1">
                  {item.total.toFixed(2)} €
                </div>
                <div className="col-span-1 flex justify-center">
                  {items.length > 1 && (
                    <button onClick={() => removeItem(index)}
                      className="p-1 text-gray-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t space-y-2">
            <div className="flex justify-between text-sm text-gray-600">
              <span>Subtotal</span><span>{subtotal.toFixed(2)} €</span>
            </div>
            <div className="flex justify-between text-sm text-gray-600">
              <span>VAT (21%)</span><span>{vatTotal.toFixed(2)} €</span>
            </div>
            <div className="flex justify-between text-lg font-bold text-gray-900 pt-2 border-t">
              <span>Total</span><span>{grandTotal.toFixed(2)} €</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}
      </div>
    </div>
  )
}