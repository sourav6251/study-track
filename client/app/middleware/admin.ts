import { ADMIN_EMAIL } from '~/composables/useStudyTracker'

export default defineNuxtRouteMiddleware(() => {
  const user = useSupabaseUser()
  if (!user.value) {
    return navigateTo('/login')
  }

  const claims = user.value as Record<string, unknown> & {
    email?: string
    app_metadata?: { role?: string }
  }
  const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : ''
  const isAdmin = claims.app_metadata?.role === 'admin' && email === ADMIN_EMAIL

  if (!isAdmin) {
    return navigateTo('/')
  }
})
