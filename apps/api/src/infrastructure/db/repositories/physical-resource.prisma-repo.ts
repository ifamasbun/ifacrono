import type { PrismaClient } from '@prisma/client'
import type { IPhysicalResourceRepository } from '../../../domain/physical-resource/physical-resource.repository.js'
import type { PhysicalResourceRecord } from '../../../domain/physical-resource/physical-resource.types.js'

export class PhysicalResourcePrismaRepo implements IPhysicalResourceRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: string): Promise<PhysicalResourceRecord | null> {
    return this.db.physicalResource.findUnique({ where: { id } })
  }

  async findAll(): Promise<PhysicalResourceRecord[]> {
    return this.db.physicalResource.findMany({ orderBy: { code: 'asc' } })
  }
}
