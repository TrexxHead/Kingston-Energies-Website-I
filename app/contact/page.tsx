import type { Metadata } from 'next'
import { Suspense } from 'react'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import ContactForm from './ContactForm'

export const metadata: Metadata = {
  title: 'Contact us',
  description: 'WhatsApp, call or email Kingston Energies about a product, an order, a return, solar or business pricing.',
}

export default function ContactPage() {
  return (
    <>
      <JsonLd data={buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Contact' }])} />
      <Suspense fallback={null}>
        <ContactForm />
      </Suspense>
    </>
  )
}
