<script setup lang="ts">
import type { DropdownOption } from '~/components/CustomDropdown.vue'
import type { BookWithSubject, SubjectRow } from '~/composables/useStudyTracker'
import type { BookStatus } from '~/types/database.types'

const props = defineProps<{
  subjects: SubjectRow[]
  books: BookWithSubject[]
}>()

const emit = defineEmits<{
  logSessionForBook: [payload: { subjectId: string; bookId: string; studyTopic: string }]
}>()

const { createBook, updateBook, deleteBook } = useStudyTracker()

const subjectId = ref('')
const title = ref('')
const author = ref('')
const status = ref<BookStatus>('studying')
const currentPage = ref<string>('')
const totalPages = ref<string>('')
const notes = ref('')

const statusFilter = ref<'all' | BookStatus>('all')
const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

watch(
  () => props.subjects,
  (list) => {
    if (!subjectId.value && list.length > 0) {
      subjectId.value = list[0]!.id
    } else if (subjectId.value && !list.some(s => s.id === subjectId.value)) {
      subjectId.value = list[0]?.id ?? ''
    }
  },
  { immediate: true },
)

const filteredBooks = computed(() => {
  if (statusFilter.value === 'all') return props.books
  return props.books.filter(b => b.status === statusFilter.value)
})

const subjectOptions = computed<DropdownOption[]>(() =>
  props.subjects.map(s => ({
    value: s.id,
    label: s.name,
    color: s.color,
  })),
)

const statusOptions: DropdownOption[] = [
  { value: 'studying', label: 'Studying right now', color: '#059669' },
  { value: 'planned', label: 'Planned', color: '#d97706' },
  { value: 'completed', label: 'Completed', color: '#475569' },
]

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const num = Number.parseInt(trimmed, 10)
  return Number.isNaN(num) ? null : num
}

async function handleAddBook() {
  errorMessage.value = ''
  successMessage.value = ''

  const parsedCurrent = parseOptionalInt(currentPage.value)
  const parsedTotal = parseOptionalInt(totalPages.value)

  if (parsedCurrent !== null && parsedCurrent < 0) {
    errorMessage.value = 'Current page cannot be negative.'
    return
  }
  if (parsedTotal !== null && parsedTotal <= 0) {
    errorMessage.value = 'Total pages must be greater than 0.'
    return
  }
  if (parsedCurrent !== null && parsedTotal !== null && parsedCurrent > parsedTotal) {
    errorMessage.value = 'Current page cannot exceed total pages.'
    return
  }

  submitting.value = true
  try {
    const { error } = await createBook({
      subject_id: subjectId.value,
      title: title.value,
      author: author.value,
      status: status.value,
      current_page: parsedCurrent,
      total_pages: parsedTotal,
      notes: notes.value,
    })

    if (error) {
      errorMessage.value = error
      return
    }

    successMessage.value = `Added "${title.value.trim()}".`
    title.value = ''
    author.value = ''
    status.value = 'studying'
    currentPage.value = ''
    totalPages.value = ''
    notes.value = ''
  } finally {
    submitting.value = false
  }
}

async function handleStatusChange(book: BookWithSubject, nextStatus: BookStatus) {
  errorMessage.value = ''
  const { error } = await updateBook(book.id, { status: nextStatus })
  if (error) {
    errorMessage.value = error
  }
}

async function handlePageUpdate(book: BookWithSubject, rawPage: string) {
  errorMessage.value = ''
  const parsed = parseOptionalInt(rawPage)
  if (parsed !== null && parsed < 0) {
    errorMessage.value = 'Page number cannot be negative.'
    return
  }
  if (parsed !== null && book.total_pages !== null && parsed > book.total_pages) {
    errorMessage.value = `Current page cannot exceed total pages (${book.total_pages}).`
    return
  }
  const { error } = await updateBook(book.id, { current_page: parsed })
  if (error) {
    errorMessage.value = error
  }
}

async function handleDeleteBook(id: string) {
  errorMessage.value = ''
  const { error } = await deleteBook(id)
  if (error) {
    errorMessage.value = error
  }
}

function progressPercent(book: BookWithSubject): number | null {
  if (book.current_page === null || book.total_pages === null || book.total_pages <= 0) {
    return null
  }
  return Math.min(100, Math.round((book.current_page / book.total_pages) * 100))
}

function statusLabel(value: string): string {
  switch (value) {
    case 'studying':
      return 'Studying right now'
    case 'planned':
      return 'Planned'
    case 'completed':
      return 'Completed'
    default:
      return value
  }
}
</script>

