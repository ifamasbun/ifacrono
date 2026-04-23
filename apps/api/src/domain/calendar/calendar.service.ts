import {
  addDays,
  addMinutes,
  differenceInMinutes,
  isAfter,
  isBefore,
  setHours,
  setMinutes,
  startOfDay,
} from 'date-fns'
import type { ShiftConfig, WorkCalendar } from './calendar.types.js'

// ─── Helpers internos ─────────────────────────────────────────────────────────

function parseTime(base: Date, timeStr: string): Date {
  const [h, m] = timeStr.split(':').map(Number) as [number, number]
  return setMinutes(setHours(startOfDay(base), h), m)
}

function isOvernightShift(shift: ShiftConfig): boolean {
  const [sh, sm] = shift.startTime.split(':').map(Number) as [number, number]
  const [eh, em] = shift.endTime.split(':').map(Number) as [number, number]
  return eh * 60 + em <= sh * 60 + sm
}

// Retorna los períodos trabajados [inicio, fin) para un día dado y un turno.
// Para turnos nocturnos que inician ese día, el fin cae en el día siguiente.
function getWorkingPeriods(date: Date, shift: ShiftConfig): [Date, Date][] {
  const base = startOfDay(date)
  const shiftStart = parseTime(base, shift.startTime)
  const shiftEnd = isOvernightShift(shift)
    ? parseTime(addDays(base, 1), shift.endTime)
    : parseTime(base, shift.endTime)

  if (!shift.lunchStart || !shift.lunchEnd) {
    return [[shiftStart, shiftEnd]]
  }

  const lunchStart = parseTime(base, shift.lunchStart)
  const lunchEnd = parseTime(base, shift.lunchEnd)

  return [
    [shiftStart, lunchStart],
    [lunchEnd, shiftEnd],
  ]
}

function getShiftForDay(dayOfWeek: number, shifts: ShiftConfig[]): ShiftConfig | null {
  return shifts.find(s => s.days.includes(dayOfWeek)) ?? null
}

function isHoliday(date: Date, holidays: Date[]): boolean {
  return holidays.some(
    h =>
      h.getFullYear() === date.getFullYear() &&
      h.getMonth() === date.getMonth() &&
      h.getDate() === date.getDate(),
  )
}

// ─── API pública ──────────────────────────────────────────────────────────────

/**
 * Verifica si un instante dado está dentro de un período trabajado.
 * Considera turnos nocturnos que hayan empezado el día anterior.
 */
export function isWorkingTime(dt: Date, calendar: WorkCalendar): boolean {
  // Chequear turno que inicia HOY
  if (!isHoliday(dt, calendar.holidays)) {
    const shift = getShiftForDay(dt.getDay(), calendar.shifts)
    if (shift) {
      const periods = getWorkingPeriods(dt, shift)
      if (periods.some(([s, e]) => dt >= s && dt < e)) return true
    }
  }

  // Chequear turno nocturno que inició AYER y todavía no terminó
  const yesterday = addDays(dt, -1)
  if (!isHoliday(yesterday, calendar.holidays)) {
    const nightShift = getShiftForDay(yesterday.getDay(), calendar.shifts)
    if (nightShift && isOvernightShift(nightShift)) {
      const periods = getWorkingPeriods(yesterday, nightShift)
      if (periods.some(([s, e]) => dt >= s && dt < e)) return true
    }
  }

  return false
}

/**
 * Avanza `from` hasta el próximo instante que esté dentro de tiempo trabajado.
 * Si ya está en tiempo trabajado, retorna `from` sin cambios.
 */
