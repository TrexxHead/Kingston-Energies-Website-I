import { Suspense } from 'react'
import { signInWays } from '@/lib/auth/ways.server'
import SignupForm from './SignupForm'

export const dynamic = 'force-dynamic'

export default async function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm ways={await signInWays()} />
    </Suspense>
  )
}