<template>
  <section
    aria-labelledby="books-heading"
    class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
  >
    <div class="mb-4">
      <h2 id="books-heading" class="text-lg font-bold text-slate-900">
        Books &amp; What I Study Right Now
      </h2>
      <p class="mt-0.5 text-sm text-slate-600">
        Add books you are reading or topics you are studying right now and track your reading progress.
      </p>
    </div>

    <div
      v-if="subjects.length === 0"
      class="mb-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-700"
    >
      Create a subject first to link your books and current studies.
    </div>

    <form v-else aria-labelledby="books-heading" class="mb-6 space-y-4 border-b border-slate-200 pb-6" @submit.prevent="handleAddBook">
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-1.5">
          <label for="book-subject" class="text-sm font-medium text-slate-800">
            Subject <span aria-hidden="true" class="text-red-600">*</span>
          </label>
          <CustomDropdown
            id="book-subject"
            v-model="subjectId"
            name="subject_id"
            :options="subjectOptions"
            placeholder="Select a subject"
            required
          />
        </div>

        <div class="flex min-w-0 flex-col gap-1.5">
          <label for="book-status" class="text-sm font-medium text-slate-800">
            Status
          </label>
          <CustomDropdown
            id="book-status"
            v-model="status"
            name="status"
            :options="statusOptions"
          />
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <label for="book-title" class="text-sm font-medium text-slate-800">
            Book title / Current study <span aria-hidden="true" class="text-red-600">*</span>
          </label>
          <input
            id="book-title"
            v-model="title"
            name="title"
            type="text"
            required
            maxlength="200"
            placeholder="e.g. Clean Architecture"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
          >
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="book-author" class="text-sm font-medium text-slate-800">
            Author (optional)
          </label>
          <input
            id="book-author"
            v-model="author"
            name="author"
            type="text"
            maxlength="120"
            placeholder="e.g. Robert C. Martin"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
          >
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="flex flex-col gap-1.5">
          <label for="book-current-page" class="text-sm font-medium text-slate-800">
            Current page (optional)
          </label>
          <input
            id="book-current-page"
            v-model="currentPage"
            name="current_page"
            type="number"
            min="0"
            inputmode="numeric"
            placeholder="e.g. 42"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
          >
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="book-total-pages" class="text-sm font-medium text-slate-800">
            Total pages (optional)
          </label>
          <input
            id="book-total-pages"
            v-model="totalPages"
            name="total_pages"
            type="number"
            min="1"
            inputmode="numeric"
            placeholder="e.g. 350"
            class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
          >
        </div>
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
        class="min-h-[48px] w-full rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {{ submitting ? 'Adding book...' : 'Add Book / Study Item' }}
      </button>
    </form>

    <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <h3 class="text-sm font-semibold tracking-wide text-slate-700 uppercase">
        Your Reading &amp; Study List ({{ filteredBooks.length }})
      </h3>
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filter books by status">
        <button
          v-for="tab in (['all', 'studying', 'planned', 'completed'] as const)"
          :key="tab"
          type="button"
          class="min-h-[44px] rounded-lg px-3 text-xs font-semibold transition"
          :class="
            statusFilter === tab
              ? 'bg-blue-700 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          "
          @click="statusFilter = tab"
        >
          {{ tab === 'all' ? 'All' : statusLabel(tab) }}
        </button>
      </div>
    </div>

    <div
      v-if="filteredBooks.length === 0"
      class="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600"
    >
      No books or current study items in this view yet.
    </div>

    <ul v-else class="space-y-3">
      <li
        v-for="book in filteredBooks"
        :key="book.id"
        class="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span
                v-if="book.subjects"
                class="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200"
              >
                <span
                  class="h-2 w-2 rounded-full"
                  :style="{ backgroundColor: book.subjects.color }"
                />
                {{ book.subjects.name }}
              </span>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="{
                  'bg-emerald-100 text-emerald-900': book.status === 'studying',
                  'bg-amber-100 text-amber-900': book.status === 'planned',
                  'bg-slate-200 text-slate-800': book.status === 'completed',
                }"
              >
                {{ statusLabel(book.status) }}
              </span>
            </div>
            <p class="mt-2 font-semibold text-slate-900">
              {{ book.title }}
            </p>
            <p v-if="book.author" class="text-sm text-slate-600">
              by {{ book.author }}
            </p>
          </div>

          <div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <div class="col-span-2 sm:w-48">
              <CustomDropdown
                :id="`book-status-${book.id}`"
                :model-value="book.status"
                :options="statusOptions"
                size="sm"
                @change="(next) => handleStatusChange(book, next as BookStatus)"
              />
            </div>
            <button
              type="button"
              class="min-h-[44px] rounded-lg bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              @click="
                emit('logSessionForBook', {
                  subjectId: book.subject_id,
                  bookId: book.id,
                  studyTopic: book.title,
                })
              "
            >
              Log session
            </button>
            <button
              type="button"
              class="min-h-[44px] rounded-lg px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
              @click="handleDeleteBook(book.id)"
            >
              Remove
            </button>
          </div>
        </div>

        <div
          v-if="book.total_pages || book.current_page !== null"
          class="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3"
        >
          <div class="flex items-center gap-2 text-xs text-slate-700">
            <label :for="`page-${book.id}`" class="font-medium">Page:</label>
            <input
              :id="`page-${book.id}`"
              type="number"
              min="0"
              :max="book.total_pages ?? undefined"
              :value="book.current_page ?? ''"
              class="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              @change="handlePageUpdate(book, ($event.target as HTMLInputElement).value)"
            >
            <span v-if="book.total_pages">/ {{ book.total_pages }}</span>
          </div>
          <div
            v-if="progressPercent(book) !== null"
            class="flex flex-1 items-center gap-2"
          >
            <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
              <div
                class="h-full rounded-full bg-blue-700 transition-all"
                :style="{ width: `${progressPercent(book)}%` }"
              />
            </div>
            <span class="text-xs font-semibold text-slate-700">
              {{ progressPercent(book) }}%
            </span>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>
