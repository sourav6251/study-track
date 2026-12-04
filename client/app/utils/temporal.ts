import { Temporal as PolyfillTemporal } from 'temporal-polyfill'

type TemporalLike = typeof PolyfillTemporal

function getTemporal(): TemporalLike {
  if (typeof globalThis !== 'undefined' && 'Temporal' in globalThis && (globalThis as { Temporal?: TemporalLike }).Temporal) {
    return (globalThis as { Temporal: TemporalLike }).Temporal
  }
  return PolyfillTemporal
}

function getLocalTimeZone(): string {
  const T = getTemporal()
  try {
    return T.Now.timeZoneId()
  } catch {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  }
}

/**
 * Convert a `<input type="datetime-local">` value (`YYYY-MM-DDTHH:mm`) in the user's
 * local time zone into an ISO 8601 UTC timestamp string (`YYYY-MM-DDTHH:mm:ssZ`).
 */
export function datetimeLocalToIso(localValue: string): string {
  const T = getTemporal()
  const plainDateTime = T.PlainDateTime.from(localValue)
  const zoned = plainDateTime.toZonedDateTime(getLocalTimeZone())
  return zoned.toInstant().toString()
}

/**
 * Convert an ISO 8601 timestamp (or current time) into `YYYY-MM-DDTHH:mm`
 * for `<input type="datetime-local">` in the user's local time zone.
 */
export function isoToDatetimeLocal(iso?: string): string {
  const T = getTemporal()
  const tz = getLocalTimeZone()
  const zoned = iso
    ? T.Instant.from(iso).toZonedDateTimeISO(tz)
    : T.Now.zonedDateTimeISO(tz)
  const datePart = zoned.toPlainDate().toString()
  const timePart = zoned.toPlainTime().toString({ smallestUnit: 'minute' })
  return `${datePart}T${timePart}`
}

/**
 * Return sensible default start/stop `datetime-local` values (last 1 hour).
 */
export function getDefaultStudyWindow(): { startLocal: string; stopLocal: string } {
  const T = getTemporal()
  const tz = getLocalTimeZone()
  const now = T.Now.zonedDateTimeISO(tz).round({ smallestUnit: 'minute' })
  const oneHourAgo = now.subtract({ hours: 1 })
  return {
    startLocal: `${oneHourAgo.toPlainDate().toString()}T${oneHourAgo.toPlainTime().toString({ smallestUnit: 'minute' })}`,
    stopLocal: `${now.toPlainDate().toString()}T${now.toPlainTime().toString({ smallestUnit: 'minute' })}`,
  }
}

export interface ComputedDuration {
  valid: boolean
  seconds: number
  formatted: string
  isoDuration: string
  error?: string
}

/**
 * Compute and format the duration between two `datetime-local` values using Temporal.
 */
export function calculateDurationFromInputs(startLocal: string, stopLocal: string): ComputedDuration {
  if (!startLocal || !stopLocal) {
    return {
      valid: false,
      seconds: 0,
      formatted: '—',
      isoDuration: 'PT0S',
      error: 'Enter both start and stop times.',
    }
  }

  try {
    const T = getTemporal()
    const tz = getLocalTimeZone()
    const start = T.PlainDateTime.from(startLocal).toZonedDateTime(tz)
    const stop = T.PlainDateTime.from(stopLocal).toZonedDateTime(tz)
    const diff = start.until(stop, { largestUnit: 'hour', smallestUnit: 'second' })

    if (diff.sign <= 0) {
      return {
        valid: false,
        seconds: 0,
        formatted: 'Invalid range',
        isoDuration: 'PT0S',
        error: 'Stop time must be after start time.',
      }
    }

    const totalSeconds = Math.round(diff.total({ unit: 'second', relativeTo: start }))
    return {
      valid: true,
      seconds: totalSeconds,
      formatted: formatDurationSeconds(totalSeconds),
      isoDuration: diff.toString(),
    }
  } catch {
    return {
      valid: false,
      seconds: 0,
      formatted: '—',
      isoDuration: 'PT0S',
      error: 'Enter valid start and stop dates and times.',
    }
  }
}

/**
 * Format an integer number of seconds using Temporal.Duration + Intl.DurationFormat.
 */
