import { z } from 'zod'
import { router, publicProcedure } from '../trpc.js'
import { prisma } from '../../infrastructure/db/prisma.client.js'
import { GenerateGanttUseCase } from '../../application/generate-gantt.usecase.js'

export const ganttRouter = router({
  getData: publicProcedure
    .input(
      z.object({
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
        machineId: z.string().optional(),
      }).optional(),
    )
    .query(async ({ input }) => {
      const useCase = new GenerateGanttUseCase(prisma)
      return useCase.execute({
        ...(input?.from !== undefined && { from: new Date(input.from) }),
        ...(input?.to !== undefined && { to: new Date(input.to) }),
        ...(input?.machineId !== undefined && { machineId: input.machineId }),
      })
    }),
})
