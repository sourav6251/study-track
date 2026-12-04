<script setup lang="ts">
import type { DropdownOption } from '~/components/CustomDropdown.vue'
import { formatDurationSeconds, formatTimestamp } from '~/utils/temporal'

definePageMeta({
  middleware: 'admin',
})

const client = useSupabaseClient()
const { userEmail } = useStudyTracker()
const {
  profiles,
  sessions,
  profileMap,
  userReports,
  totalPlatformSeconds,
  totalCurrentlyStudying,
  loading,
  loadError,
  loadAdminReport,
} = useAdminReport()

const selectedUserId = ref('')
const searchQuery = ref('')
const signingOut = ref(false)
const sessionLogSection = ref<HTMLElement | null>(null)

const userFilterOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'All users' },
  ...profiles.value.map(p => ({
    value: p.id,
    label: p.full_name || p.email || p.id,
    description: p.full_name && p.email ? p.email : undefined,
    badge: p.role === 'admin' ? 'Admin' : undefined,
  })),
])

onMounted(() => {
  loadAdminReport()
})

const filteredSessions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return sessions.value.filter((session) => {
    if (selectedUserId.value && session.user_id !== selectedUserId.value) {
      return false
    }
    if (!q) return true
    const owner = profileMap.value.get(session.user_id)
    return (
      session.study_topic.toLowerCase().includes(q)
      || (session.subjects?.name ?? '').toLowerCase().includes(q)
      || (owner?.full_name ?? '').toLowerCase().includes(q)
      || (owner?.email ?? '').toLowerCase().includes(q)
    )
  })
})

const filteredSessionsTotal = computed(() =>
  filteredSessions.value.reduce((acc, s) => acc + (s.duration_seconds ?? 0), 0),
)

