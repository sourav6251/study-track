<script setup lang="ts">
import type { EmailOtpType } from '@supabase/supabase-js'

const client = useSupabaseClient()
const user = useSupabaseUser()
const route = useRoute()

const errorMessage = ref('')
const verifying = ref(true)

watch(
  user,
  () => {
    if (user.value) {
      navigateTo('/', { replace: true })
    }
  },
  { immediate: true },
)

onMounted(async () => {
  const errDesc = route.query.error_description || route.query.error
  if (typeof errDesc === 'string' && errDesc) {
    errorMessage.value = errDesc
    verifying.value = false
    return
  }

  const tokenHash = route.query.token_hash
  const otpType = route.query.type
  if (typeof tokenHash === 'string' && typeof otpType === 'string') {
    const { error } = await client.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType as EmailOtpType,
    })
    if (error) {
      errorMessage.value = error.message
      verifying.value = false
      return
    }
    await navigateTo('/', { replace: true })
    return
  }

  verifying.value = false
})
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center px-4">
    <div class="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
      <template v-if="errorMessage">
        <h1 class="text-lg font-semibold text-red-700">Verification failed</h1>
        <p class="mt-2 text-sm text-slate-700">
          {{ errorMessage }}
        </p>
      </template>
      <template v-else>
        <h1 class="text-lg font-semibold text-slate-900">
          {{ verifying ? 'Verifying your link...' : 'Signing you in...' }}
        </h1>
        <p class="mt-1 text-sm text-slate-600">
          Verifying your session with Supabase.
        </p>
      </template>

      <NuxtLink
        to="/login"
        class="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
      >
        Return to sign in
      </NuxtLink>
    </div>
  </main>
</template>
