import { SignUp } from '@clerk/nextjs'
import React from 'react'

function SignUpPage() {
  return (
    <SignUp
      path="/sign-up"
      routing="path"
      forceRedirectUrl="/dashboard"
    />
  )
}

export default SignUpPage