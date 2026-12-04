<script setup lang="ts">
import type { DropdownOption } from '~/components/CustomDropdown.vue'
import {
  buildPlainDateTimeString,
  formatPlainDateDisplay,
  formatPlainTimeDisplay,
  getCalendarMonthGrid,
  getNowWithOffsetLocal,
  getTodayPlainDate,
  parsePlainDateTimeParts,
  shiftCalendarMonth,
} from '~/utils/temporal'

const props = withDefaults(
  defineProps<{
    modelValue: string
    id: string
    label: string
    required?: boolean
    error?: string
    presets?: { label: string; offsetMinutes: number }[]
  }>(),
  {
    required: false,
    error: '',
    presets: () => [
      { label: 'Now', offsetMinutes: 0 },
      { label: '-30m', offsetMinutes: -30 },
      { label: '-1h', offsetMinutes: -60 },
    ],
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const cardRef = ref<HTMLElement | null>(null)
const dateButtonRef = ref<HTMLButtonElement | null>(null)
const calendarOpen = ref(false)
const openUpward = ref(false)
const activeMonth = ref('')

const parts = computed(() => parsePlainDateTimeParts(props.modelValue))

const hour12 = computed(() => {
  const h = parts.value.hour24 % 12
  return h === 0 ? 12 : h
})

const meridiem = computed<'AM' | 'PM'>(() => (parts.value.hour24 >= 12 ? 'PM' : 'AM'))

const hourOptions: DropdownOption[] = Array.from({ length: 12 }, (_, idx) => {
  const num = idx + 1
  return { value: String(num), label: String(num).padStart(2, '0') }
})

const minuteOptions: DropdownOption[] = Array.from({ length: 60 }, (_, idx) => ({
  value: String(idx),
  label: String(idx).padStart(2, '0'),
}))

const calendarGrid = computed(() => {
  const fallbackYm = parts.value.date.slice(0, 7)
  return getCalendarMonthGrid(activeMonth.value || fallbackYm)
})

const formattedDate = computed(() => formatPlainDateDisplay(parts.value.date))
const formattedTime = computed(() => formatPlainTimeDisplay(parts.value.hour24, parts.value.minute))

watch(
  () => parts.value.date,
  (nextDate) => {
    if (!calendarOpen.value) {
      activeMonth.value = nextDate.slice(0, 7)
    }
  },
  { immediate: true },
)

function emitUpdated(next: Partial<{ date: string; hour24: number; minute: number }>) {
  const merged = {
    date: next.date ?? parts.value.date,
    hour24: next.hour24 ?? parts.value.hour24,
    minute: next.minute ?? parts.value.minute,
  }
  emit('update:modelValue', buildPlainDateTimeString(merged))
}

function updateCalendarPlacement() {
  if (!dateButtonRef.value || !import.meta.client) return
  const rect = dateButtonRef.value.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom
  const spaceAbove = rect.top
  openUpward.value = spaceBelow < 320 && spaceAbove > spaceBelow
}

function toggleCalendar() {
  if (!calendarOpen.value) {
    activeMonth.value = parts.value.date.slice(0, 7)
    updateCalendarPlacement()
  }
  calendarOpen.value = !calendarOpen.value
}

function selectCalendarDay(dateIso: string) {
  emitUpdated({ date: dateIso })
  calendarOpen.value = false
}

function selectToday() {
  const today = getTodayPlainDate()
  activeMonth.value = today.slice(0, 7)
  emitUpdated({ date: today })
  calendarOpen.value = false
}

function prevMonth() {
  activeMonth.value = shiftCalendarMonth(calendarGrid.value.yearMonth, -1)
}

function nextMonth() {
  activeMonth.value = shiftCalendarMonth(calendarGrid.value.yearMonth, 1)
}

function onHourChange(val: string) {
  const h12 = Number.parseInt(val, 10)
  if (Number.isNaN(h12)) return
  const isPm = meridiem.value === 'PM'
  const hour24 = isPm ? (h12 === 12 ? 12 : h12 + 12) : (h12 === 12 ? 0 : h12)
  emitUpdated({ hour24 })
}

function onMinuteChange(val: string) {
  const min = Number.parseInt(val, 10)
  if (Number.isNaN(min)) return
  emitUpdated({ minute: min })
}

function setMeridiem(nextMeridiem: 'AM' | 'PM') {
  if (nextMeridiem === meridiem.value) return
  const h12 = hour12.value
  const hour24 = nextMeridiem === 'PM'
    ? (h12 === 12 ? 12 : h12 + 12)
    : (h12 === 12 ? 0 : h12)
  emitUpdated({ hour24 })
}

function applyPreset(offsetMinutes: number) {
  emit('update:modelValue', getNowWithOffsetLocal(offsetMinutes))
  calendarOpen.value = false
}

function handleOutsideClick(event: MouseEvent) {
  if (!calendarOpen.value || !cardRef.value) return
  if (!cardRef.value.contains(event.target as Node)) {
    calendarOpen.value = false
  }
}

function handleEscapeKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && calendarOpen.value) {
    calendarOpen.value = false
    dateButtonRef.value?.focus()
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleOutsideClick)
  document.addEventListener('keydown', handleEscapeKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutsideClick)
  document.removeEventListener('keydown', handleEscapeKey)
})
</script>

