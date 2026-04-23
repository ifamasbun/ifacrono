import type { PrismaClient } from '@prisma/client'
import type { GanttDataDTO, GanttTaskDTO, ScheduleEntryStatus } from '@ifacrono/shared-types'
import { addDays } from 'date-fns'

const STATUS_COLOR: Record<ScheduleEntryStatus, string> = {
  PLANNED:     '#3B82F6',
  IN_PROGRESS: '#F59E0B',
  COMPLETED:   '#10B981',
  BLOCKED:     '#EF4444',
  CANCELLED:   '#9CA3AF',
}

const SETUP_COLOR = '#D1D5DB'  // gris claro para la fase de preparación

interface GanttFilters {
  from?: Date
  to?: Date
  machineId?: string
}

export class GenerateGanttUseCase {
  constructor(private readonly db: PrismaClient) {}

  async execute(filters: GanttFilters = {}): Promise<GanttDataDTO> {
    const from = filters.from ?? new Date()
    const to   = filters.to   ?? addDays(from, 30)

    const entries = await this.db.scheduleEntry.findMany({
      where: {
        status: { notIn: ['CANCELLED'] },
        endAt:   { gte: from },
        startAt: { lte: to },
        ...(filters.machineId && { machineId: filters.machineId }),
      },
      include: {
        workOrder:       { select: { code: true } },
        machine:         { select: { name: true } },
        operation:       { select: { name: true, sequence: true, operationType: true } },
        physicalResource: { select: { code: true } },
      },
      orderBy: { startAt: 'asc' },
    })

    // Agrupar por OT para calcular dependencias entre operaciones
    const byWorkOrder = new Map<string, typeof entries>()
    for (const e of entries) {
      const list = byWorkOrder.get(e.workOrderId) ?? []
      list.push(e)
      byWorkOrder.set(e.workOrderId, list)
    }

    const tasks: GanttTaskDTO[] = []

    for (const e of entries) {
      const siblings = byWorkOrder.get(e.workOrderId)!
        .sort((a, b) => a.operation.sequence - b.operation.sequence)
      const idx  = siblings.findIndex(s => s.id === e.id)
      const prev = idx > 0 ? siblings[idx - 1] : null

      const progress =
        e.status === 'COMPLETED'   ? 100 :
        e.status === 'IN_PROGRESS' ? 50  : 0

      const hasSetup    = e.setupMinutes > 0 && e.setupEndAt !== null
      const setupTaskId = `${e.id}-setup`
      const prodTaskId  = `${e.id}-prod`

      // ID del task de producción del anterior (para encadenar dependencias)
      const prevProdId = prev
        ? (prev.setupMinutes > 0 ? `${prev.id}-prod` : prev.id)
        : null

      if (hasSetup) {
        // Tarea de setup (gris)
        tasks.push({
          id:           setupTaskId,
          name:         `[PREP] ${e.operation.name} · ${e.machine.name}`,
          start:        e.startAt.toISOString(),
          end:          e.setupEndAt!.toISOString(),
          type:         'task',
          progress:     progress > 0 ? 100 : 0,
          dependencies: prevProdId ? [prevProdId] : [],
          styles: {
            backgroundColor: SETUP_COLOR,
            progressColor:   '#9CA3AF',
          },
          meta: {
            workOrderId:          e.workOrderId,
            machineId:            e.machineId,
            machineName:          e.machine.name,
            physicalResourceCode: e.physicalResource?.code ?? null,
            setupMinutes:         e.setupMinutes,
            isSetupPhase:         true,
          },
        })

        // Tarea de producción (color de estado)
        tasks.push({
          id:           prodTaskId,
          name:         `${e.workOrder.code} · ${e.operation.name} · ${e.machine.name}`,
          start:        e.setupEndAt!.toISOString(),
          end:          e.endAt.toISOString(),
          type:         'task',
          progress,
          dependencies: [setupTaskId],
          styles: {
            backgroundColor: STATUS_COLOR[e.status as ScheduleEntryStatus],
            progressColor:   '#ffffff88',
          },
          meta: {
            workOrderId:          e.workOrderId,
            machineId:            e.machineId,
            machineName:          e.machine.name,
            physicalResourceCode: e.physicalResource?.code ?? null,
            setupMinutes:         e.setupMinutes,
            isSetupPhase:         false,
          },
        })
      } else {
        // Sin setup: una sola tarea con el ID original
        tasks.push({
          id:           e.id,
          name:         `${e.workOrder.code} · ${e.operation.name} · ${e.machine.name}`,
          start:        e.startAt.toISOString(),
          end:          e.endAt.toISOString(),
          type:         'task',
          progress,
          dependencies: prevProdId ? [prevProdId] : [],
          styles: {
            backgroundColor: STATUS_COLOR[e.status as ScheduleEntryStatus],
            progressColor:   '#ffffff88',
          },
          meta: {
            workOrderId:          e.workOrderId,
            machineId:            e.machineId,
            machineName:          e.machine.name,
            physicalResourceCode: e.physicalResource?.code ?? null,
            setupMinutes:         0,
            isSetupPhase:         false,
          },
        })
      }
    }

    return {
      tasks,
      range: { from: from.toISOString(), to: to.toISOString() },
    }
  }
}
