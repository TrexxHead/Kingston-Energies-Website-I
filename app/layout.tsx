import type { Metadata } from 'next'
import BottomBar from '@/components/nav/BottomBar'
import './globals.css'
import './_design-system/tokens.css'
import './_design-system/calc-kit.css'
import './_design-system/load-states.css'
import './_design-system/motion.css'
import Providers from '@/components/Providers'
import Camille from '@/components/camille/DeferredCamille'
import OwnPolicyLoader from '@/components/nav/OwnPolicyLoader'
import CookieConsent from '@/components/CookieConsent'
import { OfflineBanner } from '@/components/net/LoadNotice'
import CampaignClickCapture from '@/components/CampaignClickCapture'
import AnnouncementBar from '@/components/AnnouncementBar'
import JsonLd from '@/components/JsonLd'
import GoogleAnalytics from '@/components/GoogleAnalytics'
import { WebVitals } from '@/components/WebVitals'
import { ClientLogger } from '@/components/ClientLogger'
import ThemeController from '@/components/theme/ThemeController'
import { themeInitScript } from '@/lib/theme'
import { siteGraph } from '@/lib/structuredData'
import { keFontVariables } from './_design-system/fonts'

// Colour mode is set before first paint by themeInitScript (lib/theme.ts); ThemeController keeps it in step
// on client navigation. Unless the visitor chooses, it follows their device (audit §23.3).

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Kingston Energies: Backup Power and Solar in Jamaica',
    template: '%s · Kingston Energies',
  },
  description:
    'Power banks, chargers, backup batteries and solar for Jamaican homes and businesses, from a Kingston shop. Free delivery over J$10,000, 14-day replacement guarantee.',
  keywords: [
    'Kingston Energies',
    'power bank Jamaica',
    'portable charger Kingston',
    'fast charger',
    'power station',
    'USB-C charger',
    'solar power Jamaica',
  ],
  applicationName: 'Kingston Energies',
  authors: [{ name: 'Kingston Energies' }],
  openGraph: {
    type: 'website',
    siteName: 'Kingston Energies',
    title: 'Kingston Energies: Backup Power and Solar in Jamaica',
    description:
      'Power banks, chargers, backup batteries and solar for Jamaican homes and businesses, from a Kingston shop.',
    url: siteUrl,
    locale: 'en_JM',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Kingston Energies: Backup Power and Solar in Jamaica',
    description: 'Power banks, chargers, backup batteries and solar, from a Kingston shop.',
  },
  robots: { index: true, follow: true },
  // Google Search Console's "HTML tag" verification method — paste the
  // content value it gives you (Settings → Ownership verification) into
  // NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION. Renders nothing until it's set.
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body
        className={`${keFontVariables} ke-root`}
        style={{ background: 'var(--color-bg)', color: 'var(--color-text)' }}
      >
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Organization + WebSite — on every page, so Google always has a
            stable answer for who runs the site, independent of which page
            it crawled first. */}
        <JsonLd data={siteGraph()} />
        <Providers>
          <AnnouncementBar />
          {children}
          <BottomBar />
          <Camille />
          <CampaignClickCapture />
          <CookieConsent />
          <OwnPolicyLoader />
          <OfflineBanner />
          <GoogleAnalytics />
          <WebVitals />
          <ClientLogger />
          <ThemeController />
        </Providers>
      </body>
    </html>
  )
}