<template>
  <div
    ref="cardRef"
    class="relative rounded-xl border bg-slate-50/70 p-3.5 transition"
    :class="error ? 'border-red-300 bg-red-50/40' : 'border-slate-300'"
  >
    <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
      <label :for="`${id}-date-btn`" class="text-sm font-semibold text-slate-800">
        {{ label }} <span v-if="required" aria-hidden="true" class="text-red-600">*</span>
      </label>
      <span class="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-800 ring-1 ring-slate-200">
        {{ formattedDate }} &middot; {{ formattedTime }}
      </span>
    </div>

    <!-- Date + Time Controls -->
    <div class="space-y-2.5">
      <div class="relative">
        <span class="mb-1 block text-xs font-medium text-slate-600">Date</span>
        <button
          :id="`${id}-date-btn`"
          ref="dateButtonRef"
          type="button"
          :aria-expanded="calendarOpen"
          :aria-controls="`${id}-calendar`"
          :aria-invalid="error ? 'true' : 'false'"
          class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-slate-400 bg-white px-3 py-2 text-left text-sm font-medium text-slate-900 transition hover:border-slate-500"
          @click="toggleCalendar"
        >
          <span class="flex items-center gap-2 truncate">
            <svg
              class="h-4 w-4 shrink-0 text-blue-700"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fill-rule="evenodd"
                d="M5.75 2a.75.75 0 01.75.75V4h7V2.75a.75.75 0 011.5 0V4h.25A2.75 2.75 0 0118 6.75v8.5A2.75 2.75 0 0115.25 18H4.75A2.75 2.75 0 012 15.25v-8.5A2.75 2.75 0 014.75 4H5V2.75A.75.75 0 015.75 2zm-1 5.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H4.75z"
                clip-rule="evenodd"
              />
            </svg>
            <span class="truncate">{{ formattedDate }}</span>
          </span>
          <span class="text-xs font-semibold text-blue-700">
            {{ calendarOpen ? 'Close' : 'Change' }}
          </span>
        </button>

        <!-- Floating Calendar Card Popover (does not shift layout below) -->
        <div
          v-if="calendarOpen"
          :id="`${id}-calendar`"
          role="region"
          :aria-label="`${label} calendar`"
          class="absolute right-0 left-0 z-50 min-w-[260px] rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
          :class="openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'"
        >
        <div class="mb-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Previous month"
            class="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            @click="prevMonth"
          >
            &lsaquo;
          </button>
          <span class="text-sm font-semibold text-slate-900">
            {{ calendarGrid.monthLabel }}
          </span>
          <button
            type="button"
            aria-label="Next month"
            class="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            @click="nextMonth"
          >
            &rsaquo;
          </button>
        </div>

        <div class="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
          <span v-for="dayName in ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']" :key="dayName">
            {{ dayName }}
          </span>
        </div>

        <div class="grid grid-cols-7 gap-1">
          <button
            v-for="cell in calendarGrid.cells"
            :key="cell.date"
            type="button"
            :aria-label="cell.date"
            :aria-pressed="cell.date === parts.date"
            class="flex min-h-[38px] items-center justify-center rounded-lg text-xs font-medium transition"
            :class="[
              cell.date === parts.date
                ? 'bg-blue-700 font-bold text-white'
                : cell.isToday
                  ? 'border border-blue-300 bg-blue-50 font-semibold text-blue-900 hover:bg-blue-100'
                  : cell.inCurrentMonth
                    ? 'text-slate-800 hover:bg-slate-100'
                    : 'text-slate-400 hover:bg-slate-50',
            ]"
            @click="selectCalendarDay(cell.date)"
          >
            {{ cell.day }}
          </button>
        </div>

        <div class="mt-2.5 flex justify-end border-t border-slate-100 pt-2">
          <button
            type="button"
            class="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            @click="selectToday"
          >
            Select Today
          </button>
        </div>
        </div>
      </div>

      <!-- Time Picker Row (Hour, Minute, AM/PM) -->
      <div>
        <span class="mb-1 block text-xs font-medium text-slate-600">Time</span>
        <div class="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1.5">
          <CustomDropdown
            :id="`${id}-hour`"
            :model-value="String(hour12)"
            :options="hourOptions"
            size="sm"
            placeholder="Hr"
            @update:model-value="onHourChange"
          />
          <span class="text-center font-bold text-slate-500" aria-hidden="true">:</span>
          <CustomDropdown
            :id="`${id}-minute`"
            :model-value="String(parts.minute)"
            :options="minuteOptions"
            size="sm"
            placeholder="Min"
            @update:model-value="onMinuteChange"
          />
          <div role="group" :aria-label="`${label} AM or PM`" class="flex rounded-lg border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              :aria-pressed="meridiem === 'AM'"
              class="min-h-[40px] rounded-md px-2.5 text-xs font-semibold transition"
              :class="meridiem === 'AM' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'"
              @click="setMeridiem('AM')"
            >
              AM
            </button>
            <button
              type="button"
              :aria-pressed="meridiem === 'PM'"
              class="min-h-[40px] rounded-md px-2.5 text-xs font-semibold transition"
              :class="meridiem === 'PM' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'"
              @click="setMeridiem('PM')"
            >
              PM
            </button>
          </div>
        </div>
      </div>

      <!-- Quick Presets -->
      <div v-if="presets.length > 0" class="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span class="text-[11px] font-medium text-slate-500">Quick set:</span>
        <button
          v-for="preset in presets"
          :key="preset.label"
          type="button"
          class="min-h-[34px] rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
          @click="applyPreset(preset.offsetMinutes)"
        >
          {{ preset.label }}
        </button>
      </div>
    </div>

    <p v-if="error" class="mt-2 text-xs font-medium text-red-700">
      {{ error }}
    </p>
  </div>
</template>
