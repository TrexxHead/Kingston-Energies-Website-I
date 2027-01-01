'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Modal from '../ui/Modal'
import TextInput from '../ui/TextInput'
import CustomerPicker, { type CrmCustomer, type CustomerMode } from './CustomerPicker'
import HoldToConfirm from '../ui/HoldToConfirm'
import TypeToConfirm from '../ui/TypeToConfirm'
import { cardStyle, h3Style } from '../ui/card'
import { fmt } from '../mockData'
import { PIPELINE, stageEmailsOnMove } from '@/lib/pipeline'

type OrderStatus = 'PENDING' | 'PACKED' | 'OUT' | 'DONE' | 'CANCELLED'

type OrderChannel = 'WEBSITE' | 'WHATSAPP' | 'INSTAGRAM' | 'FACE_TO_FACE' | 'PHONE' | 'OTHER'

interface Order {
  id: string
  orderNo: string
  customerName: string
  company: string | null
  companyTrn: string | null
  status: OrderStatus
  source: OrderChannel
  contact: string | null
  registered: boolean
  email: string | null
  phone: string | null
  shippingAddress: string | null
  cancelReason: string | null
  stage: number
  estimatedDelivery: string | null
  delayed: boolean
  delayReason: string | null
  delayedAt: string | null
  events: { id: string; type: string; label: string | null; note: string | null; adminOnly: boolean; at: string }[]
  paymentMethod: string | null
  paid: boolean
  invoiced: boolean
  hasProofOfPayment: boolean
  total: number
  itemCount: number
  date: string
  createdAt: string
  items: { id: string; productId: string | null; name: string; qty: number; price: number }[]
}

const PAYMENT_LABEL: Record<string, string> = {
  bank: 'Bank transfer', lynk: 'Lynk', paypal: 'PayPal', card: 'Card', cod: 'Cash on delivery',
}

const CHANNEL: Record<OrderChannel, { label: string; tone: 'green' | 'grey' | 'blue' | 'orange' } | null> = {
  WEBSITE: null,
  WHATSAPP: { label: 'WhatsApp', tone: 'green' },
  INSTAGRAM: { label: 'Instagram', tone: 'grey' },
  FACE_TO_FACE: { label: 'Face to face', tone: 'blue' },
  PHONE: { label: 'Phone call', tone: 'orange' },
  OTHER: { label: 'Other', tone: 'grey' },
}

const SOURCE_OPTIONS: { id: OrderChannel; label: string }[] = [
  { id: 'WEBSITE', label: 'Website' },
  { id: 'INSTAGRAM', label: 'Instagram' },
  { id: 'WHATSAPP', label: 'WhatsApp' },
  { id: 'FACE_TO_FACE', label: 'Face to face' },
  { id: 'PHONE', label: 'Phone call' },
  { id: 'OTHER', label: 'Other' },
]

const COLUMNS: { id: OrderStatus; label: string }[] = [
  { id: 'PENDING', label: 'Pending' },
  { id: 'PACKED', label: 'Packed' },
  { id: 'OUT', label: 'Out for delivery' },
  { id: 'DONE', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

// A column only shows this many cards before folding the rest behind
// "View all" — otherwise a column with hundreds of completed orders grows
// the whole board instead of staying a fixed-height glance.
const COLUMN_CARD_LIMIT = 6

function monthKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

/** Groups the order-detail modal into named sections instead of one long stack of rows. */
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-text-subtle)' }}>
      {children}
    </span>
  )
}

