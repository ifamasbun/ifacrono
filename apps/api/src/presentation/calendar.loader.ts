import { prisma } from '../infrastructure/db/prisma.client.js'
import type { WorkCalendar } from '../domain/calendar/calendar.types.js'

// Cache en memoria del calendario — se recarga solo al reiniciar el proceso.
// Si los turnos cambian frecuentemente, agregar un endpoint de invalidación.
let cached: WorkCalendar | null = null

export async function getWorkCalendar(): Promise<WorkCalendar> {
  if (cached) return cached

  const [shifts, holidays] = await Promise.all([
    prisma.shift.findMany(),
    prisma.holiday.findMany(),
  ])

  cached = {
    shifts: shifts.map(s => ({
      id: s.id,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      days: s.days,
      lunchStart: s.lunchStart,
      lunchEnd: s.lunchEnd,
    })),
    holidays: holidays.map(h => h.date),
  }

  return cached
}

export function invalidateCalendarCache(): void {
  cached = null
}
