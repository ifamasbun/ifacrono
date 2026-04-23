import type { PrismaClient } from '@prisma/client'
import type { IMachineSetupRepository } from '../../../domain/machine-setup/machine-setup.repository.js'
import type {
  MachineSetupProfileRecord,
  OperationContext,
} from '../../../domain/machine-setup/machine-setup.types.js'

export class MachineSetupPrismaRepo implements IMachineSetupRepository {
  constructor(private readonly db: PrismaClient) {}

  async findProfiles(machineType: string): Promise<MachineSetupProfileRecord[]> {
    const rows = await this.db.machineSetupProfile.findMany({
      where: { machineType },
      orderBy: { priority: 'desc' },
    })

    return rows.map(r => ({
      id: r.id,
      machineType: r.machineType,
      name: r.name,
      conditionAttribute: r.conditionAttribute,
      conditionOperator: r.conditionOperator,
      setupMinutes: r.setupMinutes,
      priority: r.priority,
      isDefault: r.isDefault,
    }))
  }

  async findPreviousOperationContext(
    machineId: string,
    before: Date,
  ): Promise<OperationContext | null> {
    const entry = await this.db.scheduleEntry.findFirst({
      where: {
        machineId,
        endAt: { lte: before },
        status: { not: 'CANCELLED' },
      },
      orderBy: { endAt: 'desc' },
      include: {
        operation: {
          select: {
            requiresResourceId: true,
            attributes: { select: { key: true, value: true } },
          },
        },
      },
    })

    if (!entry) return null

    return {
      requiresResourceId: entry.operation.requiresResourceId,
      attributes: Object.fromEntries(entry.operation.attributes.map(a => [a.key, a.value])),
    }
  }
}
