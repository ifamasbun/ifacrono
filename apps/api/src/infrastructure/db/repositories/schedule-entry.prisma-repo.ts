import type { PrismaClient } from '@prisma/client'
import type { IScheduleEntryRepository } from '../../../domain/schedule/schedule-entry.repository.js'
import type {
  CreateScheduleEntryInput,
  ScheduleEntryRecord,
} from '../../../domain/schedule/schedule-entry.types.js'

export class ScheduleEntryPrismaRepo implements IScheduleEntryRepository {
  constructor(private readonly db: PrismaClient) {}

  async create(input: CreateScheduleEntryInput): Promise<ScheduleEntryRecord> {
    const row = await this.db.scheduleEntry.create({ data: input })
    return this.mapRow(row)
  }

  async findFirstMachineConflict(
    machineId: string,
    from: Date,
    to: Date,
  ): Promise<ScheduleEntryRecord | null> {
    const row = await this.db.scheduleEntry.findFirst({
      where: {
        machineId,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        startAt: { lt: to },
        endAt: { gt: from },
      },
      orderBy: { startAt: 'asc' },
    })
    return row ? this.mapRow(row) : null
  }

  async findFirstResourceConflict(
    resourceId: string,
    from: Date,
    to: Date,
  ): Promise<ScheduleEntryRecord | null> {
    const row = await this.db.scheduleEntry.findFirst({
      where: {
        physicalResourceId: resourceId,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        startAt: { lt: to },
        endAt: { gt: from },
      },
      orderBy: { startAt: 'asc' },
    })
    return row ? this.mapRow(row) : null
  }

  async findByWorkOrder(workOrderId: string): Promise<ScheduleEntryRecord[]> {
    const rows = await this.db.scheduleEntry.findMany({
      where: { workOrderId },
      orderBy: { startAt: 'asc' },
    })
    return rows.map(r => this.mapRow(r))
  }

  async findAll(filters: {
    from?: Date
    to?: Date
    machineId?: string
  }): Promise<ScheduleEntryRecord[]> {
    const rows = await this.db.scheduleEntry.findMany({
      where: {
        ...(filters.machineId && { machineId: filters.machineId }),
        ...(filters.from && { endAt: { gte: filters.from } }),
        ...(filters.to && { startAt: { lte: filters.to } }),
        status: { notIn: ['CANCELLED'] },
      },
      orderBy: { startAt: 'asc' },
    })
    return rows.map(r => this.mapRow(r))
  }

  private mapRow(row: any): ScheduleEntryRecord {
    return {
      id: row.id,
      workOrderId: row.workOrderId,
      operationId: row.operationId,
      machineId: row.machineId,
      physicalResourceId: row.physicalResourceId,
      startAt: row.startAt,
      endAt: row.endAt,
      setupEndAt: row.setupEndAt,
      durationMinutes: row.durationMinutes,
      setupMinutes: row.setupMinutes,
      status: row.status,
    }
  }
}
