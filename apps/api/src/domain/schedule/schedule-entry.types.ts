import type { ScheduleEntryStatus } from '@ifacrono/shared-types'

export interface ScheduleEntryRecord {
  id: string
  workOrderId: string
  operationId: string
  machineId: string
  physicalResourceId: string | null
  startAt: Date
  endAt: Date
  setupEndAt: Date | null
  durationMinutes: number
  setupMinutes: number
  status: ScheduleEntryStatus
}

export interface CreateScheduleEntryInput {
  workOrderId: string
  operationId: string
  machineId: string
  physicalResourceId: string | null
  startAt: Date
  endAt: Date
  setupEndAt: Date | null
  durationMinutes: number
  setupMinutes: number
}

export interface TimeSlot {
  startAt: Date
  endAt: Date
  setupEndAt: Date    // momento en que termina setup y arranca producción real
  setupMinutes: number
}
