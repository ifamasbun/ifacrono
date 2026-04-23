import type { PhysicalResourceRecord } from './physical-resource.types.js'

export interface IPhysicalResourceRepository {
  findById(id: string): Promise<PhysicalResourceRecord | null>
  findAll(): Promise<PhysicalResourceRecord[]>
}
