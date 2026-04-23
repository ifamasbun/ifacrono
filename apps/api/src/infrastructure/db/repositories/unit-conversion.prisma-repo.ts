import type { PrismaClient } from '@prisma/client'
import type { IUnitConversionRepository } from '../../../domain/unit-conversion/unit-conversion.repository.js'
import type { UnitConversionRecord } from '../../../domain/unit-conversion/unit-conversion.types.js'

export class UnitConversionPrismaRepo implements IUnitConversionRepository {
  constructor(private readonly db: PrismaClient) {}

  async findConversions(fromUnitCode: string, toUnitCode: string): Promise<UnitConversionRecord[]> {
    const rows = await this.db.unitConversion.findMany({
      where: {
        fromUnit: { code: fromUnitCode },
        toUnit: { code: toUnitCode },
      },
      include: {
        fromUnit: { select: { code: true } },
        toUnit: { select: { code: true } },
      },
      orderBy: [
        // BY_CODE primero (mayor prioridad que GLOBAL)
        { scope: 'asc' },
      ],
    })

    // Reordenar: BY_CODE antes que GLOBAL (asc pone GLOBAL primero porque B < G)
    const sorted = [...rows].sort((a, b) => {
      if (a.scope === 'BY_CODE' && b.scope !== 'BY_CODE') return -1
      if (a.scope !== 'BY_CODE' && b.scope === 'BY_CODE') return 1
      return 0
    })

    return sorted.map(r => ({
      id: r.id,
      fromUnitCode: r.fromUnit.code,
      toUnitCode: r.toUnit.code,
      operation: r.operation,
      scope: r.scope,
      referenceCode: r.referenceCode,
      factor: r.factor,
    }))
  }
}
