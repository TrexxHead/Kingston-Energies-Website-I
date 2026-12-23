import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProductClient, { type ProductReview } from '@/components/shop/ProductClient'
import { getShopProduct, getShopProducts } from '@/lib/products'
import { toEvidenceRecords } from '@/lib/catalogue/records'
import { mapCategoryToKind, resolveField, type EvidenceRecord, type ProductKind } from '@/lib/catalogue/evidence'
import { backupPrefill, powerFit, prefillQuery, specSheet } from '@/lib/catalogue/specSheet'
import { Compatibility, CompareAlternatives, Delivery, ProductFaq, SectionNav, Specifications, WarrantyReturns, WhatItPowers } from '@/components/shop/ProductDecision'
import { CONFIRMED_SPECS, withConfirmed } from '@/lib/catalogue/verifiedSpecs'
import { REAL_REVIEW } from '@/lib/reviews'
import { prisma } from '@/lib/prisma'
import { fmt } from '@/lib/catalog'
import JsonLd from '@/components/JsonLd'
import CompatibilityCheck from '@/components/shop/CompatibilityCheck'
import { buildBreadcrumbs, productSchema } from '@/lib/structuredData'

// See app/shop/page.tsx for why a short ISR window (not force-dynamic) is
// safe here: checkout re-validates price/stock server-side regardless.
export const revalidate = 20

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const product = await getShopProduct(id)
  if (!product) return { title: 'Product not found' }
  const description = `${product.name}: ${product.spec}. ${fmt(product.price)} at Kingston Energies.`
  return {
    title: product.name,
    description,
    openGraph: { type: 'website', siteName: 'Kingston Energies', locale: 'en_JM', title: product.name, description, images: [product.image ?? '/opengraph-image.jpg'] },
  }
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const product = await getShopProduct(id)
  if (!product) notFound()

  // Real reviews for this product (guarded so a DB blip can't break the page).
  let reviews: ProductReview[] = []
  try {
    const rows = await prisma.review.findMany({
      where: { productId: id, ...REAL_REVIEW },
      orderBy: { createdAt: 'desc' },
      take: 30,
    })
    reviews = rows.map((r) => ({
      stars: r.rating,
      text: r.body,
      who: (r.author || 'Customer').toUpperCase(),
      date: new Date(r.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase(),
    }))
  } catch {
    reviews = []
  }

  // "Will it run my devices?" only once staff have published this power station's verified specs.
  const hasSpecs = await prisma.catalogueSku
    .count({ where: { catalogId: id, kind: 'power_station', status: 'published', evidence: { some: { reviewState: 'verified' } } } })
    .then((n) => n > 0)
    .catch(() => false)

  // Verified specification evidence for this exact SKU (audit §5.2). A DB
  // blip or a product nobody has catalogued yet simply shows every row as
  // "Not yet confirmed" — never a guessed value.
  const now = new Date()
  const sku = await prisma.catalogueSku
    .findFirst({ where: { catalogId: id, status: { not: 'retired' } }, include: { evidence: true } })
    .catch(() => null)
  const isPanel = /solar panel/i.test(product.name)
  const confirmed = CONFIRMED_SPECS[id]
  const kind: ProductKind = confirmed?.kind ?? (sku?.kind as ProductKind | undefined) ?? (isPanel ? 'solar_panel' : mapCategoryToKind(product.cat))
  const evidence: EvidenceRecord[] = withConfirmed(id, sku ? toEvidenceRecords(sku.evidence) : [])
  const specRows = kind === 'accessory' ? [] : specSheet(kind, evidence, now)
  const model = resolveField('manufacturer_model', evidence, now)
  const isStation = kind === 'power_station'
  const prefill = backupPrefill(evidence, now)
  const fit = isStation ? powerFit(prefill) : []
  const calcHref = `/storm-ready?${prefillQuery(prefill, product.name)}#backup-runtime`
  const alternatives = await getShopProducts()
    .then((all) => all.filter((p) => p.id !== id && p.cat === product.cat && /solar panel/i.test(p.name) === isPanel).sort((a, b) => Math.abs(a.price - product.price) - Math.abs(b.price - product.price)).slice(0, 3))
    .catch(() => [])

  const breadcrumbs = buildBreadcrumbs([
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
    { name: product.name },
  ])

  return (
    <>
      <JsonLd data={breadcrumbs} />
      <JsonLd data={productSchema(product, `/product/${id}`)} />
      <ProductClient
        product={product}
        initialReviews={reviews}
        model={model.state === 'verified' ? model.valueText ?? null : null}
        showModelLine={kind !== 'accessory' && kind !== 'cable'}
        sectionNav={<SectionNav hasPowers={isStation} />}
        before={
          <>
            <Compatibility product={product} />
            <Delivery price={product.price} />
            <Specifications rows={specRows} productName={product.name} manualUrl={confirmed?.manualUrl} />
            {isStation && <WhatItPowers fit={fit} calcHref={calcHref} productName={product.name} />}
          </>
        }
        after={
          <>
            <CompareAlternatives product={product} alternatives={alternatives} />
            <WarrantyReturns warranty={product.warranty} />
          </>
        }
        faq={<ProductFaq product={product} />}
      >
        {hasSpecs && <CompatibilityCheck catalogId={id} productName={product.name} />}
      </ProductClient>
    </>
  )
}