export default function OrdersSection() {
  const [orders, setOrders] = useState<Order[]>([])
  const [dragId, setDragId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Order | null>(null)
  const [customerNote, setCustomerNote] = useState('')
  const [internalNote, setInternalNote] = useState('')
  const [stageBusy, setStageBusy] = useState(false)
  const [expandedColumn, setExpandedColumn] = useState<OrderStatus | null>(null)
  const [refundMonth, setRefundMonth] = useState<string>('ALL')
  const [boardMonth, setBoardMonth] = useState<string>('ALL')
  const [noteDraft, setNoteDraft] = useState('')
  const [noteBusy, setNoteBusy] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [newBusy, setNewBusy] = useState(false)
  const [newError, setNewError] = useState('')
  const [newOrder, setNewOrder] = useState({
    customerName: '', company: '', companyTrn: '', contact: '', email: '', phone: '', shippingAddress: '',
    source: 'FACE_TO_FACE' as OrderChannel, paymentMethod: '', paid: false, orderDate: '',
  })
  const [customerMode, setCustomerMode] = useState<CustomerMode>('new')
  const [linkedCustomer, setLinkedCustomer] = useState<CrmCustomer | null>(null)
  const [newItems, setNewItems] = useState([{ name: '', price: '', qty: '1' }])
  const [products, setProducts] = useState<{ id: string; name: string; price: number; salePrice: number | null }[]>([])
  const [suggestFor, setSuggestFor] = useState<number | null>(null)
  const [delayBusy, setDelayBusy] = useState(false)
  const [delayReasonDraft, setDelayReasonDraft] = useState('')
  const [showDelayForm, setShowDelayForm] = useState(false)
  const [swapForItem, setSwapForItem] = useState<string | null>(null)
  const [swapQuery, setSwapQuery] = useState('')
  const [swapBusy, setSwapBusy] = useState(false)
  const [editQty, setEditQty] = useState('')
  const [editName, setEditName] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [removeBusy, setRemoveBusy] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [addMode, setAddMode] = useState<'product' | 'manual'>('product')
  const [addQuery, setAddQuery] = useState('')
  const [addProductId, setAddProductId] = useState<string | null>(null)
  const [addQty, setAddQty] = useState('1')
  const [addName, setAddName] = useState('')
  const [addPrice, setAddPrice] = useState('')
  const [addBusy, setAddBusy] = useState(false)
  const [adjustingDate, setAdjustingDate] = useState(false)
  const [dateInput, setDateInput] = useState('')
  const [dateSaving, setDateSaving] = useState(false)
  const [dateError, setDateError] = useState('')
  const [proofUploading, setProofUploading] = useState(false)
  const [proofError, setProofError] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/orders')
    if (res.ok) setOrders((await res.json()).orders)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Loaded once, on demand, when the "New order" form's item picker is first
  // needed — the same catalog Inventory manages, so a manual order always
  // reflects real products and their current price.
  const loadProducts = useCallback(async () => {
    if (products.length) return
    const res = await fetch('/api/admin/products')
    if (res.ok) setProducts((await res.json()).products)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (newOpen) loadProducts()
  }, [newOpen, loadProducts])

  useEffect(() => {
    if (detail) loadProducts()
    setShowDelayForm(false)
    setDelayReasonDraft('')
    setSwapForItem(null)
    setSwapQuery('')
  }, [detail, loadProducts])

  const refreshDetail = useCallback(async (id: string) => {
    const res = await fetch('/api/admin/orders')
    if (!res.ok) return
    const d = await res.json()
    setOrders(d.orders)
    setDetail(d.orders.find((o: Order) => o.id === id) ?? null)
  }, [])

  const setDelay = async (id: string, delayed: boolean, reason?: string) => {
    setDelayBusy(true)
    const res = await fetch(`/api/admin/orders/${id}/delay`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delayed, reason }),
    })
    setDelayBusy(false)
    if (res.ok) {
      setShowDelayForm(false)
      setDelayReasonDraft('')
      refreshDetail(id)
    }
  }

  const swapItem = async (orderId: string, itemId: string, productId: string, qty?: number) => {
    setSwapBusy(true)
    const res = await fetch(`/api/admin/orders/${orderId}/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, ...(qty ? { qty } : {}) }),
    })
    setSwapBusy(false)
    if (res.ok) {
      setSwapForItem(null)
      setSwapQuery('')
      setEditQty('')
      refreshDetail(orderId)
    } else {
      const d = await res.json().catch(() => ({}))
      window.alert(d.error ?? 'Could not swap that item.')
    }
  }

  const removeItem = async (orderId: string, itemId: string) => {
    setRemoveBusy(true)
    const res = await fetch(`/api/admin/orders/${orderId}/items/${itemId}`, { method: 'DELETE' })
    setRemoveBusy(false)
    if (res.ok) {
      setSwapForItem(null)
      setSwapQuery('')
      setEditQty('')
      refreshDetail(orderId)
    } else {
      const d = await res.json().catch(() => ({}))
      window.alert(d.error ?? 'Could not remove that item.')
    }
  }

  const editManualLine = async (orderId: string, itemId: string, name: string, price: number) => {
    setSwapBusy(true)
    const res = await fetch(`/api/admin/orders/${orderId}/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, price }),
    })
    setSwapBusy(false)
    if (res.ok) {
      setSwapForItem(null)
      refreshDetail(orderId)
    } else {
      const d = await res.json().catch(() => ({}))
      window.alert(d.error ?? 'Could not update that line.')
    }
  }

  const addOrderLine = async (orderId: string) => {
    setAddBusy(true)
    const body =
      addMode === 'product' && addProductId
        ? { productId: addProductId, qty: Math.max(1, Number(addQty) || 1) }
        : { name: addName.trim(), price: Number(addPrice) || 0, qty: Math.max(1, Number(addQty) || 1) }
    const res = await fetch(`/api/admin/orders/${orderId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setAddBusy(false)
    if (res.ok) {
      setAddOpen(false)
      setAddQuery('')
      setAddProductId(null)
      setAddQty('1')
      setAddName('')
      setAddPrice('')
      refreshDetail(orderId)
    } else {
      const d = await res.json().catch(() => ({}))
      window.alert(d.error ?? 'Could not add that line.')
    }
  }

  const [mergeBusy, setMergeBusy] = useState(false)

  const mergeOrder = async (keepId: string, mergeId: string) => {
    // Confirmation is the hold gesture at the call site, not a dialog here.
    setMergeBusy(true)
    const res = await fetch('/api/admin/orders/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keepId, mergeIds: [mergeId] }),
    })
    setMergeBusy(false)
    if (res.ok) {
      refreshDetail(keepId)
    } else {
      const d = await res.json().catch(() => ({}))
      window.alert(d.error ?? 'Could not merge those orders.')
    }
  }

  const setStatus = async (id: string, status: OrderStatus) => {
    // optimistic update
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
    await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    load()
  }

  const [invoiceMsg, setInvoiceMsg] = useState('')
  const [paidBusy, setPaidBusy] = useState(false)

  const sendInvoice = async (id: string) => {
    setInvoiceMsg('Sending…')
    const res = await fetch(`/api/admin/orders/${id}/invoice`, { method: 'POST' })
    if (res.ok) {
      const { sent, to } = await res.json()
      setInvoiceMsg(sent ? `Invoice emailed to ${to}` : to ? 'Email provider not configured: use WhatsApp invoice instead' : 'No email on file: use WhatsApp invoice to send it to their phone')
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, invoiced: true } : o)))
      setDetail((d) => (d && d.id === id ? { ...d, invoiced: true } : d))
    } else {
      setInvoiceMsg('Could not send invoice')
    }
  }

  // WhatsApp: the server mints a fresh signed invoice link, builds the
  // message and logs it; we open WhatsApp on the customer's chat with it
  // filled in, and staff press send there.
  const [waBusy, setWaBusy] = useState(false)
  const prepareInvoiceLink = async (id: string, phone?: string): Promise<{ url: string | null; link: string; to: string | null; kind: string } | null> => {
    const res = await fetch(`/api/admin/orders/${id}/whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ via: 'link', ...(phone ? { phone } : {}) }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) return data
    if (data.needsPhone) {
      const entered = window.prompt(`${data.error} Enter the customer’s WhatsApp number:`, phone ?? '')
      return entered?.trim() ? prepareInvoiceLink(id, entered.trim()) : null
    }
    setInvoiceMsg(data.error ?? 'Could not prepare the WhatsApp message')
    return null
  }
  const sendWhatsApp = async (id: string, hasPhone: boolean) => {
    if (waBusy) return
    // Ask for a number first if the order has none, then open the tab inside
    // the click (browsers block tabs opened after a network wait).
    let phone: string | undefined
    if (!hasPhone) {
      const entered = window.prompt('This order has no phone number. Enter the customer’s WhatsApp number:')
      if (!entered?.trim()) return
      phone = entered.trim()
    }
    const tab = window.open('', '_blank')
    setWaBusy(true)
    setInvoiceMsg('Opening WhatsApp…')
    const res = await fetch(`/api/admin/orders/${id}/whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(phone ? { phone } : {}),
    })
    const r = await res.json().catch(() => ({}))
    setWaBusy(false)
    if (!res.ok) {
      tab?.close()
      setInvoiceMsg(r.error ?? 'Could not prepare the WhatsApp message')
      // The contact on file wasn't a phone number (e.g. an Instagram handle): ask for one.
      if (r.needsPhone && !phone) sendWhatsApp(id, false)
      return
    }
    if (tab) {
      tab.opener = null
      tab.location.href = r.url
    } else {
      // Pop-ups blocked: show the link to open by hand rather than leaving the dashboard.
      setInvoiceMsg('')
      window.prompt('Pop-ups are blocked. Open this link to send on WhatsApp:', r.url)
    }
    setInvoiceMsg(`WhatsApp opened for ${r.to} with the ${r.kind} link: press send there.`)
    refreshDetail(id)
  }
  const copyInvoiceLink = async (id: string) => {
    if (waBusy) return
    setWaBusy(true)
    const r = await prepareInvoiceLink(id)
    setWaBusy(false)
    if (!r) return
    try {
      await navigator.clipboard.writeText(r.link)
      setInvoiceMsg(`${r.kind === 'receipt' ? 'Receipt' : 'Invoice'} link copied: paste it into any chat or SMS.`)
    } catch {
      window.prompt('Copy this link:', r.link)
    }
    refreshDetail(id)
  }

  const setPaid = async (id: string, paid: boolean) => {
    // Payment state is high-impact — marking paid emails the customer an
    // invoice, and unmarking it reopens a closed payment. Confirm both ways,
    // and guard against a double-click firing the mutation twice.
    if (paidBusy) return
    const verb = paid ? 'Mark this order as paid? This emails the customer an invoice.' : 'Mark this order as unpaid?'
    if (!confirm(verb)) return
    setPaidBusy(true)
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, paid } : o)))
    setDetail((d) => (d && d.id === id ? { ...d, paid } : d))
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paid }),
    })
    // Surface the auto-issued invoice result when marking paid.
    if (res.ok && paid) {
      const { invoice } = await res.json().catch(() => ({}))
      if (invoice?.sent) setInvoiceMsg(`Paid: invoice emailed to ${invoice.to}`)
      else if (invoice) setInvoiceMsg('Paid: send the receipt with WhatsApp receipt, or View invoice to share it')
    }
    setPaidBusy(false)
    load()
  }

  const [paymentMethodBusy, setPaymentMethodBusy] = useState(false)
  const [editingPaymentMethod, setEditingPaymentMethod] = useState(false)

  const setPaymentMethod = async (id: string, paymentMethod: string) => {
    setPaymentMethodBusy(true)
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentMethod }),
    })
    if (res.ok) {
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, paymentMethod } : o)))
      setDetail((d) => (d && d.id === id ? { ...d, paymentMethod } : d))
      setEditingPaymentMethod(false)
    }
    setPaymentMethodBusy(false)
  }

  const saveOrderDate = async (id: string) => {
    if (!dateInput) return
    setDateError('')
    setDateSaving(true)
    const res = await fetch(`/api/admin/orders/${id}/date`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: dateInput }),
    })
    setDateSaving(false)
    if (!res.ok) {
      setDateError((await res.json().catch(() => ({}))).error ?? 'Could not adjust the date.')
      return
    }
    setAdjustingDate(false)
    setDateInput('')
    load()
  }

  const uploadProof = async (id: string, file: File) => {
    setProofError('')
    setProofUploading(true)
    const body = new FormData()
    body.append('file', file)
    const res = await fetch(`/api/admin/orders/${id}/proof`, { method: 'POST', body })
    setProofUploading(false)
    if (!res.ok) {
      setProofError((await res.json().catch(() => ({}))).error ?? 'Could not attach that file.')
      return
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, hasProofOfPayment: true } : o)))
    setDetail((d) => (d && d.id === id ? { ...d, hasProofOfPayment: true } : d))
  }

  const resetNewOrder = () => {
    setNewOrder({ customerName: '', company: '', companyTrn: '', contact: '', email: '', phone: '', shippingAddress: '', source: 'FACE_TO_FACE', paymentMethod: '', paid: false, orderDate: '' })
    setCustomerMode('new')
    setLinkedCustomer(null)
    setNewItems([{ name: '', price: '', qty: '1' }])
    setNewError('')
  }

  const createOrder = async () => {
    setNewError('')
    const items = newItems
      .filter((i) => i.name.trim())
      .map((i) => ({ name: i.name.trim(), price: Number(i.price) || 0, qty: Math.max(1, Number(i.qty) || 1) }))
    const company = newOrder.company.trim()
    // A company order may have no named contact: it's then billed to the company alone.
    const customerName = newOrder.customerName.trim() || (company && (customerMode === 'company' || linkedCustomer?.company) ? company : '')
    if (customerMode === 'existing' && !linkedCustomer) return setNewError('Pick a customer from the list, or switch to New customer.')
    if (customerMode === 'company' && !company) return setNewError('Enter the company name.')
    if (!customerName) return setNewError('Enter the customer’s name.')
    if (items.length === 0) return setNewError('Add at least one item.')

    setNewBusy(true)
    const res = await fetch('/api/admin/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName,
        company: company || undefined,
        companyTrn: company ? newOrder.companyTrn.trim() || undefined : undefined,
        contact: newOrder.contact.trim() || undefined,
        email: newOrder.email.trim() || undefined,
        phone: newOrder.phone.trim() || undefined,
        shippingAddress: newOrder.shippingAddress.trim() || undefined,
        source: newOrder.source,
        paymentMethod: newOrder.paymentMethod || undefined,
        paid: newOrder.paid,
        orderDate: newOrder.orderDate || undefined,
        items,
      }),
    })
    const data = await res.json().catch(() => ({}))
    setNewBusy(false)
    if (!res.ok) {
      setNewError(data.error ?? 'Could not create the order.')
      return
    }
    setNewOpen(false)
    resetNewOrder()
    load()
  }

  const deleteOrder = async (id: string) => {
    // Confirmation is the hold gesture itself at the call site, not a dialog here.
    const res = await fetch(`/api/admin/orders/${id}`, { method: 'DELETE' })
    if (res.ok) {
      setOrders((prev) => prev.filter((o) => o.id !== id))
      setDetail(null)
    }
  }

  const updateStage = async (id: string, body: { stage?: number; advance?: boolean; customerNote?: string; internalNote?: string }) => {
    setStageBusy(true)
    const res = await fetch(`/api/admin/orders/${id}/stage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setStageBusy(false)
    if (res.ok) {
      setCustomerNote('')
      setInternalNote('')
      const fresh = await fetch('/api/admin/orders')
      if (fresh.ok) {
        const next: Order[] = (await fresh.json()).orders
        setOrders(next)
        setDetail((d) => (d ? next.find((o) => o.id === d.id) ?? null : d))
      }
    }
  }

  const handleDrop = (target: OrderStatus) => {
    if (dragId) {
      const dragged = orders.find((o) => o.id === dragId)
      if (dragged && dragged.status !== target) setStatus(dragId, target)
    }
    setDragId(null)
  }

  const openDetail = (card: Order) => {
    setInvoiceMsg('')
    setCustomerNote('')
    setInternalNote('')
    setNoteDraft('')
    setEditingPaymentMethod(false)
    setDetail(card)
  }

  const addNote = async (id: string) => {
    const note = noteDraft.trim()
    if (!note) return
    setNoteBusy(true)
    const res = await fetch(`/api/admin/orders/${id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    })
    setNoteBusy(false)
    if (res.ok) {
      setNoteDraft('')
      const fresh = await fetch('/api/admin/orders')
      if (fresh.ok) {
        const next: Order[] = (await fresh.json()).orders
        setOrders(next)
        setDetail((d) => (d ? next.find((o) => o.id === d.id) ?? null : d))
      }
    }
  }

  const cancelled = orders.filter((o) => o.status === 'CANCELLED')
  const cancelledMonths = Array.from(new Set(cancelled.map((o) => monthKey(o.createdAt)))).sort().reverse()
  const visibleCancelled = refundMonth === 'ALL' ? cancelled : cancelled.filter((o) => monthKey(o.createdAt) === refundMonth)

  // Which months actually have orders — newest first, like the Finance Calendar.
  const boardMonths = Array.from(new Set(orders.map((o) => monthKey(o.createdAt)))).sort().reverse()
  const boardOrders = boardMonth === 'ALL' ? orders : orders.filter((o) => monthKey(o.createdAt) === boardMonth)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: 0 }}>
          Drag a card to move it between stages. Click a card for details.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {boardMonths.length > 0 && (
            <select
              value={boardMonth}
              onChange={(e) => setBoardMonth(e.target.value)}
              aria-label="Month"
              style={{ height: 34, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 9, fontSize: 12.5, background: 'var(--color-surface)', color: 'var(--color-text)' }}
            >
              <option value="ALL">All time ({orders.length})</option>
              {boardMonths.map((m) => (
                <option key={m} value={m}>{monthLabel(m)} ({orders.filter((o) => monthKey(o.createdAt) === m).length})</option>
              ))}
            </select>
          )}
          <Button size="sm" variant="primary" onClick={() => setNewOpen(true)} iconRight={<Plus size={14} />}>
            New order
          </Button>
        </div>
      </div>

      <div className="kad-kanban" role="region" aria-label="Order board" tabIndex={0} style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 14, alignItems: 'start' }}>
        {COLUMNS.map((col) => {
          const cards = boardOrders.filter((o) => o.status === col.id)
          const visible = cards.slice(0, COLUMN_CARD_LIMIT)
          const hiddenCount = cards.length - visible.length
          return (
            <div
              key={col.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(col.id)}
              style={{ background: 'var(--ke-gray-50,#f5f7f5)', borderRadius: 14, padding: 12, minHeight: 120 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 4px 10px' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12.5 }}>{col.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-muted)' }}>{cards.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {visible.map((card) => (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={() => setDragId(card.id)}
                    onClick={() => openDetail(card)}
                    style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 11, padding: '11px 12px', cursor: 'grab', boxShadow: 'var(--shadow-sm)' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12.5 }}>{card.orderNo}</span>
                      {CHANNEL[card.source] && <Badge tone={CHANNEL[card.source]!.tone}>{CHANNEL[card.source]!.label}</Badge>}
                      <Badge tone={card.registered ? 'blue' : 'grey'}>{card.registered ? 'Registered' : 'Guest'}</Badge>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 3 }}>{card.company && card.company !== card.customerName ? `${card.company} · ${card.customerName}` : card.customerName}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--color-text-muted)' }}>{card.itemCount} items</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!card.paid && card.status !== 'CANCELLED' && <Badge tone="orange">Unpaid</Badge>}
                        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13 }}>{fmt(card.total)}</span>
                      </span>
                    </div>
                  </div>
                ))}
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpandedColumn(col.id)}
                    style={{
                      width: '100%', textAlign: 'center', padding: '9px 10px', borderRadius: 11, border: '1px dashed var(--color-border-strong)',
                      background: 'transparent', color: 'var(--color-text-muted)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
                    }}
                  >
                    View all {cards.length} ({hiddenCount} more)
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div style={{ ...cardStyle, marginTop: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h3 style={{ ...h3Style, margin: 0 }}>Refunds &amp; returns</h3>
          {cancelledMonths.length > 0 && (
            <select
              value={refundMonth}
              onChange={(e) => setRefundMonth(e.target.value)}
              aria-label="Month of refunds"
              style={{ height: 32, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 9, fontSize: 12.5, background: 'var(--color-surface)', color: 'var(--color-text)' }}
            >
              <option value="ALL">All time ({cancelled.length})</option>
              {cancelledMonths.map((m) => (
                <option key={m} value={m}>{monthLabel(m)} ({cancelled.filter((o) => monthKey(o.createdAt) === m).length})</option>
              ))}
            </select>
          )}
        </div>
        {visibleCancelled.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: '10px 0 0' }}>
            {cancelled.length === 0 ? 'No cancelled orders right now.' : 'Nothing cancelled in this month.'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
            {visibleCancelled.map((o) => (
              <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13 }}>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)', width: 70 }}>{o.orderNo}</span>
                <span style={{ flex: 1, cursor: 'pointer' }} onClick={() => openDetail(o)}>{o.customerName} · {fmt(o.total)}</span>
                <Badge tone="orange">Cancelled</Badge>
                <Button variant="outline" size="sm" onClick={() => setStatus(o.id, 'PENDING')}>Restore</Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {expandedColumn && (
        <Modal
          title={`${COLUMNS.find((c) => c.id === expandedColumn)?.label} (${orders.filter((o) => o.status === expandedColumn).length})`}
          onClose={() => setExpandedColumn(null)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}>
            {orders.filter((o) => o.status === expandedColumn).map((o) => (
              <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
                <span
                  style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}
                  onClick={() => { setExpandedColumn(null); openDetail(o) }}
                >
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--color-text-muted)', width: 68, flexShrink: 0 }}>{o.orderNo}</span>
                  <span style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.customerName}</span>
                  <span style={{ fontSize: 11, color: 'var(--color-text-subtle)', flexShrink: 0 }}>{o.date}</span>
                </span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12.5, flexShrink: 0 }}>{fmt(o.total)}</span>
                <select
                  value={o.status}
                  onChange={(e) => setStatus(o.id, e.target.value as OrderStatus)}
                  style={{ height: 30, padding: '0 8px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 11.5, background: 'var(--color-surface)', flexShrink: 0 }}
                >
                  {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {detail && (() => {
        const possibleDuplicates = detail.status === 'PENDING'
          ? orders.filter((o) => o.id !== detail.id && o.status === 'PENDING' && o.customerName.trim().toLowerCase() === detail.customerName.trim().toLowerCase())
          : []
        return (
        <Modal title={`Order ${detail.orderNo}`} onClose={() => { setDetail(null); setAdjustingDate(false); setDateError(''); setProofError('') }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <SectionLabel>Order</SectionLabel>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Placed</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 600 }}>{detail.date}</span>
                {!adjustingDate && (
                  <button
                    type="button"
                    onClick={() => { setAdjustingDate(true); setDateInput(detail.createdAt.slice(0, 10)); setDateError('') }}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 11.5, fontWeight: 600, color: 'var(--color-primary-strong)' }}
                  >
                    Adjust
                  </button>
                )}
              </span>
            </div>

            {adjustingDate && (
              <div style={{ padding: 10, borderRadius: 10, border: '1px solid var(--color-border)', background: 'var(--ke-gray-50,#fafafa)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ fontSize: 11.5, color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.5 }}>
                  This changes when the order shows as placed. It will not move any revenue or cost entries already posted to the ledger for this order.
                </p>
                <input
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--color-border)', fontSize: 13 }}
                />
                <TypeToConfirm
                  word="adjust"
                  label="Save new date"
                  busyLabel="Saving…"
                  disabled={dateSaving}
                  onConfirm={() => saveOrderDate(detail.id)}
                />
                {dateError && <p style={{ fontSize: 12, color: 'var(--color-danger)', margin: 0 }}>{dateError}</p>}
                <button
                  type="button"
                  onClick={() => { setAdjustingDate(false); setDateError('') }}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 11.5, color: 'var(--color-text-subtle)', alignSelf: 'flex-start' }}
                >
                  Cancel
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Status</span>
              <span style={{ fontWeight: 600 }}>{COLUMNS.find((c) => c.id === detail.status)?.label}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Source</span>
              <span style={{ fontWeight: 600 }}>{CHANNEL[detail.source]?.label ?? 'Website'}</span>
            </div>
          </div>

          {possibleDuplicates.length > 0 && (
            <div style={{ background: 'var(--color-warning-soft)', border: '1px solid var(--ke-sun-300,#fdb813)', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-warning-strong)' }}>
                Possible duplicate{possibleDuplicates.length === 1 ? '' : 's'} from {detail.customerName}
              </span>
              {possibleDuplicates.map((dup) => (
                <div key={dup.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }}>
                  <span>{dup.orderNo} · {dup.itemCount} item{dup.itemCount === 1 ? '' : 's'} · {fmt(dup.total)}{!dup.paid && ' · Unpaid'}</span>
                  <HoldToConfirm
                    label="Hold to combine"
                    holdingLabel="Combining…"
                    disabled={mergeBusy}
                    onConfirm={() => mergeOrder(detail.id, dup.id)}
                  />
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
            <SectionLabel>Customer</SectionLabel>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{detail.customerName}</span>
              <Badge tone={detail.registered ? 'blue' : 'grey'} dot>{detail.registered ? 'Registered' : 'Guest'}</Badge>
            </div>
            {detail.company && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Company</span>
                <span style={{ fontWeight: 600, textAlign: 'right' }}>
                  {detail.company}
                  {detail.companyTrn ? <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}> · TRN {detail.companyTrn}</span> : null}
                </span>
              </div>
            )}
            {detail.email && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Email</span>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail.email}</span>
              </div>
            )}
            {(detail.phone || detail.contact) && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Phone</span>
                <span style={{ fontWeight: 600 }}>{detail.phone ?? detail.contact}</span>
              </div>
            )}
            {detail.shippingAddress && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Ship to</span>
                <span style={{ fontWeight: 600, textAlign: 'right' }}>{detail.shippingAddress}</span>
              </div>
            )}
          </div>
          {detail.delayed && (
            <div style={{ background: 'var(--color-warning-soft)', border: '1px solid var(--ke-sun-300,#fdb813)', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'var(--color-warning-strong)' }}>
                <Badge tone="orange" dot>Exception · Delayed</Badge>
              </span>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-warning-strong)' }}>{detail.delayReason}</p>
              <div>
                <Button size="sm" variant="outline" onClick={() => setDelay(detail.id, false)} disabled={delayBusy}>
                  {delayBusy ? 'Saving…' : 'Mark delay resolved'}
                </Button>
              </div>
            </div>
          )}
          {!detail.delayed && detail.status !== 'CANCELLED' && (
            <div>
              {showDelayForm ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <textarea
                    value={delayReasonDraft}
                    onChange={(e) => setDelayReasonDraft(e.target.value)}
                    placeholder="Reason for the delay — shown to the customer (e.g. out of stock, awaiting supplier)"
                    rows={2}
                    maxLength={400}
                    style={{ width: '100%', resize: 'vertical', fontSize: 12.5, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)', fontFamily: 'inherit' }}
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button size="sm" onClick={() => setDelay(detail.id, true, delayReasonDraft.trim())} disabled={delayBusy || !delayReasonDraft.trim()}>
                      {delayBusy ? 'Saving…' : 'Confirm delay'}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setShowDelayForm(false)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setShowDelayForm(true)}>Defer this order</Button>
              )}
            </div>
          )}
          {detail.status === 'CANCELLED' && detail.cancelReason && (
            <div style={{ background: 'var(--color-danger-soft)', border: '1px solid var(--color-danger)', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <Badge tone="grey" dot>Exception · Cancelled</Badge>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-danger)' }}>{detail.cancelReason}</p>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
            <SectionLabel>Payment</SectionLabel>
            {editingPaymentMethod ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <select
                  defaultValue={detail.paymentMethod ?? ''}
                  onChange={(e) => setPaymentMethod(detail.id, e.target.value)}
                  disabled={paymentMethodBusy}
                  style={detailSelect}
                >
                  <option value="" disabled>Choose a method…</option>
                  {Object.entries(PAYMENT_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                <Button size="sm" variant="outline" onClick={() => setEditingPaymentMethod(false)} disabled={paymentMethodBusy}>Cancel</Button>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>{detail.paymentMethod ? PAYMENT_LABEL[detail.paymentMethod] ?? detail.paymentMethod : 'N/A'}</span>
                  <button
                    type="button"
                    onClick={() => setEditingPaymentMethod(true)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: 'var(--color-primary-strong)', padding: 0 }}
                  >
                    Change
                  </button>
                </span>
                {detail.paid ? <Badge tone="green" dot>Paid</Badge> : <Badge tone="orange" dot>Unpaid</Badge>}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <a href={`/api/admin/orders/${detail.id}/invoice`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                  <Button size="sm" variant="outline">View invoice</Button>
                </a>
                <Button size="sm" variant="outline" onClick={() => sendInvoice(detail.id)}>
                  {detail.invoiced ? 'Resend invoice' : 'Send invoice'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => sendWhatsApp(detail.id, Boolean(detail.phone || detail.contact))} disabled={waBusy}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <WhatsAppGlyph />
                    {detail.paid ? 'WhatsApp receipt' : 'WhatsApp invoice'}
                  </span>
                </Button>
                <Button size="sm" variant="outline" onClick={() => copyInvoiceLink(detail.id)} disabled={waBusy}>
                  Copy link
                </Button>
                {detail.hasProofOfPayment && (
                  <a href={`/api/admin/orders/${detail.id}/proof`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                    <Button size="sm" variant="outline">View proof of payment</Button>
                  </a>
                )}
                <label
                  style={{
                    display: 'inline-flex', alignItems: 'center', height: 32, padding: '0 14px', borderRadius: 999,
                    border: '1.5px solid var(--color-border)', fontSize: 12.5, fontWeight: 600, fontFamily: 'var(--font-display)',
                    cursor: proofUploading ? 'default' : 'pointer', opacity: proofUploading ? 0.6 : 1, color: 'var(--color-text)',
                  }}
                >
                  {proofUploading ? 'Uploading…' : detail.hasProofOfPayment ? 'Replace proof of payment' : 'Attach proof of payment'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                    disabled={proofUploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) uploadProof(detail.id, file)
                    }}
                    style={{ display: 'none' }}
                  />
                </label>
              </span>
              <Button size="sm" variant={detail.paid ? 'outline' : 'primary'} onClick={() => setPaid(detail.id, !detail.paid)} disabled={paidBusy}>
                {paidBusy ? 'Saving…' : detail.paid ? 'Mark as unpaid' : 'Mark as paid'}
              </Button>
            </div>
            {proofError && (
              <div style={{ fontSize: 12, color: 'var(--color-danger)', textAlign: 'right' }}>{proofError}</div>
            )}
            {invoiceMsg && (
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'right' }}>{invoiceMsg}</div>
            )}
          </div>
          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <SectionLabel>Items</SectionLabel>
              {detail.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() => { setAddOpen((v) => !v); setAddQuery(''); setAddProductId(null); setAddQty('1'); setAddName(''); setAddPrice('') }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: 'var(--color-primary-strong)', padding: 0 }}
                >
                  + Add line
                </button>
              )}
            </div>
            {detail.items.map((it) => {
              const editing = swapForItem === it.id
              // Card orders that never cleared payment never ran fulfillment,
              // so productId isn't backfilled yet — match by name too, or a
              // perfectly real product line looks like a stray fee.
              const matchedProduct = products.find((p) => p.name.trim().toLowerCase() === it.name.trim().toLowerCase())
              const effectiveProductId = it.productId ?? matchedProduct?.id ?? null
              const matches = editing && swapQuery.trim()
                ? products.filter((p) => p.name.toLowerCase().includes(swapQuery.trim().toLowerCase()) && p.id !== effectiveProductId).slice(0, 6)
                : []
              return (
                <div key={it.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, gap: 8 }}>
                    <span>{it.name}{it.qty > 1 ? ` × ${it.qty}` : ''}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>{fmt(it.price * it.qty)}</span>
                      {detail.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSwapForItem(editing ? null : it.id)
                            setSwapQuery('')
                            setEditQty(String(it.qty))
                            setEditName(it.name)
                            setEditPrice(String(it.price))
                          }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: 'var(--color-primary-strong)', padding: 0 }}
                        >
                          Edit
                        </button>
                      )}
                    </span>
                  </div>
                  {editing && (
                    <div style={{ marginTop: 6, padding: 10, border: '1px solid var(--color-border)', borderRadius: 10, background: 'var(--ke-gray-50,#fafafa)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {effectiveProductId ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Quantity</span>
                            <input
                              type="number"
                              min={1}
                              value={editQty}
                              onChange={(e) => setEditQty(e.target.value)}
                              disabled={swapBusy}
                              style={{ width: 64, height: 30, padding: '0 8px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                            />
                            <HoldToConfirm
                              label="Hold to confirm"
                              holdingLabel="Confirming…"
                              disabled={swapBusy || !editQty.trim() || Number(editQty) < 1 || Number(editQty) === it.qty}
                              onConfirm={() => swapItem(detail.id, it.id, effectiveProductId, Number(editQty))}
                            />
                          </div>
                          <div style={{ position: 'relative' }}>
                            <span style={{ fontSize: 11, color: 'var(--color-text-muted)', display: 'block', marginBottom: 4 }}>Swap to a different product</span>
                            <input
                              value={swapQuery}
                              onChange={(e) => setSwapQuery(e.target.value)}
                              placeholder="Type a product name…"
                              disabled={swapBusy}
                              style={{ width: '100%', height: 32, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }}
                            />
                            {matches.length > 0 && (
                              <div style={{ marginTop: 4, border: '1px solid var(--color-border)', borderRadius: 10, overflow: 'hidden', background: 'var(--color-surface)' }}>
                                {matches.map((p) => (
                                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '7px 10px', fontSize: 12 }}>
                                    <span>{p.name} <span style={{ color: 'var(--color-text-muted)' }}>({fmt(p.salePrice ?? p.price)})</span></span>
                                    <HoldToConfirm
                                      size="sm"
                                      label="Hold to confirm"
                                      holdingLabel="Confirming…"
                                      disabled={swapBusy}
                                      onConfirm={() => swapItem(detail.id, it.id, p.id, editQty.trim() ? Number(editQty) : undefined)}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <p style={{ fontSize: 11, color: 'var(--color-text-muted)', margin: 0 }}>
                            Not a catalog product — a fee, discount, or points redemption. Edit its label and amount directly (a negative amount is a discount).
                          </p>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Label"
                              disabled={swapBusy}
                              style={{ flex: 1, minWidth: 140, height: 30, padding: '0 8px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                            />
                            <input
                              type="number"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              placeholder="Amount"
                              disabled={swapBusy}
                              style={{ width: 90, height: 30, padding: '0 8px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                            />
                            <HoldToConfirm
                              label="Hold to confirm"
                              holdingLabel="Confirming…"
                              disabled={swapBusy || !editName.trim() || editPrice.trim() === '' || (editName.trim() === it.name && Number(editPrice) === it.price)}
                              onConfirm={() => editManualLine(detail.id, it.id, editName.trim(), Number(editPrice))}
                            />
                          </div>
                        </>
                      )}
                      <HoldToConfirm
                        tone="danger"
                        label="Hold to remove"
                        holdingLabel="Removing…"
                        disabled={removeBusy || detail.items.length <= 1}
                        onConfirm={() => removeItem(detail.id, it.id)}
                      />
                    </div>
                  )}
                </div>
              )
            })}
            {addOpen && (
              <div style={{ padding: 10, border: '1px solid var(--color-border)', borderRadius: 10, background: 'var(--ke-gray-50,#fafafa)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div role="group" aria-label="Line type" style={{ display: 'flex', gap: 6 }}>
                  {(['product', 'manual'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAddMode(m)}
                      style={{
                        height: 28, padding: '0 12px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
                        border: `1.5px solid ${addMode === m ? 'var(--color-text)' : 'var(--color-border)'}`,
                        background: addMode === m ? 'var(--color-text)' : 'var(--color-surface)',
                        color: addMode === m ? 'var(--color-bg)' : 'var(--color-text)',
                      }}
                    >
                      {m === 'product' ? 'Catalog product' : 'Discount or fee'}
                    </button>
                  ))}
                </div>
                {addMode === 'product' ? (
                  <div style={{ position: 'relative' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        value={addQuery}
                        onChange={(e) => { setAddQuery(e.target.value); setAddProductId(null) }}
                        placeholder="Type a product name…"
                        disabled={addBusy}
                        style={{ flex: 1, height: 32, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }}
                      />
                      <input
                        type="number"
                        min={1}
                        value={addQty}
                        onChange={(e) => setAddQty(e.target.value)}
                        disabled={addBusy}
                        style={{ width: 60, height: 32, padding: '0 8px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                      />
                    </div>
                    {addQuery.trim() && !addProductId && (
                      <div style={{ marginTop: 4, border: '1px solid var(--color-border)', borderRadius: 10, overflow: 'hidden', background: 'var(--color-surface)' }}>
                        {products.filter((p) => p.name.toLowerCase().includes(addQuery.trim().toLowerCase())).slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => { setAddProductId(p.id); setAddQuery(p.name) }}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%', padding: '7px 10px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 12 }}
                          >
                            <span>{p.name}</span>
                            <span style={{ color: 'var(--color-text-muted)', flexShrink: 0 }}>{fmt(p.salePrice ?? p.price)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div style={{ marginTop: 8 }}>
                      <HoldToConfirm
                        label="Hold to add"
                        holdingLabel="Adding…"
                        disabled={addBusy || !addProductId || !addQty.trim() || Number(addQty) < 1}
                        onConfirm={() => addOrderLine(detail.id)}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        value={addName}
                        onChange={(e) => setAddName(e.target.value)}
                        placeholder="Label (e.g. Loyalty discount)"
                        disabled={addBusy}
                        style={{ flex: 1, minWidth: 140, height: 32, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                      />
                      <input
                        type="number"
                        value={addPrice}
                        onChange={(e) => setAddPrice(e.target.value)}
                        placeholder="Amount"
                        disabled={addBusy}
                        style={{ width: 90, height: 32, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                      />
                      <input
                        type="number"
                        min={1}
                        value={addQty}
                        onChange={(e) => setAddQty(e.target.value)}
                        disabled={addBusy}
                        style={{ width: 60, height: 32, padding: '0 8px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                      />
                    </div>
                    <p style={{ fontSize: 10.5, color: 'var(--color-text-subtle)', margin: 0 }}>A negative amount is a discount; a positive amount is a fee.</p>
                    <div>
                      <HoldToConfirm
                        label="Hold to add"
                        holdingLabel="Adding…"
                        disabled={addBusy || !addName.trim() || addPrice.trim() === ''}
                        onConfirm={() => addOrderLine(detail.id)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Total</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18 }}>{fmt(detail.total)}</span>
          </div>

          {detail.status !== 'CANCELLED' && (
            <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5 }}>Delivery pipeline</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-muted)' }}>{detail.stage + 1}/{PIPELINE.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {PIPELINE.map((s, i) => {
                  const done = i <= detail.stage
                  const current = i === detail.stage
                  return (
                    <button
                      key={s.key}
                      type="button"
                      disabled={stageBusy}
                      onClick={() => updateStage(detail.id, { stage: i, customerNote: customerNote.trim() || undefined, internalNote: internalNote.trim() || undefined })}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                        padding: '6px 10px', borderRadius: 8, cursor: stageBusy ? 'default' : 'pointer',
                        background: current ? 'var(--color-primary-soft)' : 'transparent',
                        border: current ? '1px solid var(--ke-green-500)' : '1px solid transparent',
                      }}
                    >
                      <span style={{ width: 14, height: 14, borderRadius: 999, flexShrink: 0, background: done ? 'var(--ke-green-500)' : 'var(--color-surface)', border: done ? 'none' : '2px solid var(--color-border-strong)', color: '#fff', fontSize: 9, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{done ? '✓' : ''}</span>
                      <span style={{ fontSize: 12.5, fontWeight: current ? 700 : 500, color: done ? 'var(--color-text)' : 'var(--color-text-muted)' }}>{s.label}</span>
                    </button>
                  )
                })}
              </div>
              <textarea
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder={
                  stageEmailsOnMove(Math.min(detail.stage + 1, PIPELINE.length - 1))
                    ? 'Customer-facing update (optional): shown on their tracking page & emailed'
                    : 'Customer-facing update (optional): shown on their tracking page (not emailed for this stage)'
                }
                rows={2}
                maxLength={400}
                style={{ width: '100%', resize: 'vertical', fontSize: 12.5, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)', fontFamily: 'inherit' }}
              />
              <textarea
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                placeholder="Internal note (admin only): never shown to the customer"
                rows={2}
                maxLength={400}
                style={{ width: '100%', resize: 'vertical', fontSize: 12.5, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)', fontFamily: 'inherit', background: 'var(--ke-gray-50,#fafafa)' }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <Button size="sm" onClick={() => updateStage(detail.id, { advance: true, customerNote: customerNote.trim() || undefined, internalNote: internalNote.trim() || undefined })} disabled={stageBusy || detail.stage >= PIPELINE.length - 1}>
                  {stageBusy ? 'Saving…' : 'Advance to next stage'}
                </Button>
                {(customerNote.trim() || internalNote.trim()) && (
                  <Button size="sm" variant="outline" onClick={() => updateStage(detail.id, { customerNote: customerNote.trim() || undefined, internalNote: internalNote.trim() || undefined })} disabled={stageBusy}>
                    Add note only
                  </Button>
                )}
              </div>
            </div>
          )}

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5 }}>Notes</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Leave a note on this order (admin only — works regardless of status)"
                rows={2}
                maxLength={400}
                style={{ flex: 1, resize: 'vertical', fontSize: 12.5, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)', fontFamily: 'inherit', background: 'var(--ke-gray-50,#fafafa)' }}
              />
            </div>
            <div>
              <Button size="sm" variant="outline" onClick={() => addNote(detail.id)} disabled={noteBusy || !noteDraft.trim()}>
                {noteBusy ? 'Saving…' : 'Add note'}
              </Button>
            </div>

            {detail.events.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                {[...detail.events].reverse().map((e) => (
                  <div key={e.id} style={{ display: 'flex', gap: 8, fontSize: 11.5, alignItems: 'baseline' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                    {e.adminOnly && <Badge tone="grey">Internal</Badge>}
                    <span style={{ color: 'var(--color-text-muted)' }}>
                      <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{e.label}</strong>
                      {e.note ? `: ${e.note}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <p style={{ fontSize: 11, color: 'var(--color-text-subtle)', margin: 0 }}>
              Removes it from all reports. Prefer cancelling (drag to Cancelled) unless this is erroneous or a duplicate.
            </p>
            <HoldToConfirm
              tone="danger"
              label="Hold to delete"
              holdingLabel="Deleting…"
              durationMs={1100}
              onConfirm={() => deleteOrder(detail.id)}
            />
          </div>
        </Modal>
        )
      })()}

      {newOpen && (
        <Modal
          title="Record a manual order"
          onClose={() => { setNewOpen(false); resetNewOrder() }}
          footer={
            <>
              <Button size="sm" variant="outline" onClick={() => { setNewOpen(false); resetNewOrder() }}>Cancel</Button>
              <Button size="sm" variant="primary" onClick={createOrder} disabled={newBusy}>{newBusy ? 'Creating…' : 'Create order'}</Button>
            </>
          }
        >
          <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: '0 0 12px' }}>
            For sales that happened outside checkout: Instagram DM, a phone call, face to face, etc. It joins the normal
            pipeline (status, invoicing, delivery tracking) like any other order, but never creates a customer account or earns loyalty points.
          </p>
          <CustomerPicker
            mode={customerMode}
            onMode={(m) => {
              setCustomerMode(m)
              setLinkedCustomer(null)
              // Leaving company mode drops the company; other fields stay as typed.
              if (m !== 'company') setNewOrder((o) => ({ ...o, company: '', companyTrn: '' }))
            }}
            customerName={newOrder.customerName}
            company={newOrder.company}
            companyTrn={newOrder.companyTrn}
            onField={(f) => setNewOrder((o) => ({ ...o, ...f }))}
            linked={linkedCustomer}
            onPick={(c) => {
              setLinkedCustomer(c)
              setNewOrder((o) => ({
                ...o,
                customerName: c.name,
                company: c.company ?? '',
                companyTrn: c.companyTrn ?? '',
                phone: c.phone ?? '',
                email: c.email ?? '',
                shippingAddress: c.address ?? o.shippingAddress,
              }))
            }}
            onUnlink={() => {
              setLinkedCustomer(null)
              setNewOrder((o) => ({ ...o, customerName: '', company: '', companyTrn: '', phone: '', email: '', shippingAddress: '' }))
            }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <TextInput label="Phone (optional)" value={newOrder.phone} onChange={(v) => setNewOrder({ ...newOrder, phone: v })} />
            <TextInput label="Email (optional)" value={newOrder.email} onChange={(v) => setNewOrder({ ...newOrder, email: v })} type="email" />
          </div>
          <TextInput label="IG handle / contact (optional)" value={newOrder.contact} onChange={(v) => setNewOrder({ ...newOrder, contact: v })} />
          <TextInput label="Delivery address (optional)" value={newOrder.shippingAddress} onChange={(v) => setNewOrder({ ...newOrder, shippingAddress: v })} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
            <label style={{ display: 'block' }}>
              <span style={overline}>ORIGIN</span>
              <select value={newOrder.source} onChange={(e) => setNewOrder({ ...newOrder, source: e.target.value as OrderChannel })} style={detailSelect}>
                {SOURCE_OPTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <label style={{ display: 'block' }}>
              <span style={overline}>PAYMENT METHOD</span>
              <select value={newOrder.paymentMethod} onChange={(e) => setNewOrder({ ...newOrder, paymentMethod: e.target.value })} style={detailSelect}>
                <option value="">Not specified</option>
                {Object.entries(PAYMENT_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>

          <TextInput
            label="Order date (optional — defaults to now)"
            value={newOrder.orderDate}
            onChange={(v) => setNewOrder({ ...newOrder, orderDate: v })}
            type="date"
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0 4px', fontSize: 13 }}>
            <input type="checkbox" checked={newOrder.paid} onChange={(e) => setNewOrder({ ...newOrder, paid: e.target.checked })} />
            Already paid
          </label>

          <div style={{ marginTop: 12 }}>
            <span style={overline}>ITEMS</span>
            {newItems.map((item, i) => {
              const query = item.name.trim().toLowerCase()
              const matches = query && suggestFor === i
                ? products.filter((p) => p.name.toLowerCase().includes(query)).slice(0, 6)
                : []
              return (
              <div key={i} style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center', position: 'relative' }}>
                <div style={{ flex: 1, position: 'relative' }}>
                  <input
                    value={item.name}
                    onChange={(e) => setNewItems((prev) => prev.map((p, pi) => (pi === i ? { ...p, name: e.target.value } : p)))}
                    onFocus={() => setSuggestFor(i)}
                    onBlur={() => setTimeout(() => setSuggestFor((cur) => (cur === i ? null : cur)), 120)}
                    placeholder="Item name: start typing to pick a product"
                    style={{ width: '100%', height: 34, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                  />
                  {matches.length > 0 && (
                    <div
                      style={{
                        position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 20,
                        background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 10,
                        boxShadow: '0 12px 28px rgba(0,0,0,.14)', overflow: 'hidden',
                      }}
                    >
                      {matches.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault() // fire before the input's onBlur closes this
                            const effectivePrice = p.salePrice ?? p.price
                            setNewItems((prev) => prev.map((row, pi) => (pi === i ? { ...row, name: p.name, price: String(effectivePrice) } : row)))
                            setSuggestFor(null)
                          }}
                          style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%',
                            padding: '8px 10px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 12.5,
                          }}
                        >
                          <span style={{ color: 'var(--color-text)' }}>{p.name}</span>
                          <span style={{ color: 'var(--color-text-muted)', flexShrink: 0 }}>{fmt(p.salePrice ?? p.price)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  value={item.price}
                  onChange={(e) => setNewItems((prev) => prev.map((p, pi) => (pi === i ? { ...p, price: e.target.value } : p)))}
                  placeholder="Price"
                  type="number"
                  style={{ width: 90, height: 34, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                />
                <input
                  value={item.qty}
                  onChange={(e) => setNewItems((prev) => prev.map((p, pi) => (pi === i ? { ...p, qty: e.target.value } : p)))}
                  placeholder="Qty"
                  type="number"
                  style={{ width: 56, height: 34, padding: '0 10px', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12.5 }}
                />
                <button
                  type="button"
                  onClick={() => setNewItems((prev) => prev.filter((_, pi) => pi !== i))}
                  disabled={newItems.length === 1}
                  style={{ background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: newItems.length === 1 ? 'default' : 'pointer', padding: 4 }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
              )
            })}
            <button
              type="button"
              onClick={() => setNewItems((prev) => [...prev, { name: '', price: '', qty: '1' }])}
              style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: 'var(--color-primary-strong)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}
            >
              <Plus size={13} /> Add item
            </button>
          </div>

          {newError && <p style={{ fontSize: 12.5, color: 'var(--color-danger)', marginTop: 10 }}>{newError}</p>}
        </Modal>
      )}
    </div>
  )
}

const overline = {
  fontFamily: 'var(--font-mono)',
  fontSize: 10,
  letterSpacing: '.14em',
  color: 'var(--color-text-muted)',
  display: 'block',
  marginBottom: 6,
} as const

const detailSelect = {
  width: '100%',
  height: 36,
  padding: '0 10px',
  border: '1.5px solid var(--color-border)',
  borderRadius: 9,
  fontFamily: 'var(--font-body)',
  fontSize: 13,
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  appearance: 'none',
} as const

/** WhatsApp mark (simplified), sized for a small button. */
function WhatsAppGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden fill="#25D366">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z" />
    </svg>
  )
}