function filterByUser(userId: string) {
  selectedUserId.value = userId
  sessionLogSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function userLabel(userId: string): string {
  const p = profileMap.value.get(userId)
  if (!p) return userId
  if (p.full_name && p.email) return `${p.full_name} (${p.email})`
  return p.full_name || p.email || userId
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
          <p class="text-xs font-semibold tracking-wider text-violet-700 break-all uppercase">
            Admin Console &middot; {{ userEmail }}
          </p>
          <h1 class="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            All Users Study Report
          </h1>
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <NuxtLink
            to="/"
            class="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
          >
            My Study Log
          </NuxtLink>
          <button
            type="button"
            :disabled="loading"
            class="min-h-[44px] rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            @click="loadAdminReport"
          >
            {{ loading ? 'Refreshing...' : 'Refresh Report' }}
          </button>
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
        {{ loadError }}
      </div>

      <!-- Platform Summary -->
      <section aria-label="Platform summary" class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Registered Users
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ profiles.length }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Verified &amp; synced accounts
          </p>
        </div>

        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Books Studying Now
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ totalCurrentlyStudying }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Active across all students
          </p>
        </div>

        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Total Sessions
          </p>
          <p class="mt-1 text-2xl font-bold text-slate-900">
            {{ sessions.length }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Completed logs across users
          </p>
        </div>

        <div class="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Platform Study Time
          </p>
          <p class="mt-1 text-2xl font-bold text-violet-800">
            {{ formatDurationSeconds(totalPlatformSeconds) }}
          </p>
          <p class="mt-0.5 text-xs text-slate-600">
            Combined duration
          </p>
        </div>
      </section>

      <!-- Per-user summary report -->
      <section
        aria-labelledby="user-summary-heading"
        class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div class="mb-4">
          <h2 id="user-summary-heading" class="text-lg font-bold text-slate-900">
            User-by-User Study Summary
          </h2>
          <p class="mt-0.5 text-sm text-slate-600">
            Overview of every student's subjects, active books right now, logged sessions, and total study duration.
          </p>
        </div>

        <div
          v-if="userReports.length === 0"
          class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600"
        >
          No user records found yet.
        </div>

        <div
          v-else
          tabindex="0"
          role="region"
          aria-labelledby="user-summary-heading"
          class="report-table-wrapper overflow-auto rounded-xl border border-slate-200"
        >
          <table class="report-table w-full border-collapse text-left text-sm">
            <caption class="visually-hidden">
              Per-user study summary showing subjects, active books, session counts, and total time
            </caption>
            <thead class="sticky top-0 z-10 bg-slate-100 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              <tr>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">User</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Subjects</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Studying Right Now</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Sessions</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Total Time</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Last Session</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white">
              <tr v-for="report in userReports" :key="report.profile.id" class="hover:bg-slate-50/80">
                <th scope="row" class="px-4 py-3 align-top">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-semibold text-slate-900">
                      {{ report.profile.full_name || 'Unnamed user' }}
                    </span>
                    <span
                      v-if="report.profile.role === 'admin'"
                      class="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800"
                    >
                      Admin
                    </span>
                  </div>
                  <p class="text-xs font-normal text-slate-600">
                    {{ report.profile.email || report.profile.id }}
                  </p>
                </th>
                <td class="px-4 py-3 align-top" data-label="Subjects">
                  <span v-if="report.subjects.length === 0" class="text-xs text-slate-500">None</span>
                  <div v-else class="flex flex-wrap gap-1.5">
                    <span
                      v-for="subject in report.subjects"
                      :key="subject.id"
                      class="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800"
                    >
                      <span
                        class="h-2 w-2 rounded-full"
                        :style="{ backgroundColor: subject.color }"
                      />
                      {{ subject.name }}
                    </span>
                  </div>
                </td>
                <td class="px-4 py-3 align-top" data-label="Studying Right Now">
                  <span
                    v-if="report.currentlyStudyingBooks.length === 0"
                    class="text-xs text-slate-500"
                  >
                    None active
                  </span>
                  <ul v-else class="space-y-1 text-xs text-slate-800">
                    <li v-for="book in report.currentlyStudyingBooks" :key="book.id">
                      <span class="font-medium">{{ book.title }}</span>
                      <span v-if="book.subjects" class="text-slate-500"> ({{ book.subjects.name }})</span>
                    </li>
                  </ul>
                </td>
                <td class="whitespace-nowrap px-4 py-3 align-top font-medium text-slate-800" data-label="Sessions">
                  {{ report.sessions.length }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 align-top font-semibold text-blue-800" data-label="Total Time">
                  {{ formatDurationSeconds(report.totalStudySeconds) }}
                </td>
                <td class="whitespace-nowrap px-4 py-3 align-top text-xs text-slate-600" data-label="Last Session">
                  {{ report.lastStudiedAt ? formatTimestamp(report.lastStudiedAt) : '—' }}
                </td>
                <td class="px-4 py-3 text-right align-top" data-label="Details">
                  <button
                    type="button"
                    class="min-h-[44px] rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                    @click="filterByUser(report.profile.id)"
                  >
                    View logs
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- All users detailed study sessions -->
      <section
        ref="sessionLogSection"
        aria-labelledby="all-sessions-heading"
        class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <h2 id="all-sessions-heading" class="text-lg font-bold text-slate-900">
              All Users Study Session Logs
            </h2>
            <p class="mt-0.5 text-sm text-slate-600">
              {{ filteredSessions.length }} session{{ filteredSessions.length === 1 ? '' : 's' }}
              &middot; Total {{ formatDurationSeconds(filteredSessionsTotal) }}
            </p>
          </div>

          <search class="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <div class="w-full sm:w-60">
              <label for="admin-user-filter" class="visually-hidden">
                Filter by user
              </label>
              <CustomDropdown
                id="admin-user-filter"
                v-model="selectedUserId"
                :options="userFilterOptions"
                placeholder="All users"
                size="sm"
              />
            </div>

            <label for="admin-search" class="visually-hidden">
              Search sessions
            </label>
            <input
              id="admin-search"
              v-model="searchQuery"
              type="search"
              placeholder="Search user, subject, or topic..."
              class="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 sm:w-56"
            >
          </search>
        </div>

        <div
          v-if="filteredSessions.length === 0"
          class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600"
        >
          No study sessions match the current filter.
        </div>

        <div
          v-else
          tabindex="0"
          role="region"
          aria-labelledby="all-sessions-heading"
          class="report-table-wrapper overflow-auto rounded-xl border border-slate-200"
        >
          <table class="report-table w-full border-collapse text-left text-sm">
            <caption class="visually-hidden">
              Detailed study session logs across all users
            </caption>
            <thead class="sticky top-0 z-10 bg-slate-100 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              <tr>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">User</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Subject</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">What Studied</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Started</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Stopped</th>
                <th scope="col" class="border-b border-slate-200 px-4 py-3">Duration</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white">
              <tr v-for="session in filteredSessions" :key="session.id" class="hover:bg-slate-50/80">
                <th scope="row" class="px-4 py-3 font-medium text-slate-900">
                  {{ userLabel(session.user_id) }}
                </th>
                <td class="px-4 py-3" data-label="Subject">
                  <span class="inline-flex items-center gap-1.5 font-medium text-slate-800">
                    <span
                      class="h-2.5 w-2.5 shrink-0 rounded-full"
                      :style="{ backgroundColor: session.subjects?.color ?? '#64748b' }"
                    />
                    {{ session.subjects?.name ?? 'Unknown subject' }}
                  </span>
                </td>
                <td class="px-4 py-3 text-slate-800" data-label="What Studied">
                  <p class="font-medium text-slate-900">{{ session.study_topic }}</p>
                  <p v-if="session.notes" class="mt-0.5 text-xs text-slate-600">
                    {{ session.notes }}
                  </p>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-slate-700" data-label="Started">
                  <time :datetime="session.started_at">{{ formatTimestamp(session.started_at) }}</time>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-slate-700" data-label="Stopped">
                  <time :datetime="session.ended_at">{{ formatTimestamp(session.ended_at) }}</time>
                </td>
                <td class="whitespace-nowrap px-4 py-3 font-semibold text-blue-800" data-label="Duration">
                  {{ formatDurationSeconds(session.duration_seconds ?? 0) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.report-table-wrapper {
  max-block-size: min(560px, 75vh);
  container-type: inline-size;
}

@container (width < 680px) {
  .report-table-wrapper {
    max-block-size: none;
  }

  .report-table,
  .report-table thead,
  .report-table tbody,
  .report-table tr,
  .report-table th,
  .report-table td {
    display: block;
    white-space: normal;
  }

  .report-table thead {
    display: none;
  }

  .report-table tbody tr {
    padding: 0.75rem 1rem;
  }

  .report-table tbody th {
    padding: 0 0 0.5rem 0;
  }

  .report-table tbody td {
    padding: 0.25rem 0;
    text-align: left;
  }

  .report-table tbody td::before {
    content: attr(data-label) ": ";
    font-weight: 600;
    color: #475569;
  }
}
</style>
