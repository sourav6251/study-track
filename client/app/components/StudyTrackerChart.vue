<script setup lang="ts">
import type { StudySessionWithRelations, SubjectRow } from '~/composables/useStudyTracker'
import { formatDurationSeconds } from '~/utils/temporal'

const props = defineProps<{
  subjects: SubjectRow[]
  sessions: StudySessionWithRelations[]
}>()

const dayWindow = ref<7 | 14>(7)
const todayKey = ref('')

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

onMounted(() => {
  todayKey.value = toLocalDateKey(new Date())
})

interface DayBucket {
  key: string
  shortLabel: string
  fullLabel: string
  seconds: number
}

const dailyBuckets = computed<DayBucket[]>(() => {
  const anchor = todayKey.value ? new Date(`${todayKey.value}T12:00:00`) : new Date()
  const totalsByDay = new Map<string, number>()

  for (const session of props.sessions) {
    const key = toLocalDateKey(new Date(session.started_at))
    totalsByDay.set(key, (totalsByDay.get(key) ?? 0) + (session.duration_seconds ?? 0))
  }

  const buckets: DayBucket[] = []
  const shortFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
  const dayNumFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

  for (let offset = dayWindow.value - 1; offset >= 0; offset -= 1) {
    const d = new Date(anchor)
    d.setDate(anchor.getDate() - offset)
    const key = toLocalDateKey(d)
    buckets.push({
      key,
      shortLabel: dayWindow.value === 7 ? shortFmt.format(d) : String(d.getDate()),
      fullLabel: dayNumFmt.format(d),
      seconds: totalsByDay.get(key) ?? 0,
    })
  }

  return buckets
})

const maxDailySeconds = computed(() =>
  Math.max(1, ...dailyBuckets.value.map(b => b.seconds)),
)

const windowTotalSeconds = computed(() =>
  dailyBuckets.value.reduce((acc, b) => acc + b.seconds, 0),
)

interface SubjectSlice {
  id: string
  name: string
  color: string
  seconds: number
  percent: number
}

const subjectSlices = computed<SubjectSlice[]>(() => {
  const totals = new Map<string, number>()
  for (const session of props.sessions) {
    totals.set(session.subject_id, (totals.get(session.subject_id) ?? 0) + (session.duration_seconds ?? 0))
  }

  const grandTotal = Array.from(totals.values()).reduce((acc, v) => acc + v, 0)
  if (grandTotal <= 0) return []

  const subjectLookup = new Map(props.subjects.map(s => [s.id, s]))

  return Array.from(totals.entries())
    .map(([id, seconds]) => {
      const subj = subjectLookup.get(id)
      return {
        id,
        name: subj?.name ?? 'Unknown subject',
        color: subj?.color ?? '#64748b',
        seconds,
        percent: Math.round((seconds / grandTotal) * 1000) / 10,
      }
    })
    .sort((a, b) => b.seconds - a.seconds)
})

const totalAllTimeSeconds = computed(() =>
  subjectSlices.value.reduce((acc, s) => acc + s.seconds, 0),
)

const donutGradient = computed(() => {
  if (subjectSlices.value.length === 0) {
    return 'conic-gradient(#e2e8f0 0% 100%)'
  }
  const total = totalAllTimeSeconds.value || 1
  let cursor = 0
  const stops: string[] = []

  for (const slice of subjectSlices.value) {
    const start = cursor
    const pct = (slice.seconds / total) * 100
    cursor += pct
    stops.push(`${slice.color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`)
  }

  return `conic-gradient(${stops.join(', ')})`
})
</script>

