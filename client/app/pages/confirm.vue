<script setup lang="ts">
const user = useSupabaseUser()

watch(
  user,
  () => {
    if (user.value) {
      navigateTo('/', { replace: true })
    }
  },
  { immediate: true },
)
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center px-4">
    <div class="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
      <h1 class="text-lg font-semibold text-slate-900">Signing you in...</h1>
      <p class="mt-1 text-sm text-slate-600">
        Verifying your session with Supabase.
      </p>
      <NuxtLink
        to="/login"
        class="mt-4 inline-block text-sm font-medium text-blue-700 hover:underline"
      >
        Return to sign in
      </NuxtLink>
    </div>
  </main>
</template>
