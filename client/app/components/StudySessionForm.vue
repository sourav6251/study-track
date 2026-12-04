<script setup lang="ts">
import type { DropdownOption } from '~/components/CustomDropdown.vue'
import type { BookWithSubject, SubjectRow } from '~/composables/useStudyTracker'
import {
  calculateDurationFromInputs,
  datetimeLocalToIso,
  getDefaultStudyWindow,
} from '~/utils/temporal'

const props = defineProps<{
  subjects: SubjectRow[]
  books: BookWithSubject[]
  prefill?: {
    subjectId: string
    bookId: string
    studyTopic: string
    nonce: number
  } | null
}>()

const emit = defineEmits<{
  saved: []
}>()

const { createStudySession } = useStudyTracker()

const subjectId = ref('')
const bookId = ref('')
const studyTopic = ref('')
const startLocal = ref('')
const stopLocal = ref('')
const notes = ref('')

const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

onMounted(() => {
  const defaults = getDefaultStudyWindow()
  startLocal.value = defaults.startLocal
  stopLocal.value = defaults.stopLocal
  if (!subjectId.value && props.subjects.length > 0) {
    subjectId.value = props.subjects[0]!.id
  }
})

watch(
  () => props.subjects,
  (list) => {
    if (!subjectId.value && list.length > 0) {
      subjectId.value = list[0]!.id
    } else if (subjectId.value && !list.some(s => s.id === subjectId.value)) {
      subjectId.value = list[0]?.id ?? ''
    }
  },
)

watch(
  () => props.prefill,
  (next) => {
    if (!next) return
    subjectId.value = next.subjectId
    bookId.value = next.bookId
    studyTopic.value = next.studyTopic
    errorMessage.value = ''
    successMessage.value = ''
  },
)

const filteredBooks = computed(() => {
  if (!subjectId.value) return props.books
  return props.books.filter(b => b.subject_id === subjectId.value)
})

const subjectOptions = computed<DropdownOption[]>(() =>
  props.subjects.map(s => ({
    value: s.id,
    label: s.name,
    color: s.color,
  })),
)

const bookOptions = computed<DropdownOption[]>(() => [
  { value: '', label: 'None / Custom topic' },
  ...filteredBooks.value.map(b => ({
    value: b.id,
    label: b.title,
    badge: b.status === 'studying' ? 'Studying now' : b.status,
    description: b.author ? `by ${b.author}` : undefined,
  })),
])

watch(subjectId, () => {
  if (bookId.value && !filteredBooks.value.some(b => b.id === bookId.value)) {
    bookId.value = ''
  }
})

function onBookSelect() {
  const selected = props.books.find(b => b.id === bookId.value)
  if (selected && !studyTopic.value.trim()) {
    studyTopic.value = selected.title
  } else if (selected) {
    studyTopic.value = selected.title
  }
}

const durationInfo = computed(() =>
  calculateDurationFromInputs(startLocal.value, stopLocal.value),
)

