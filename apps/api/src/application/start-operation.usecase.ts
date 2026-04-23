import type { PrismaClient } from '@prisma/client'
import { ResourceLockAdapter } from '../infrastructure/cache/resource-lock.adapter.js'
import { NotFoundError, SchedulingError } from '../domain/errors.js'

/**
 * Se llama cuando un operario confirma el inicio físico de una operación.
 * Adquiere el lock de Redis para el recurso físico durante la ejecución real.
 */
export class StartOperationUseCase {
  constructor(
    private readonly db: PrismaClient,
    private readonly resourceLock: ResourceLockAdapter,
  ) {}

  async execute(scheduleEntryId: string): Promise<void> {
    const entry = await this.db.scheduleEntry.findUnique({
      where: { id: scheduleEntryId },
      include: { physicalResource: true },
    })

    if (!entry) throw new NotFoundError('ScheduleEntry', scheduleEntryId)

    if (entry.status !== 'PLANNED') {
      throw new SchedulingError(`La entrada ${scheduleEntryId} no está en estado PLANNED`)
    }

    if (entry.physicalResourceId) {
      const ttl = entry.durationMinutes * 60 + 3600  // duración + 1h de buffer
      await this.resourceLock.acquire(
        entry.physicalResourceId,
        entry.machineId,
        entry.workOrderId,
        ttl,
      )
    }

    await this.db.scheduleEntry.update({
      where: { id: scheduleEntryId },
      data: { status: 'IN_PROGRESS' },
    })
  }
}
