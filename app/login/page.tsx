import { Suspense } from 'react'
import { readLink } from '@/lib/auth/pendingLink.server'
import { signInWays } from '@/lib/auth/ways.server'
import LoginForm from './LoginForm'

export const dynamic = 'force-dynamic'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ confirm?: string }> }) {
  const pending = (await searchParams).confirm === 'microsoft' ? await readLink() : null
  return (
    <Suspense fallback={null}>
      <LoginForm ways={await signInWays()} confirming={pending ? pending.email : null} />
    </Suspense>
  )
}
