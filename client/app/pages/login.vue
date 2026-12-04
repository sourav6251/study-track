<script setup lang="ts">
const client = useSupabaseClient()
const user = useSupabaseUser()
const config = useRuntimeConfig()

type AuthTab = 'signin' | 'signup'
type SignInMethod = 'otp' | 'password'
type OtpStep = 'credentials' | 'verify-otp'

const authTab = ref<AuthTab>('signin')
const signInMethod = ref<SignInMethod>('otp')
const step = ref<OtpStep>('credentials')
const otpPurpose = ref<'signup' | 'email'>('email')

const fullName = ref('')
const email = ref('')
const password = ref('')
const otpCode = ref('')
const showPassword = ref(false)
const showVerifyUnconfirmedButton = ref(false)
const showResendAsLoginHint = ref(false)

const submitting = ref(false)
const resending = ref(false)
const googleLoading = ref(false)
const resendCooldown = ref(0)
const errorMessage = ref('')
const infoMessage = ref('')

let cooldownTimer: ReturnType<typeof setInterval> | null = null

const isSupabaseConfigured = computed(() =>
  Boolean(config.public.supabase?.url && config.public.supabase?.key),
)

watchEffect(() => {
  if (user.value) {
    navigateTo('/')
  }
})

onBeforeUnmount(() => {
  if (cooldownTimer) clearInterval(cooldownTimer)
})

function startResendCooldown() {
  if (cooldownTimer) clearInterval(cooldownTimer)
  resendCooldown.value = 60
  cooldownTimer = setInterval(() => {
    if (resendCooldown.value <= 1) {
      resendCooldown.value = 0
      if (cooldownTimer) {
        clearInterval(cooldownTimer)
        cooldownTimer = null
      }
    } else {
      resendCooldown.value -= 1
    }
  }, 1000)
}

function resetMessages() {
  errorMessage.value = ''
  infoMessage.value = ''
  showVerifyUnconfirmedButton.value = false
  showResendAsLoginHint.value = false
}

function switchTab(next: AuthTab) {
  authTab.value = next
  step.value = 'credentials'
  otpCode.value = ''
  resetMessages()
}

function switchSignInMethod(next: SignInMethod) {
  signInMethod.value = next
  step.value = 'credentials'
  otpCode.value = ''
  resetMessages()
}

function backToCredentials() {
  step.value = 'credentials'
  otpCode.value = ''
  resetMessages()
}

async function handleCredentialsSubmit() {
  resetMessages()

  if (!isSupabaseConfigured.value) {
    errorMessage.value =
      'Supabase is not configured yet. Add NUXT_PUBLIC_SUPABASE_URL and NUXT_PUBLIC_SUPABASE_KEY in .env.'
    return
  }

  const trimmedEmail = email.value.trim()
  if (!trimmedEmail) {
    errorMessage.value = 'Enter your email address.'
    return
  }

  submitting.value = true

  try {
    if (authTab.value === 'signup') {
      const { data, error } = await client.auth.signUp({
        email: trimmedEmail,
        password: password.value,
        options: {
          data: {
            full_name: fullName.value.trim() || undefined,
          },
        },
      })

      if (error) {
        errorMessage.value = error.message
        return
      }

      if (data.session) {
        await navigateTo('/')
        return
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        otpPurpose.value = 'signup'
        step.value = 'verify-otp'
        otpCode.value = ''
        startResendCooldown()
        showResendAsLoginHint.value = true
        infoMessage.value = `If ${trimmedEmail} is not verified yet, check your inbox for the verification OTP code. If you already verified this account, use "Send Login OTP instead" below.`
        return
      }

      otpPurpose.value = 'signup'
      step.value = 'verify-otp'
      otpCode.value = ''
      startResendCooldown()
      infoMessage.value = `We sent a verification OTP code to ${trimmedEmail}. Enter the code below to verify and activate your account.`
      return
    }

    // Sign In tab
    if (signInMethod.value === 'otp') {
      const { error } = await client.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: false,
        },
      })

      if (error) {
        if (error.message.toLowerCase().includes('signups not allowed')) {
          errorMessage.value =
            'No verified account found for this email. Switch to "Create Account" to sign up first.'
        } else {
          errorMessage.value = error.message
        }
        return
      }

      otpPurpose.value = 'email'
      step.value = 'verify-otp'
      otpCode.value = ''
      startResendCooldown()
      infoMessage.value = `We sent a login OTP code to ${trimmedEmail}. Enter the code below to sign in.`
      return
    }

    // Password sign-in
    const { error } = await client.auth.signInWithPassword({
      email: trimmedEmail,
      password: password.value,
    })

    if (error) {
      errorMessage.value = error.message
      if (error.message.toLowerCase().includes('email not confirmed')) {
        showVerifyUnconfirmedButton.value = true
      }
      return
    }

    await navigateTo('/')
  } finally {
    submitting.value = false
  }
}

