import type { PrismaClient } from '@prisma/client'
import type { WorkOrderStatus } from '@ifacrono/shared-types'
import type { IWorkOrderRepository } from '../../../domain/work-order/work-order.repository.js'
import type { WorkOrderWithOperations } from '../../../domain/work-order/work-order.types.js'

export class WorkOrderPrismaRepo implements IWorkOrderRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: string): Promise<WorkOrderWithOperations | null> {
    return this.fetchAndMap(id)
  }

  async findWithOperations(id: string): Promise<WorkOrderWithOperations | null> {
    return this.fetchAndMap(id)
  }

  async updateStatus(id: string, status: WorkOrderStatus): Promise<void> {
    await this.db.workOrder.update({ where: { id }, data: { status } })
  }

  private async fetchAndMap(id: string): Promise<WorkOrderWithOperations | null> {
    const row = await this.db.workOrder.findUnique({
      where: { id },
      include: {
        article: { select: { code: true } },
        operations: {
          orderBy: { sequence: 'asc' },
          include: {
            productionUnit: { select: { code: true } },
            attributes: { select: { key: true, value: true } },
          },
        },
      },
    })

    if (!row) return null

    return {
      id: row.id,
      code: row.code,
      articleCode: row.article?.code ?? null,
      quantity: row.quantity,
      priority: row.priority,
      status: row.status,
      dueDate: row.dueDate,
      operations: row.operations.map(op => ({
        id: op.id,
        sequence: op.sequence,
        name: op.name,
        operationType: op.operationType,
        machineType: op.machineType,
        stdTimePerUnit: op.stdTimePerUnit,
        productionUnitCode: op.productionUnit?.code ?? null,
        dependencyType: op.dependencyType,
        requiresResourceId: op.requiresResourceId,
        attributes: Object.fromEntries(op.attributes.map(a => [a.key, a.value])),
        workOrderId: op.workOrderId,
      })),
    }
  }
}
