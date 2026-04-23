import type { WorkOrderStatus } from '@ifacrono/shared-types'
import type { WorkOrderWithOperations } from './work-order.types.js'

export interface IWorkOrderRepository {
  findById(id: string): Promise<WorkOrderWithOperations | null>
  findWithOperations(id: string): Promise<WorkOrderWithOperations | null>
  updateStatus(id: string, status: WorkOrderStatus): Promise<void>
}