export function advanceToWorkingTime(from: Date, calendar: WorkCalendar): Date {
  let current = new Date(from)

  for (let i = 0; i < 10_000; i++) {
    if (isWorkingTime(current, calendar)) return current

    const dayBase = startOfDay(current)
    const shift = getShiftForDay(current.getDay(), calendar.shifts)

    if (!shift || isHoliday(current, calendar.holidays)) {
      // Sin turno hoy → saltar al inicio del siguiente día y revisar de nuevo
      current = startOfDay(addDays(dayBase, 1))
      continue
    }

    const periods = getWorkingPeriods(current, shift)
    const shiftEnd = periods.at(-1)![1]

    if (!isBefore(current, shiftEnd)) {
      // Pasamos el fin del turno → siguiente día
      current = startOfDay(addDays(dayBase, 1))
      continue
    }

    // Encontrar el próximo período que inicia después de `current`
    const upcoming = periods.find(([s]) => isAfter(s, current) || s.getTime() === current.getTime())
    if (upcoming) {
      current = upcoming[0]
    } else {
      // Estamos entre períodos (almuerzo) → buscar el próximo inicio
      const next = periods.find(([s]) => isAfter(s, current))
      current = next ? next[0] : startOfDay(addDays(dayBase, 1))
    }
  }

  throw new Error('advanceToWorkingTime: no se encontró tiempo trabajado en 10.000 iteraciones')
}

/**
 * Suma `minutes` minutos de tiempo TRABAJADO a partir de `from`.
 * Respeta turnos, almuerzo, feriados y turnos nocturnos.
 */
export function addWorkMinutes(from: Date, minutes: number, calendar: WorkCalendar): Date {
  let current = advanceToWorkingTime(new Date(from), calendar)
  let remaining = minutes

  while (remaining > 0) {
    const dayBase = startOfDay(current)
    const shift = getShiftForDay(current.getDay(), calendar.shifts)

    // Si un turno nocturno arrancó ayer, usamos la fecha de ayer para obtener los períodos correctos
    const yesterday = addDays(current, -1)
    const nightShift = getShiftForDay(yesterday.getDay(), calendar.shifts)
    const activeShift =
      shift && getWorkingPeriods(dayBase, shift).some(([s, e]) => current >= s && current < e)
        ? { shift, base: dayBase }
        : nightShift && isOvernightShift(nightShift)
          ? { shift: nightShift, base: startOfDay(yesterday) }
          : null

    if (!activeShift) {
      current = advanceToWorkingTime(addMinutes(current, 1), calendar)
      continue
    }

    const periods = getWorkingPeriods(activeShift.base, activeShift.shift)
    const activePeriod = periods.find(([s, e]) => current >= s && current < e)

    if (!activePeriod) {
      current = advanceToWorkingTime(addMinutes(current, 1), calendar)
      continue
    }

    const [, periodEnd] = activePeriod
    const available = differenceInMinutes(periodEnd, current)

    if (available >= remaining) {
      return addMinutes(current, remaining)
    }

    remaining -= available
    current = advanceToWorkingTime(periodEnd, calendar)
  }

  return current
}

/**
 * Calcula cuántos minutos trabajados hay entre `from` y `to`.
 */
export function calcWorkMinutesBetween(from: Date, to: Date, calendar: WorkCalendar): number {
  if (!isBefore(from, to)) return 0

  let current = advanceToWorkingTime(new Date(from), calendar)
  let total = 0

  while (isBefore(current, to)) {
    if (!isWorkingTime(current, calendar)) {
      current = advanceToWorkingTime(addMinutes(current, 1), calendar)
      continue
    }

    const dayBase = startOfDay(current)
    const yesterday = addDays(current, -1)
    const shift = getShiftForDay(current.getDay(), calendar.shifts)
    const nightShift = getShiftForDay(yesterday.getDay(), calendar.shifts)

    const activeShift =
      shift && getWorkingPeriods(dayBase, shift).some(([s, e]) => current >= s && current < e)
        ? { shift, base: dayBase }
        : nightShift && isOvernightShift(nightShift)
          ? { shift: nightShift, base: startOfDay(yesterday) }
          : null

    if (!activeShift) {
      current = advanceToWorkingTime(addMinutes(current, 1), calendar)
      continue
    }

    const periods = getWorkingPeriods(activeShift.base, activeShift.shift)
    const activePeriod = periods.find(([s, e]) => current >= s && current < e)

    if (!activePeriod) {
      current = advanceToWorkingTime(addMinutes(current, 1), calendar)
      continue
    }

    const [, periodEnd] = activePeriod
    const end = isBefore(to, periodEnd) ? to : periodEnd
    total += differenceInMinutes(end, current)

    if (isBefore(to, periodEnd)) break
    current = advanceToWorkingTime(periodEnd, calendar)
  }

  return total
}
