import type { MachineRecord } from './machine.types.js'

export interface IMachineRepository {
  findByType(type: string): Promise<MachineRecord[]>
  // Retorna la máquina del tipo requerido cuya última ScheduleEntry termine más pronto.
  findBestAvailable(type: string, after: Date): Promise<MachineRecord | null>
}
