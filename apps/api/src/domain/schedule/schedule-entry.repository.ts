import type { ScheduleEntryRecord, CreateScheduleEntryInput } from './schedule-entry.types.js'

export interface IScheduleEntryRepository {
  create(input: CreateScheduleEntryInput): Promise<ScheduleEntryRecord>

  // Primer conflicto en la máquina en el rango [from, to)
  findFirstMachineConflict(
    machineId: string,
    from: Date,
    to: Date,
  ): Promise<ScheduleEntryRecord | null>

  // Primer conflicto del recurso físico en el rango [from, to)
  findFirstResourceConflict(
    resourceId: string,
    from: Date,
    to: Date,
  ): Promise<ScheduleEntryRecord | null>

  findByWorkOrder(workOrderId: string): Promise<ScheduleEntryRecord[]>
  findAll(filters: { from?: Date; to?: Date; machineId?: string }): Promise<ScheduleEntryRecord[]>
}
