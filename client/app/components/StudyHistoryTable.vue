<script setup lang="ts">
import type { DropdownOption } from '~/components/CustomDropdown.vue'
import type { StudySessionWithRelations, SubjectRow } from '~/composables/useStudyTracker'
import { formatDurationSeconds, formatTimestamp } from '~/utils/temporal'

const props = defineProps<{
  sessions: StudySessionWithRelations[]
  subjects: SubjectRow[]
}>()

const { deleteStudySession } = useStudyTracker()

const subjectFilter = ref('')
const searchQuery = ref('')
const errorMessage = ref('')

const subjectFilterOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'All subjects' },
  ...props.subjects.map(s => ({
    value: s.id,
    label: s.name,
    color: s.color,
  })),
])

const filteredSessions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return props.sessions.filter((session) => {
    if (subjectFilter.value && session.subject_id !== subjectFilter.value) {
      return false
    }
    if (!q) return true
    return (
      session.study_topic.toLowerCase().includes(q)
      || (session.subjects?.name ?? '').toLowerCase().includes(q)
      || (session.books?.title ?? '').toLowerCase().includes(q)
      || (session.notes ?? '').toLowerCase().includes(q)
    )
  })
})

const filteredTotalSeconds = computed(() =>
  filteredSessions.value.reduce((acc, s) => acc + (s.duration_seconds || 0), 0),
)

async function handleDelete(id: string) {
  errorMessage.value = ''
  const { error } = await deleteStudySession(id)
  if (error) {
    errorMessage.value = error
  }
}
</script>

<template>
  <section
    aria-labelledby="history-heading"
    class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
  >
    <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div>
        <h2 id="history-heading" class="text-lg font-bold text-slate-900">
          Study Session History
        </h2>
        <p class="mt-0.5 text-sm text-slate-600">
          {{ filteredSessions.length }} session{{ filteredSessions.length === 1 ? '' : 's' }}
          &middot; Total {{ formatDurationSeconds(filteredTotalSeconds) }}
        </p>
      </div>

      <search class="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
        <div class="w-full sm:w-52">
          <label for="history-subject-filter" class="visually-hidden">
            Filter by subject
          </label>
          <CustomDropdown
            id="history-subject-filter"
            v-model="subjectFilter"
            :options="subjectFilterOptions"
            placeholder="All subjects"
            size="sm"
          />
        </div>

        <label for="history-search" class="visually-hidden">
          Search study logs
        </label>
        <input
          id="history-search"
          v-model="searchQuery"
          type="search"
          placeholder="Search topic or book..."
          class="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 sm:w-56"
        >
      </search>
    </div>

    <div
      v-if="errorMessage"
      role="alert"
      class="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
    >
      {{ errorMessage }}
    </div>

    <div
      v-if="filteredSessions.length === 0"
      class="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600"
    >
      No study sessions logged yet. Use the form above to record your first session.
    </div>

    <div
      v-else
      tabindex="0"
      role="region"
      aria-labelledby="history-heading"
      class="study-table-wrapper overflow-auto rounded-xl border border-slate-200"
    >
      <table class="study-table w-full border-collapse text-left text-sm">
        <caption class="visually-hidden">
          Logged study sessions with subject, topic, start time, stop time, and duration
        </caption>
        <thead class="sticky top-0 z-10 bg-slate-100 text-xs font-semibold tracking-wide text-slate-700 uppercase">
          <tr>
            <th scope="col" class="border-b border-slate-200 px-4 py-3">Subject</th>
            <th scope="col" class="border-b border-slate-200 px-4 py-3">What You Studied</th>
            <th scope="col" class="border-b border-slate-200 px-4 py-3">Started</th>
            <th scope="col" class="border-b border-slate-200 px-4 py-3">Stopped</th>
            <th scope="col" class="border-b border-slate-200 px-4 py-3">Duration</th>
            <th scope="col" class="border-b border-slate-200 px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200 bg-white">
          <tr v-for="session in filteredSessions" :key="session.id" class="hover:bg-slate-50/80">
            <th scope="row" class="px-4 py-3 font-semibold text-slate-900">
              <span class="inline-flex items-center gap-2">
                <span
                  class="h-2.5 w-2.5 shrink-0 rounded-full"
                  :style="{ backgroundColor: session.subjects?.color ?? '#64748b' }"
                />
                {{ session.subjects?.name ?? 'Unknown subject' }}
              </span>
            </th>
            <td class="px-4 py-3 text-slate-800" data-label="Studied">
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
            <td class="px-4 py-3 text-right" data-label="Action">
              <button
                type="button"
                class="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                @click="handleDelete(session.id)"
              >
                Delete
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.study-table-wrapper {
  max-block-size: min(560px, 75vh);
  container-type: inline-size;
}

@container (width < 640px) {
  .study-table-wrapper {
    max-block-size: none;
  }

  .study-table,
  .study-table thead,
  .study-table tbody,
  .study-table tr,
  .study-table th,
  .study-table td {
    display: block;
    white-space: normal;
  }

  .study-table thead {
    display: none;
  }

  .study-table tbody tr {
    padding: 0.75rem 1rem;
  }

  .study-table tbody th {
    padding: 0 0 0.5rem 0;
    font-size: 0.95rem;
  }

  .study-table tbody td {
    padding: 0.25rem 0;
    text-align: left;
  }

  .study-table tbody td::before {
    content: attr(data-label) ": ";
    font-weight: 600;
    color: #475569;
  }
}
</style>
