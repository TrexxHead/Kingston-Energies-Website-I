import type { Metadata } from 'next'
import { LegalPage, LegalSection } from '@/components/legal/LegalPage'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Kingston Energies collects, uses and protects your personal information.',
}

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <p>
        This policy explains what information Kingston Energies collects when you use our website and services, why we
        collect it, and the choices you have. We are based in Kingston, Jamaica.
      </p>

      <LegalSection heading="Information we collect">
        <p>
          We collect information you provide directly: your name, email, phone number, and delivery address when you
          create an account, place an order, or request a quote. We also collect limited technical data (device and
          browser type, pages viewed) to operate and improve the site.
        </p>
      </LegalSection>

      <LegalSection heading="How we use it">
        <p>
          To process and deliver orders, provide customer support, activate warranties, send order updates, and, where
          you&apos;ve opted in, occasional product news. We do not sell your personal information.
        </p>
      </LegalSection>

      <LegalSection heading="Photos of your roof">
        <p>
          A photo you add to the solar estimator stays on your device. Only if you tap &ldquo;Find roofs&rdquo; is a copy
          sent to Anthropic, whose AI model Claude marks the separate roofs in it. We don&apos;t keep the photo.
        </p>
      </LegalSection>

      <LegalSection heading="Your electricity bills">
        <p>
          When you add a JPS bill to our energy tools, the photo or PDF is sent to Anthropic, whose AI model Claude reads
          the figures. You can black out your name, address and account number first. We don&apos;t keep the file or the
          figures unless you choose to keep them on your account.
        </p>
        <p>
          Bills you keep are visible only to you when you sign in, and to our staff only where they need to help you.
          You can delete one or all of them at any time.
        </p>
        <p>
          Unless you switch it off beside the upload, we also save a few rounded figures from each bill so our assistant,
          Jordyn, can give better answers: the month, average daily use, price per kWh, fuel rate and reading type, plus
          your parish and household size if you give them. These carry no name, account number, address, exact dates or
          file. They are only used for groups of at least eight homes. Deleting a kept bill removes the figures learned
          from it.
        </p>
      </LegalSection>

      <LegalSection heading="Payment data">
        <p>
          Card payments are processed by our payment provider. We never store full card numbers on our own servers.
        </p>
      </LegalSection>

      <LegalSection heading="Cookies">
        <p>
          We use essential cookies to keep you signed in and to remember your cart. You can control cookies through your
          browser settings.
        </p>
      </LegalSection>

      <LegalSection heading="Your rights">
        <p>
          You can request access to, correction of, or deletion of your personal data at any time by contacting us. You
          may also close your account from your Kingston Hub.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
