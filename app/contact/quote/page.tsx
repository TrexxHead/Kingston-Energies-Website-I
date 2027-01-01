import type { Metadata } from 'next'
import QuoteForm from './QuoteForm'

export const metadata: Metadata = {
  title: 'Request a quote',
  description: 'Pick products and quantities, tell us where and when, and we’ll confirm a price.',
}

export default function QuotePage() {
  return <QuoteForm />
}
