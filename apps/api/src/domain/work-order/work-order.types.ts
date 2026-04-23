import type { WorkOrderStatus } from '@ifacrono/shared-types'

export interface WorkOrderWithOperations {
  id: string
  code: string
  articleCode: string | null
  quantity: number
  priority: number
  status: WorkOrderStatus
  dueDate: Date | null
  operations: OperationRecord[]
}

export interface OperationRecord {
  id: string
  sequence: number
  name: string
  operationType: string
  machineType: string
  stdTimePerUnit: number
  productionUnitCode: string | null
  dependencyType: string
  requiresResourceId: string | null
  attributes: Record<string, string>  // mapa genérico de atributos de operación
  workOrderId: string
}
