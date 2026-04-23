import type { MachineSetupProfileRecord, OperationContext } from './machine-setup.types.js'

export interface IMachineSetupRepository {
  /** Devuelve los perfiles de setup para un tipo de máquina, ordenados por priority DESC. */
  findProfiles(machineType: string): Promise<MachineSetupProfileRecord[]>

  /**
   * Retorna el contexto de la operación que terminó más recientemente en
   * la máquina dada, antes de `before`. Null si la máquina no tiene historial.
   */
  findPreviousOperationContext(machineId: string, before: Date): Promise<OperationContext | null>
}