<template>
  <section
    aria-labelledby="chart-heading"
    class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
  >
    <div class="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 id="chart-heading" class="text-lg font-bold text-slate-900">
          Study Progress Chart
        </h2>
        <p class="mt-0.5 text-sm text-slate-600">
          Daily activity ({{ formatDurationSeconds(windowTotalSeconds) }} in last {{ dayWindow }} days) and breakdown by subject.
        </p>
      </div>

      <div
        role="group"
        aria-label="Chart time range"
        class="inline-flex w-full rounded-lg bg-slate-100 p-1 sm:w-auto"
      >
        <button
          type="button"
          class="min-h-[44px] flex-1 rounded-md px-3 text-xs font-semibold transition sm:min-h-[36px] sm:flex-initial"
          :class="dayWindow === 7 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'"
          @click="dayWindow = 7"
        >
          7 days
        </button>
        <button
          type="button"
          class="min-h-[44px] flex-1 rounded-md px-3 text-xs font-semibold transition sm:min-h-[36px] sm:flex-initial"
          :class="dayWindow === 14 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'"
          @click="dayWindow = 14"
        >
          14 days
        </button>
      </div>
    </div>

    <div class="grid gap-6 lg:grid-cols-12">
      <!-- Daily Bar Chart -->
      <div class="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-7">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h3 class="text-xs font-semibold tracking-wide text-slate-700 uppercase">
            Daily Study Time (Last {{ dayWindow }} Days)
          </h3>
          <span class="text-xs text-slate-500">
            Peak: {{ formatDurationSeconds(maxDailySeconds === 1 && windowTotalSeconds === 0 ? 0 : maxDailySeconds) }}
          </span>
        </div>

        <div
          class="grid h-44 items-end gap-1.5 sm:gap-2"
          :style="{ gridTemplateColumns: `repeat(${dailyBuckets.length}, minmax(0, 1fr))` }"
          role="img"
          :aria-label="`Daily study time bar chart for the last ${dayWindow} days, total ${formatDurationSeconds(windowTotalSeconds)}`"
        >
          <div
            v-for="bucket in dailyBuckets"
            :key="bucket.key"
            class="group flex h-full min-w-0 flex-col items-center justify-end gap-1.5"
          >
            <div class="relative flex w-full flex-1 items-end justify-center">
              <div
                class="w-full max-w-[2.25rem] rounded-t-md transition-all"
                :class="bucket.seconds > 0 ? 'bg-blue-700 group-hover:bg-blue-800' : 'bg-slate-200'"
                :style="{
                  height: bucket.seconds > 0
                    ? `${Math.max(10, Math.round((bucket.seconds / maxDailySeconds) * 100))}%`
                    : '4px',
                }"
                :title="`${bucket.fullLabel}: ${formatDurationSeconds(bucket.seconds)}`"
              />
            </div>
            <span class="text-[11px] font-medium text-slate-600">
              {{ bucket.shortLabel }}
            </span>
          </div>
        </div>

        <dl class="visually-hidden">
          <template v-for="bucket in dailyBuckets" :key="`sr-${bucket.key}`">
            <dt>{{ bucket.fullLabel }}</dt>
            <dd>{{ formatDurationSeconds(bucket.seconds) }}</dd>
          </template>
        </dl>
      </div>

      <!-- Subject Distribution Donut Chart -->
      <div class="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:col-span-5">
        <h3 class="mb-3 text-xs font-semibold tracking-wide text-slate-700 uppercase">
          Time by Subject
        </h3>

        <div v-if="subjectSlices.length === 0" class="py-10 text-center text-sm text-slate-500">
          Log a study session to see your subject chart.
        </div>

        <div v-else class="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <div
            class="relative flex h-36 w-36 shrink-0 items-center justify-center rounded-full"
            :style="{ background: donutGradient }"
            role="img"
            :aria-label="`Subject breakdown donut chart, total ${formatDurationSeconds(totalAllTimeSeconds)}`"
          >
            <div class="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white px-2 text-center shadow-xs">
              <span class="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                Total
              </span>
              <span class="text-xs font-bold text-slate-900">
                {{ formatDurationSeconds(totalAllTimeSeconds) }}
              </span>
            </div>
          </div>

          <dl class="w-full min-w-0 flex-1 space-y-2 text-xs">
            <div
              v-for="slice in subjectSlices"
              :key="slice.id"
              class="flex items-center justify-between gap-2"
            >
              <dt class="flex min-w-0 items-center gap-2 font-medium text-slate-800">
                <span
                  class="h-2.5 w-2.5 shrink-0 rounded-full"
                  :style="{ backgroundColor: slice.color }"
                  aria-hidden="true"
                />
                <span class="truncate">{{ slice.name }}</span>
              </dt>
              <dd class="shrink-0 font-semibold text-slate-700">
                {{ slice.percent }}% &middot; {{ formatDurationSeconds(slice.seconds) }}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  </section>
</template>
