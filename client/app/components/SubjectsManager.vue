<script setup lang="ts">
import { SUBJECT_COLORS, type SubjectRow } from '~/composables/useStudyTracker'
import { formatDurationSeconds } from '~/utils/temporal'

defineProps<{
  subjects: SubjectRow[]
  subjectTotals: Map<string, number>
}>()

const { createSubject, deleteSubject } = useStudyTracker()

const name = ref('')
const color = ref<string>(SUBJECT_COLORS[0])
const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

async function handleCreateSubject() {
  errorMessage.value = ''
  successMessage.value = ''
  submitting.value = true

  try {
    const { error } = await createSubject({
      name: name.value,
      color: color.value,
    })

    if (error) {
      errorMessage.value = error
      return
    }

    successMessage.value = `Added subject "${name.value.trim()}".`
    name.value = ''
  } finally {
    submitting.value = false
  }
}

async function handleDelete(id: string) {
  errorMessage.value = ''
  successMessage.value = ''
  const { error } = await deleteSubject(id)
  if (error) {
    errorMessage.value = error
  }
}
</script>

<template>
  <section
    aria-labelledby="subjects-heading"
    class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
  >
    <div class="mb-4">
      <h2 id="subjects-heading" class="text-lg font-bold text-slate-900">
        Subjects You Study
      </h2>
      <p class="mt-0.5 text-sm text-slate-600">
        Create subjects here. They populate the subject selector in your books and study session forms.
      </p>
    </div>

    <form aria-labelledby="subjects-heading" class="mb-5 space-y-3" @submit.prevent="handleCreateSubject">
      <div class="flex flex-col gap-1.5">
        <label for="subject-name" class="text-sm font-medium text-slate-800">
          Subject name <span aria-hidden="true" class="text-red-600">*</span>
        </label>
        <input
          id="subject-name"
          v-model="name"
          name="name"
          type="text"
          required
          maxlength="120"
          placeholder="e.g. System Design, Biology, History"
          class="min-h-[48px] w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400"
        >
      </div>

      <fieldset>
        <legend class="mb-1.5 text-sm font-medium text-slate-800">
          Color tag
        </legend>
        <div class="flex flex-wrap gap-1.5">
          <label
            v-for="swatch in SUBJECT_COLORS"
            :key="swatch"
            class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 transition"
            :class="color === swatch ? 'border-slate-900 scale-105' : 'border-transparent'"
          >
            <input
              v-model="color"
              type="radio"
              name="subject_color"
              :value="swatch"
              class="visually-hidden"
            >
            <span
              class="h-6 w-6 rounded-full"
              :style="{ backgroundColor: swatch }"
              aria-hidden="true"
            />
            <span class="visually-hidden">Color {{ swatch }}</span>
          </label>
        </div>
      </fieldset>

      <div
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-800"
      >
        {{ errorMessage }}
      </div>

      <div
        v-if="successMessage"
        role="status"
        aria-live="polite"
        class="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-900"
      >
        {{ successMessage }}
      </div>

      <button
        type="submit"
        :disabled="submitting"
        class="min-h-[48px] w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {{ submitting ? 'Adding subject...' : 'Add Subject' }}
      </button>
    </form>

    <div v-if="subjects.length === 0" class="text-sm text-slate-600">
      No subjects added yet.
    </div>

    <ul v-else class="divide-y divide-slate-200 rounded-xl border border-slate-200">
      <li
        v-for="subject in subjects"
        :key="subject.id"
        class="flex items-center justify-between gap-3 px-3.5 py-3"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <span
            class="h-3 w-3 shrink-0 rounded-full"
            :style="{ backgroundColor: subject.color }"
          />
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-slate-900">
              {{ subject.name }}
            </p>
            <p class="text-xs text-slate-600">
              Total logged: {{ formatDurationSeconds(subjectTotals.get(subject.id) ?? 0) }}
            </p>
          </div>
        </div>
        <button
          type="button"
          class="min-h-[44px] shrink-0 rounded-lg px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
          @click="handleDelete(subject.id)"
        >
          Delete
        </button>
      </li>
    </ul>
  </section>
</template>