async function sendSignupVerificationForUnconfirmed() {
  resetMessages()
  const trimmedEmail = email.value.trim()
  if (!trimmedEmail) return

  resending.value = true
  try {
    const { error } = await client.auth.resend({
      type: 'signup',
      email: trimmedEmail,
    })
    if (error) {
      errorMessage.value = error.message
      return
    }
    otpPurpose.value = 'signup'
    step.value = 'verify-otp'
    otpCode.value = ''
    startResendCooldown()
    infoMessage.value = `Verification OTP sent to ${trimmedEmail}.`
  } finally {
    resending.value = false
  }
}

async function handleVerifyOtp() {
  resetMessages()
  const trimmedEmail = email.value.trim()
  const cleanToken = otpCode.value.replace(/\s+/g, '')

  if (!/^\d{6,8}$/.test(cleanToken)) {
    errorMessage.value = 'Enter the 6 to 8 digit numeric OTP code from your email.'
    return
  }

  submitting.value = true
  try {
    const { data, error } = await client.auth.verifyOtp({
      email: trimmedEmail,
      token: cleanToken,
      type: otpPurpose.value,
    })

    if (error) {
      errorMessage.value = error.message
      return
    }

    if (data.session) {
      await navigateTo('/')
    } else {
      infoMessage.value = 'Email verified. You can now sign in.'
      step.value = 'credentials'
      authTab.value = 'signin'
    }
  } finally {
    submitting.value = false
  }
}

async function handleResendOtp() {
  if (resendCooldown.value > 0 || resending.value) return
  resetMessages()
  const trimmedEmail = email.value.trim()
  if (!trimmedEmail) return

  resending.value = true
  try {
    if (otpPurpose.value === 'signup') {
      const { error } = await client.auth.resend({
        type: 'signup',
        email: trimmedEmail,
      })
      if (error) {
        errorMessage.value = error.message
        return
      }
    } else {
      const { error } = await client.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          shouldCreateUser: false,
        },
      })
      if (error) {
        errorMessage.value = error.message
        return
      }
    }
    startResendCooldown()
    infoMessage.value = `A new OTP code was sent to ${trimmedEmail}.`
  } finally {
    resending.value = false
  }
}

async function switchToLoginOtpFromVerify() {
  resetMessages()
  const trimmedEmail = email.value.trim()
  if (!trimmedEmail) return

  resending.value = true
  try {
    const { error } = await client.auth.signInWithOtp({
      email: trimmedEmail,
      options: {
        shouldCreateUser: false,
      },
    })
    if (error) {
      errorMessage.value = error.message
      return
    }
    otpPurpose.value = 'email'
    otpCode.value = ''
    startResendCooldown()
    infoMessage.value = `Login OTP sent to ${trimmedEmail}. Enter the code below to sign in.`
  } finally {
    resending.value = false
  }
}