export function formatDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0 min'
  }

  if (totalSeconds < 60) {
    return `${Math.round(totalSeconds)} sec`
  }

  const T = getTemporal()
  const rounded = T.Duration.from({ seconds: Math.round(totalSeconds) }).round({
    largestUnit: 'hour',
    smallestUnit: 'minute',
  })

  if (typeof Intl !== 'undefined' && 'DurationFormat' in Intl) {
    const DurationFormatCtor = (Intl as unknown as {
      DurationFormat: new (
        locale: string | undefined,
        options: { style: 'short' | 'long' | 'narrow' | 'digital' },
      ) => { format: (d: unknown) => string }
    }).DurationFormat
    return new DurationFormatCtor(undefined, { style: 'short' }).format({
      hours: rounded.hours,
      minutes: rounded.minutes,
    })
  }

  const parts: string[] = []
  if (rounded.hours > 0) parts.push(`${rounded.hours} hr`)
  if (rounded.minutes > 0) parts.push(`${rounded.minutes} min`)
  return parts.join(' ') || '0 min'
}

export function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export interface PlainDateTimeParts {
  date: string // YYYY-MM-DD
  hour24: number // 0..23
  minute: number // 0..59
}

export function parsePlainDateTimeParts(value: string): PlainDateTimeParts {
  const T = getTemporal()
  try {
    if (value) {
      const pdt = T.PlainDateTime.from(value)
      return {
        date: pdt.toPlainDate().toString(),
        hour24: pdt.hour,
        minute: pdt.minute,
      }
    }
  } catch {
    // Fall back to current local date/time
  }
  const now = T.Now.plainDateTimeISO().round({ smallestUnit: 'minute' })
  return {
    date: now.toPlainDate().toString(),
    hour24: now.hour,
    minute: now.minute,
  }
}

export function buildPlainDateTimeString(parts: PlainDateTimeParts): string {
  const T = getTemporal()
  const pd = T.PlainDate.from(parts.date)
  const pt = T.PlainTime.from({ hour: parts.hour24, minute: parts.minute })
  const pdt = pd.toPlainDateTime(pt)
  return `${pdt.toPlainDate().toString()}T${pdt.toPlainTime().toString({ smallestUnit: 'minute' })}`
}

export function getNowWithOffsetLocal(offsetMinutes = 0): string {
  const T = getTemporal()
  const tz = getLocalTimeZone()
  const base = T.Now.zonedDateTimeISO(tz).round({ smallestUnit: 'minute' })
  const target = offsetMinutes >= 0
    ? base.add({ minutes: offsetMinutes })
    : base.subtract({ minutes: Math.abs(offsetMinutes) })
  return `${target.toPlainDate().toString()}T${target.toPlainTime().toString({ smallestUnit: 'minute' })}`
}

export interface CalendarCell {
  date: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
}

export function getTodayPlainDate(): string {
  return getTemporal().Now.plainDateISO().toString()
}

export function getCalendarMonthGrid(yearMonthIso: string): {
  yearMonth: string
  monthLabel: string
  cells: CalendarCell[]
} {
  const T = getTemporal()
  const ym = T.PlainYearMonth.from(yearMonthIso)
  const firstOfMonth = ym.toPlainDate({ day: 1 })
  // Temporal dayOfWeek: 1 (Mon) .. 7 (Sun). Shift so Sunday = 0 .. Saturday = 6.
  const leadingBlankDays = firstOfMonth.dayOfWeek % 7
  const gridStart = firstOfMonth.subtract({ days: leadingBlankDays })
  const today = T.Now.plainDateISO().toString()

  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i += 1) {
    const d = gridStart.add({ days: i })
    const iso = d.toString()
    cells.push({
      date: iso,
      day: d.day,
      inCurrentMonth: d.year === ym.year && d.month === ym.month,
      isToday: iso === today,
    })
  }

  return {
    yearMonth: ym.toString(),
    monthLabel: firstOfMonth.toLocaleString(undefined, { month: 'long', year: 'numeric' }),
    cells,
  }
}

export function shiftCalendarMonth(yearMonthIso: string, deltaMonths: number): string {
  const T = getTemporal()
  const ym = T.PlainYearMonth.from(yearMonthIso)
  return deltaMonths >= 0
    ? ym.add({ months: deltaMonths }).toString()
    : ym.subtract({ months: Math.abs(deltaMonths) }).toString()
}

export function formatPlainDateDisplay(dateIso: string): string {
  const T = getTemporal()
  try {
    const pd = T.PlainDate.from(dateIso)
    return pd.toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return dateIso
  }
}

export function formatPlainTimeDisplay(hour24: number, minute: number): string {
  const T = getTemporal()
  try {
    const pt = T.PlainTime.from({ hour: hour24, minute })
    return pt.toLocaleString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  }
}
