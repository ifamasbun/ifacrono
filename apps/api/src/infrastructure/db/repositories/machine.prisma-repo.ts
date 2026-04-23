import type { PrismaClient } from '@prisma/client'
import type { IMachineRepository } from '../../../domain/machine/machine.repository.js'
import type { MachineRecord } from '../../../domain/machine/machine.types.js'

export class MachinePrismaRepo implements IMachineRepository {
  constructor(private readonly db: PrismaClient) {}

  async findByType(type: string): Promise<MachineRecord[]> {
    return this.db.machine.findMany({ where: { type, isActive: true } })
  }

  async findBestAvailable(type: string, after: Date): Promise<MachineRecord | null> {
    const machines = await this.db.machine.findMany({
      where: { type, isActive: true },
      include: {
        entries: {
          where: { status: { notIn: ['COMPLETED', 'CANCELLED'] } },
          orderBy: { endAt: 'desc' },
          take: 1,
        },
      },
    })

    if (machines.length === 0) return null

    // Máquina cuya última entrada termine más pronto (o que esté libre ahora)
    const ranked = machines
      .map(m => ({
        machine: m,
        freeAt: m.entries[0] ? m.entries[0].endAt : after,
      }))
      .sort((a, b) => a.freeAt.getTime() - b.freeAt.getTime())

    return ranked[0]!.machine
  }
}
