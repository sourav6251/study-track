<script setup lang="ts">
import { formatDurationSeconds } from '~/utils/temporal'

const client = useSupabaseClient()
const {
  userId,
  userEmail,
  isAdmin,
  profile,
  subjects,
  books,
  sessions,
  loading,
  loadError,
  currentlyStudyingBooks,
  totalStudySeconds,
  subjectTotals,
  loadAll,
} = useStudyTracker()

const signingOut = ref(false)
const sessionFormContainer = ref<HTMLElement | null>(null)
const prefillSession = ref<{
  subjectId: string
  bookId: string
  studyTopic: string
  nonce: number
} | null>(null)

watch(
  userId,
  (id) => {
    if (id) {
      loadAll()
    }
  },
  { immediate: true },
)

const displayName = computed(() => {
  if (profile.value?.full_name) return profile.value.full_name
  if (userEmail.value) return userEmail.value
  return 'Student'
})

function handlePrefillSession(payload: {
  subjectId: string
  bookId: string
  studyTopic: string
}) {
  prefillSession.value = {
    ...payload,
    nonce: Date.now(),
  }
  sessionFormContainer.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function handleSignOut() {
  signingOut.value = true
  try {
    await client.auth.signOut()
    await navigateTo('/login')
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh bg-slate-50">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:px-6">
        <div class="min-w-0">
          <p class="text-xs font-semibold tracking-wider text-blue-700 uppercase">
            Study &amp; Book Tracker
          </p>
          <h1 class="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Personal Reading &amp; Study Log
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <NuxtLink
            v-if="isAdmin"
            to="/admin"
            class="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-violet-700 px-4 text-sm font-semibold text-white transition hover:bg-violet-800"
          >
            Admin Report
          </NuxtLink>
          <div class="min-w-0 max-w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <span class="text-slate-500">Signed in as </span>
            <span class="font-semibold break-all text-slate-900">{{ displayName }}</span>
          </div>
          <button
            type="button"
            :disabled="signingOut"
            class="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
            @click="handleSignOut"
          >
            {{ signingOut ? 'Signing out...' : 'Sign out' }}
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl space-y-5 px-3 py-5 sm:space-y-6 sm:px-6 sm:py-8">
      <div
        v-if="loadError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
      >
        <p class="font-semibold">Unable to load your study data from Supabase</p>
        <p class="mt-1">{{ loadError }}</p>
      </div>

      <!-- Overview metrics -->
      <section aria-label="Study overview" class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Studying Right Now
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ currentlyStudyingBooks.length }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Active book{{ currentlyStudyingBooks.length === 1 ? '' : 's' }} / topic{{ currentlyStudyingBooks.length === 1 ? '' : 's' }}
          </p>
        </div>

        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Subjects
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ subjects.length }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Available in session form
          </p>
        </div>

        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Logged Sessions
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ sessions.length }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Completed study entries
          </p>
        </div>

        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Total Study Time
          </p>
          <p class="mt-1 text-2xl font-bold text-blue-800">
            {{ formatDurationSeconds(totalStudySeconds) }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Across all subjects
          </p>
        </div>
      </section>

      <div v-if="loading && subjects.length === 0" class="py-12 text-center text-sm text-slate-600">
        Loading your subjects, books, and study sessions...
      </div>

      <template v-else>
        <StudyTrackerChart :subjects="subjects" :sessions="sessions" />

        <div class="grid gap-5 sm:gap-6 lg:grid-cols-12">
          <div class="min-w-0 lg:col-span-4">
            <SubjectsManager :subjects="subjects" :subject-totals="subjectTotals" />
          </div>

          <div ref="sessionFormContainer" class="min-w-0 lg:col-span-8">
            <StudySessionForm
              :subjects="subjects"
              :books="books"
              :prefill="prefillSession"
            />
          </div>
        </div>

        <BooksManager
          :subjects="subjects"
          :books="books"
          @log-session-for-book="handlePrefillSession"
        />

        <StudyHistoryTable :sessions="sessions" :subjects="subjects" />
      </template>
    </main>
  </div>
</template>
