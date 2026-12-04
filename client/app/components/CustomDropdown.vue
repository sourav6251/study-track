<script setup lang="ts">
export interface DropdownOption {
  value: string
  label: string
  color?: string
  badge?: string
  description?: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: DropdownOption[]
    id: string
    name?: string
    placeholder?: string
    required?: boolean
    disabled?: boolean
    size?: 'sm' | 'md'
    emptyText?: string
  }>(),
  {
    name: undefined,
    placeholder: 'Select an option',
    required: false,
    disabled: false,
    size: 'md',
    emptyText: 'No options available',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'change': [value: string]
}>()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const isOpen = ref(false)
const openUpward = ref(false)
const activeIndex = ref(-1)

const selectedOption = computed(() =>
  props.options.find(opt => opt.value === props.modelValue) ?? null,
)

function updatePlacement() {
  if (!triggerRef.value || !import.meta.client) return
  const rect = triggerRef.value.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom
  const spaceAbove = rect.top
  openUpward.value = spaceBelow < 240 && spaceAbove > spaceBelow
}

function openMenu() {
  if (props.disabled) return
  updatePlacement()
  isOpen.value = true
  const currentIdx = props.options.findIndex(opt => opt.value === props.modelValue)
  activeIndex.value = currentIdx >= 0 ? currentIdx : (props.options.length > 0 ? 0 : -1)
}

function closeMenu(restoreFocus = false) {
  isOpen.value = false
  activeIndex.value = -1
  if (restoreFocus) {
    triggerRef.value?.focus()
  }
}

function toggleMenu() {
  if (isOpen.value) {
    closeMenu()
  } else {
    openMenu()
  }
}

function selectOption(option: DropdownOption) {
  emit('update:modelValue', option.value)
  emit('change', option.value)
  closeMenu(true)
}

function handleTriggerKeydown(event: KeyboardEvent) {
  if (props.disabled) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (!isOpen.value) {
      openMenu()
    } else if (props.options.length > 0) {
      activeIndex.value = (activeIndex.value + 1) % props.options.length
    }
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (!isOpen.value) {
      openMenu()
    } else if (props.options.length > 0) {
      activeIndex.value = (activeIndex.value - 1 + props.options.length) % props.options.length
    }
  } else if (event.key === 'Enter' || event.key === ' ') {
    if (isOpen.value && activeIndex.value >= 0 && props.options[activeIndex.value]) {
      event.preventDefault()
      selectOption(props.options[activeIndex.value]!)
    } else if (!isOpen.value) {
      event.preventDefault()
      openMenu()
    }
  } else if (event.key === 'Escape' && isOpen.value) {
    event.preventDefault()
    closeMenu(true)
  } else if (event.key === 'Tab' && isOpen.value) {
    closeMenu()
  }
}

function handleOutsideClick(event: MouseEvent) {
  if (!isOpen.value || !rootRef.value) return
  if (!rootRef.value.contains(event.target as Node)) {
    closeMenu()
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleOutsideClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutsideClick)
})
</script>

<template>
  <div ref="rootRef" class="relative w-full">
    <input
      v-if="name"
      type="hidden"
      :name="name"
      :value="modelValue"
    >

    <button
      :id="id"
      ref="triggerRef"
      type="button"
      role="combobox"
      :aria-expanded="isOpen"
      :aria-controls="`${id}-listbox`"
      :aria-required="required ? 'true' : undefined"
      :aria-activedescendant="isOpen && activeIndex >= 0 ? `${id}-opt-${activeIndex}` : undefined"
      :disabled="disabled"
      class="flex w-full items-center justify-between gap-2 rounded-lg border bg-white text-left transition disabled:cursor-not-allowed disabled:opacity-60"
      :class="[
        size === 'sm' ? 'min-h-[44px] px-3 py-2 text-sm' : 'min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm',
        isOpen ? 'border-blue-700 ring-2 ring-blue-100' : 'border-slate-400 hover:border-slate-500',
      ]"
      @click="toggleMenu"
      @keydown="handleTriggerKeydown"
    >
      <span class="flex min-w-0 flex-1 items-center gap-2">
        <span
          v-if="selectedOption?.color"
          class="h-2.5 w-2.5 shrink-0 rounded-full"
          :style="{ backgroundColor: selectedOption.color }"
          aria-hidden="true"
        />
        <span
          class="truncate font-medium"
          :class="selectedOption ? 'text-slate-900' : 'text-slate-400'"
        >
          {{ selectedOption ? selectedOption.label : placeholder }}
        </span>
        <span
          v-if="selectedOption?.badge"
          class="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
        >
          {{ selectedOption.badge }}
        </span>
      </span>

      <svg
        class="h-4 w-4 shrink-0 text-slate-500 transition-transform"
        :class="{ 'rotate-180': isOpen }"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fill-rule="evenodd"
          d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
          clip-rule="evenodd"
        />
      </svg>
    </button>

    <div
      v-if="isOpen"
      :id="`${id}-listbox`"
      role="listbox"
      class="absolute right-0 left-0 z-40 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
      :class="openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'"
    >
      <p
        v-if="options.length === 0"
        class="px-3 py-2.5 text-sm text-slate-500"
      >
        {{ emptyText }}
      </p>

      <button
        v-for="(option, index) in options"
        :id="`${id}-opt-${index}`"
        :key="option.value || `__opt_${index}`"
        type="button"
        role="option"
        :aria-selected="option.value === modelValue"
        class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition"
        :class="[
          option.value === modelValue
            ? 'bg-blue-50 font-semibold text-blue-900'
            : activeIndex === index
              ? 'bg-slate-100 text-slate-900'
              : 'text-slate-800 hover:bg-slate-50',
        ]"
        @mouseenter="activeIndex = index"
        @click="selectOption(option)"
      >
        <span class="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            v-if="option.color"
            class="h-2.5 w-2.5 shrink-0 rounded-full"
            :style="{ backgroundColor: option.color }"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate">{{ option.label }}</span>
            <span v-if="option.description" class="block truncate text-xs font-normal text-slate-500">
              {{ option.description }}
            </span>
          </span>
        </span>

        <span class="flex shrink-0 items-center gap-2">
          <span
            v-if="option.badge"
            class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
          >
            {{ option.badge }}
          </span>
          <svg
            v-if="option.value === modelValue"
            class="h-4 w-4 text-blue-700"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fill-rule="evenodd"
              d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
              clip-rule="evenodd"
            />
          </svg>
        </span>
      </button>
    </div>
  </div>
</template>
