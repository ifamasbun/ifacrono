// Tipos compartidos entre API y Web — no importar desde el servidor ni el cliente directamente,
// sino desde este paquete para mantener sincronía de contratos.

export type WorkOrderStatus = 'PENDING' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type ScheduleEntryStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED' | 'CANCELLED'

export interface WorkOrderDTO {
  id: string
  code: string
  product: string
  quantity: number
  priority: number
  status: WorkOrderStatus
  dueDate: string | null
  notes: string | null
  createdAt: string
  operations: OperationDTO[]
}

export interface OperationDTO {
  id: string
  sequence: number
  name: string
  machineType: string
  stdTimePerUnit: number
  requiresResourceId: string | null
}

export interface MachineDTO {
  id: string
  code: string
  name: string
  type: string
  speedFactor: number
  isActive: boolean
  shiftId: string | null
}

export interface PhysicalResourceDTO {
  id: string
  code: string
  name: string
  type: string
  description: string | null
  isAvailable: boolean
}

export interface ScheduleEntryDTO {
  id: string
  workOrderId: string
  operationId: string
  machineId: string
  physicalResourceId: string | null
  startAt: string
  endAt: string
  durationMinutes: number
  status: ScheduleEntryStatus
  workOrderCode: string
  machineName: string
  operationName: string
  physicalResourceCode: string | null
}

// Formato compatible con gantt-task-react
export interface GanttTaskDTO {
  id: string
  name: string
  start: string   // ISO string
  end: string     // ISO string
  type: 'task' | 'project' | 'milestone'
  progress: number
  dependencies: string[]
  styles: {
    backgroundColor: string
    progressColor: string
  }
  meta: {
    workOrderId: string
    machineId: string
    machineName: string
    physicalResourceCode: string | null
    setupMinutes: number
    isSetupPhase: boolean
  }
}

export interface GanttDataDTO {
  tasks: GanttTaskDTO[]
  range: { from: string; to: string }
}

export interface ScheduleResultDTO {
  workOrderId: string
  estimatedCompletion: string
  entriesCreated: number
}
