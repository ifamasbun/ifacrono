import { z } from 'zod'
import { router, publicProcedure } from '../trpc.js'
import { prisma } from '../../infrastructure/db/prisma.client.js'
import { redis } from '../../infrastructure/cache/redis.client.js'
import { ResourceLockAdapter } from '../../infrastructure/cache/resource-lock.adapter.js'
import { StartOperationUseCase } from '../../application/start-operation.usecase.js'

export const resourcesRouter = router({
  listPhysical: publicProcedure.query(() =>
    prisma.physicalResource.findMany({ orderBy: { code: 'asc' } }),
  ),

  listMachines: publicProcedure.query(() =>
    prisma.machine.findMany({
      where: { isActive: true },
      include: { shift: true },
      orderBy: { code: 'asc' },
    }),
  ),

  listArticles: publicProcedure.query(() =>
    prisma.article.findMany({ orderBy: { code: 'asc' } }),
  ),

  listUnits: publicProcedure.query(() =>
    prisma.unit.findMany({ orderBy: { code: 'asc' } }),
  ),

  listAttributeDefs: publicProcedure.query(() =>
    prisma.operationAttributeDef.findMany({ orderBy: { key: 'asc' } }),
  ),

  getLockStatus: publicProcedure
    .input(z.object({ resourceId: z.string() }))
    .query(async ({ input }) => {
      const lock = new ResourceLockAdapter(redis)
      const holder = await lock.getHolder(input.resourceId)
      return { locked: holder !== null, holder }
    }),

  startOperation: publicProcedure
    .input(z.object({ scheduleEntryId: z.string() }))
    .mutation(async ({ input }) => {
      const useCase = new StartOperationUseCase(prisma, new ResourceLockAdapter(redis))
      await useCase.execute(input.scheduleEntryId)
      return { ok: true }
    }),

  completeOperation: publicProcedure
    .input(z.object({ scheduleEntryId: z.string() }))
    .mutation(async ({ input }) => {
      const entry = await prisma.scheduleEntry.findUniqueOrThrow({
        where: { id: input.scheduleEntryId },
      })
      if (entry.physicalResourceId) {
        const lock = new ResourceLockAdapter(redis)
        await lock.release(entry.physicalResourceId, entry.machineId, entry.workOrderId)
      }
      await prisma.scheduleEntry.update({
        where: { id: input.scheduleEntryId },
        data: { status: 'COMPLETED' },
      })
      return { ok: true }
    }),
})
