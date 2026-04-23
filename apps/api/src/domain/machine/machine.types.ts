export interface MachineRecord {
  id: string
  code: string
  name: string
  type: string
  speedFactor: number
  isActive: boolean
  shiftId: string | null
}
