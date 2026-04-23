export class NotFoundError extends Error {
  readonly code = 'NOT_FOUND'
  constructor(entity: string, id: string) {
    super(`${entity} with id "${id}" not found`)
    this.name = 'NotFoundError'
  }
}

export class ResourceConflictError extends Error {
  readonly code = 'RESOURCE_CONFLICT'
  constructor(
    public readonly resourceId: string,
    public readonly heldByMachineId: string,
    public readonly heldByWorkOrderId: string,
  ) {
    super(`Resource "${resourceId}" is locked by machine "${heldByMachineId}" (WO: ${heldByWorkOrderId})`)
    this.name = 'ResourceConflictError'
  }
}

export class NoMachineAvailableError extends Error {
  readonly code = 'NO_MACHINE_AVAILABLE'
  constructor(machineType: string) {
    super(`No active machine of type "${machineType}" found`)
    this.name = 'NoMachineAvailableError'
  }
}

export class SchedulingError extends Error {
  readonly code = 'SCHEDULING_ERROR'
  constructor(message: string) {
    super(message)
    this.name = 'SchedulingError'
  }
}