async function handleGoogleSignIn() {
  resetMessages()

  if (!isSupabaseConfigured.value) {
    errorMessage.value =
      'Supabase is not configured yet. Add NUXT_PUBLIC_SUPABASE_URL and NUXT_PUBLIC_SUPABASE_KEY in .env.'
    return
  }

  googleLoading.value = true
  try {
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: import.meta.client ? `${window.location.origin}/confirm` : undefined,
      },
    })
    if (error) {
      errorMessage.value = error.message
      googleLoading.value = false
    }
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Unable to start Google sign-in.'
    googleLoading.value = false
  }
}
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center px-4 py-6 sm:py-10">
    <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <div class="mb-6">
        <p class="text-xs font-semibold tracking-wider text-blue-700 uppercase">
          Study &amp; Book Tracker
        </p>
        <h1 class="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          <template v-if="step === 'verify-otp'">
            Verify Email OTP
          </template>
          <template v-else>
            {{ authTab === 'signin' ? 'Sign in to your account' : 'Create your study account' }}
          </template>
        </h1>
        <p class="mt-1 text-sm text-slate-600">
          <template v-if="step === 'verify-otp'">
            Check your inbox for {{ email }} and enter the verification code.
          </template>
          <template v-else>
            Track the books you read, subjects you study, and timed study sessions.
          </template>
        </p>
      </div>

      <div
        v-if="!isSupabaseConfigured"
        role="alert"
        class="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900"
      >
        <p class="font-semibold">Supabase environment variables missing</p>
        <p class="mt-1">
          Copy <code class="rounded bg-amber-100 px-1 py-0.5">.env.example</code> to
          <code class="rounded bg-amber-100 px-1 py-0.5">.env</code> and set
          <code class="rounded bg-amber-100 px-1 py-0.5">NUXT_PUBLIC_SUPABASE_URL</code> and
          <code class="rounded bg-amber-100 px-1 py-0.5">NUXT_PUBLIC_SUPABASE_KEY</code>.
        </p>
      </div>

      <div
        v-if="step === 'credentials'"
        class="mb-5 space-y-4"
      >
        <button
          type="button"
          :disabled="googleLoading || submitting"
          class="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          @click="handleGoogleSignIn"
        >
          <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.23 1.16-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.03 21.17 7.19 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.02 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.01C.37 7.53 0 8.97 0 10.7s.37 3.17 1.01 4.45l4.01-1.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.83 1.01 6.25l4.01 3.14C6 6.94 8.75 4.75 12 4.75Z"
            />
          </svg>
          <span>{{ googleLoading ? 'Redirecting to Google...' : 'Continue with Google' }}</span>
        </button>

        <div class="relative flex items-center">
          <div class="w-full border-t border-slate-200" />
          <span class="shrink-0 bg-white px-3 text-xs font-medium text-slate-500 uppercase">
            or with email
          </span>
          <div class="w-full border-t border-slate-200" />
        </div>
      </div>

      <div
        v-if="step === 'credentials'"
        role="tablist"
        aria-label="Authentication mode"
        class="mb-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="authTab === 'signin'"
          class="min-h-[44px] rounded-md text-sm font-semibold transition"
          :class="
            authTab === 'signin'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          "
          @click="switchTab('signin')"
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="authTab === 'signup'"
          class="min-h-[44px] rounded-md text-sm font-semibold transition"
          :class="
            authTab === 'signup'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          "
          @click="switchTab('signup')"
        >
          Create Account
        </button>
      </div>

      <!-- STEP 1: Credentials / Request OTP -->
      <form
        v-if="step === 'credentials'"
        method="POST"
        class="space-y-4"
        @submit.prevent="handleCredentialsSubmit"
      >
        <div v-if="authTab === 'signin'" class="flex rounded-lg border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            class="min-h-[44px] flex-1 rounded-md px-2 text-xs font-semibold transition"
            :class="
              signInMethod === 'otp'
                ? 'bg-white text-blue-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            "
            @click="switchSignInMethod('otp')"
          >
            Email OTP Code
          </button>
          <button
            type="button"
            class="min-h-[44px] flex-1 rounded-md px-2 text-xs font-semibold transition"
            :class="
              signInMethod === 'password'
                ? 'bg-white text-blue-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            "
            @click="switchSignInMethod('password')"
          >
            Email &amp; Password
          </button>
        </div>

        <div v-if="authTab === 'signup'" class="flex flex-col gap-1.5">
          <label for="full-name" class="text-sm font-medium text-slate-800">
            Full name <span aria-hidden="true" class="text-red-600">*</span>
          </label>
          <input
            id="full-name"
            v-model="fullName"
            name="full_name"
            type="text"
            required
            autocomplete="name"
            enterkeyhint="next"
            maxlength="100"
            placeholder="e.g. Alex Rivera"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
          >
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="auth-email" class="text-sm font-medium text-slate-800">
            Email address <span aria-hidden="true" class="text-red-600">*</span>
          </label>
          <input
            id="auth-email"
            v-model="email"
            name="email"
            type="email"
            required
            autocomplete="username"
            spellcheck="false"
            autocapitalize="none"
            :enterkeyhint="authTab === 'signin' && signInMethod === 'otp' ? 'done' : 'next'"
            placeholder="you@example.com"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
          >
          <p class="field-error text-xs font-medium text-red-700">
            Enter a valid email address (for example, you@example.com).
          </p>
        </div>

        <div
          v-if="authTab === 'signup' || signInMethod === 'password'"
          class="flex flex-col gap-1.5"
        >
          <div class="flex items-center justify-between">
            <label for="auth-password" class="text-sm font-medium text-slate-800">
              Password <span aria-hidden="true" class="text-red-600">*</span>
            </label>
            <button
              type="button"
              :aria-pressed="showPassword"
              class="min-h-[44px] rounded px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? 'Hide password' : 'Show password' }}
            </button>
          </div>
          <span v-if="authTab === 'signup'" id="password-hint" class="text-xs text-slate-600">
            Minimum 6 characters. After submitting, we will verify your email with an OTP code.
          </span>
          <input
            id="auth-password"
            v-model="password"
            name="password"
            :type="showPassword ? 'text' : 'password'"
            required
            minlength="6"
            :autocomplete="authTab === 'signin' ? 'current-password' : 'new-password'"
            :aria-describedby="authTab === 'signup' ? 'password-hint' : undefined"
            enterkeyhint="done"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900"
          >
          <p class="field-error text-xs font-medium text-red-700">
            Password must be at least 6 characters.
          </p>
        </div>

        <div
          v-if="errorMessage"
          role="alert"
          class="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          <p>{{ errorMessage }}</p>
          <button
            v-if="showVerifyUnconfirmedButton"
            type="button"
            :disabled="resending"
            class="rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
            @click="sendSignupVerificationForUnconfirmed"
          >
            {{ resending ? 'Sending OTP...' : 'Send Email OTP to verify account' }}
          </button>
        </div>

        <div
          v-if="infoMessage"
          role="status"
          aria-live="polite"
          class="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
        >
          {{ infoMessage }}
        </div>

        <button
          type="submit"
          :disabled="submitting"
          class="min-h-[48px] w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <template v-if="authTab === 'signup'">
            {{ submitting ? 'Sending verification OTP...' : 'Create Account & Send OTP' }}
          </template>
          <template v-else-if="signInMethod === 'otp'">
            {{ submitting ? 'Sending login OTP...' : 'Send Email OTP' }}
          </template>
          <template v-else>
            {{ submitting ? 'Signing in...' : 'Sign In' }}
          </template>
        </button>
      </form>

      <!-- STEP 2: Verify Email OTP -->
      <form
        v-else
        method="POST"
        class="space-y-4"
        @submit.prevent="handleVerifyOtp"
      >
        <div class="flex flex-col gap-1.5">
          <label for="otp-code" class="text-sm font-medium text-slate-800">
            Email verification code <span aria-hidden="true" class="text-red-600">*</span>
          </label>
          <p id="otp-format-hint" class="text-xs text-slate-600">
            Enter the 6 to 8 digit numeric OTP sent to <strong>{{ email }}</strong>.
          </p>
          <input
            id="otp-code"
            v-model="otpCode"
            name="otp"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            pattern="\d{6,8}"
            maxlength="8"
            aria-describedby="otp-format-hint"
            enterkeyhint="done"
            required
            placeholder="123456"
            class="min-h-[52px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 font-mono text-lg tracking-[0.25em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 sm:text-xl sm:tracking-[0.35em]"
          >
          <p class="field-error text-xs font-medium text-red-700">
            Enter the 6 to 8 digit code from your email.
          </p>
        </div>

        <div
          v-if="errorMessage"
          role="alert"
          class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {{ errorMessage }}
        </div>

        <div
          v-if="infoMessage"
          role="status"
          aria-live="polite"
          class="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
        >
          {{ infoMessage }}
        </div>

        <button
          type="submit"
          :disabled="submitting"
          class="min-h-[48px] w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {{
            submitting
              ? 'Verifying code...'
              : otpPurpose === 'signup'
                ? 'Verify & Complete Sign Up'
                : 'Verify & Sign In'
          }}
        </button>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <button
            type="button"
            :disabled="resendCooldown > 0 || resending"
            class="min-h-[44px] rounded px-2 font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:text-slate-400"
            @click="handleResendOtp"
          >
            {{
              resending
                ? 'Resending...'
                : resendCooldown > 0
                  ? `Resend OTP in ${resendCooldown}s`
                  : 'Resend OTP code'
            }}
          </button>

          <button
            v-if="showResendAsLoginHint || otpPurpose === 'signup'"
            type="button"
            :disabled="resending"
            class="min-h-[44px] rounded px-2 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            @click="switchToLoginOtpFromVerify"
          >
            Send Login OTP instead
          </button>

          <button
            type="button"
            class="min-h-[44px] rounded px-2 font-semibold text-slate-600 hover:bg-slate-100"
            @click="backToCredentials"
          >
            Use a different email
          </button>
        </div>
      </form>
    </div>
  </main>
</template>