async function handleSubmit() {
  errorMessage.value = ''
  successMessage.value = ''

  if (!subjectId.value) {
    errorMessage.value = 'Select a subject from your already-added subjects list first.'
    return
  }

  if (!studyTopic.value.trim()) {
    errorMessage.value = 'Enter what you studied (book, chapter, or topic).'
    return
  }

  if (!durationInfo.value.valid) {
    errorMessage.value = durationInfo.value.error ?? 'Stop time must be after start time.'
    return
  }

  submitting.value = true
  try {
    const startedAtIso = datetimeLocalToIso(startLocal.value)
    const endedAtIso = datetimeLocalToIso(stopLocal.value)

    const { error } = await createStudySession({
      subject_id: subjectId.value,
      book_id: bookId.value || null,
      study_topic: studyTopic.value,
      started_at: startedAtIso,
      ended_at: endedAtIso,
      notes: notes.value,
    })

    if (error) {
      errorMessage.value = error
      return
    }

    successMessage.value = `Logged ${durationInfo.value.formatted} for "${studyTopic.value.trim()}".`
    studyTopic.value = ''
    bookId.value = ''
    notes.value = ''
    const defaults = getDefaultStudyWindow()
    startLocal.value = defaults.startLocal
    stopLocal.value = defaults.stopLocal
    emit('saved')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section
    aria-labelledby="log-session-heading"
    class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
  >
    <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0">
        <h2 id="log-session-heading" class="text-lg font-bold text-slate-900">
          Log Completed Study Session
        </h2>
        <p class="mt-0.5 text-sm text-slate-600">
          Choose from your added subjects and enter your exact start and stop time.
        </p>
      </div>
      <div
        class="w-full shrink-0 rounded-lg border px-3 py-2 text-center text-sm font-semibold sm:w-auto sm:py-1.5"
        :class="
          durationInfo.valid
            ? 'border-blue-200 bg-blue-50 text-blue-800'
            : 'border-slate-200 bg-slate-50 text-slate-600'
        "
      >
        Duration: {{ durationInfo.formatted }}
      </div>
    </div>

    <div
      v-if="subjects.length === 0"
      class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-700"
    >
      Add at least one subject in the <strong>Subjects</strong> panel first so you can select it here.
    </div>

    <form
      v-else
      aria-labelledby="log-session-heading"
      class="space-y-4"
      @submit.prevent="handleSubmit"
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-1.5">
          <label for="session-subject" class="text-sm font-medium text-slate-800">
            Subject <span aria-hidden="true" class="text-red-600">*</span>
          </label>
          <CustomDropdown
            id="session-subject"
            v-model="subjectId"
            name="subject_id"
            :options="subjectOptions"
            placeholder="Select a subject"
            required
          />
        </div>

        <div class="flex min-w-0 flex-col gap-1.5">
          <label for="session-book" class="text-sm font-medium text-slate-800">
            Book / Reading item (optional)
          </label>
          <CustomDropdown
            id="session-book"
            v-model="bookId"
            name="book_id"
            :options="bookOptions"
            placeholder="None / Custom topic"
            @change="onBookSelect"
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="session-topic" class="text-sm font-medium text-slate-800">
          What did you study? <span aria-hidden="true" class="text-red-600">*</span>
        </label>
        <input
          id="session-topic"
          v-model="studyTopic"
          name="study_topic"
          type="text"
          required
          maxlength="250"
          placeholder="e.g. Designing Data-Intensive Applications — Chapter 5"
          class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
        >
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <DateTimeCard
          id="session-start"
          v-model="startLocal"
          label="Started studying"
          required
          :presets="[
            { label: '-2h', offsetMinutes: -120 },
            { label: '-1h', offsetMinutes: -60 },
            { label: '-30m', offsetMinutes: -30 },
            { label: 'Now', offsetMinutes: 0 },
          ]"
        />

        <DateTimeCard
          id="session-stop"
          v-model="stopLocal"
          label="Stopped studying"
          required
          :error="startLocal && stopLocal && !durationInfo.valid ? (durationInfo.error ?? '') : ''"
          :presets="[
            { label: '-15m', offsetMinutes: -15 },
            { label: 'Now', offsetMinutes: 0 },
          ]"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="session-notes" class="text-sm font-medium text-slate-800">
          Notes (optional)
        </label>
        <textarea
          id="session-notes"
          v-model="notes"
          name="notes"
          rows="2"
          placeholder="Key takeaways, pages read, or next step..."
          class="w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
        />
      </div>

      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
      >
        {{ errorMessage }}
      </div>

      <div
        v-if="successMessage"
        role="status"
        aria-live="polite"
        class="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
      >
        {{ successMessage }}
      </div>

      <button
        type="submit"
        :disabled="submitting"
        class="min-h-[48px] w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {{ submitting ? 'Saving session...' : 'Save Study Session' }}
      </button>
    </form>
  </section>
</template>
