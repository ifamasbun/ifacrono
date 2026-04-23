import { z } from 'zod'
import { router, publicProcedure } from '../trpc.js'
import { prisma } from '../../infrastructure/db/prisma.client.js'
import { WorkOrderPrismaRepo } from '../../infrastructure/db/repositories/work-order.prisma-repo.js'
import { MachinePrismaRepo } from '../../infrastructure/db/repositories/machine.prisma-repo.js'
import { ScheduleEntryPrismaRepo } from '../../infrastructure/db/repositories/schedule-entry.prisma-repo.js'
import { MachineSetupPrismaRepo } from '../../infrastructure/db/repositories/machine-setup.prisma-repo.js'
import { UnitConversionPrismaRepo } from '../../infrastructure/db/repositories/unit-conversion.prisma-repo.js'
import { ScheduleWorkOrderUseCase } from '../../application/schedule-work-order.usecase.js'
import { getWorkCalendar } from '../calendar.loader.js'

const OperationInputSchema = z.object({
  sequence: z.number().int().positive(),
  name: z.string().min(1),
  operationType: z.string().default('GENERIC'),
  machineType: z.string().min(1),
  stdTimePerUnit: z.number().positive(),
  productionUnitId: z.string().optional(),
  dependencyType: z.enum(['FULL', 'CONTINUOUS_FLOW']).default('FULL'),
  requiresResourceId: z.string().optional(),
  // mapa genérico de atributos: { colorGroup: "CMYK-A", substrate: "cartulina-300g", ... }
  attributes: z.record(z.string(), z.string()).optional(),
})

const CreateWorkOrderSchema = z.object({
  code: z.string().min(1),
  articleId: z.string().optional(),
  quantity: z.number().int().positive(),
  priority: z.number().int().min(0).max(10).default(0),
  dueDate: z.string().datetime().optional(),
  notes: z.string().optional(),
  operations: z.array(OperationInputSchema).min(1),
})

export const workOrdersRouter = router({
  list: publicProcedure
    .input(z.object({ status: z.string().optional() }).optional())
    .query(async ({ input }) => {
      return prisma.workOrder.findMany({
        ...(input?.status !== undefined && { where: { status: input.status as never } }),
        include: {
          article: { select: { code: true, name: true } },
          operations: { orderBy: { sequence: 'asc' } },
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      })
    }),

  create: publicProcedure.input(CreateWorkOrderSchema).mutation(async ({ input }) => {
    const { operations, ...woData } = input
    return prisma.workOrder.create({
      data: {
        code: woData.code,
        articleId: woData.articleId ?? null,
        quantity: woData.quantity,
        priority: woData.priority,
        dueDate: woData.dueDate !== undefined ? new Date(woData.dueDate) : null,
        notes: woData.notes ?? null,
        operations: {
          create: operations.map(op => ({
            sequence: op.sequence,
            name: op.name,
            operationType: op.operationType,
            machineType: op.machineType,
            stdTimePerUnit: op.stdTimePerUnit,
            productionUnitId: op.productionUnitId ?? null,
            dependencyType: op.dependencyType,
            requiresResourceId: op.requiresResourceId ?? null,
            ...(op.attributes && Object.keys(op.attributes).length > 0
              ? {
                  attributes: {
                    create: Object.entries(op.attributes).map(([key, value]) => ({ key, value })),
                  },
                }
              : {}),
          })),
        },
      },
      include: { operations: true },
    })
  }),

  schedule: publicProcedure
    .input(z.object({ workOrderId: z.string() }))
    .mutation(async ({ input }) => {
      const useCase = new ScheduleWorkOrderUseCase(
        new WorkOrderPrismaRepo(prisma),
        new MachinePrismaRepo(prisma),
        new ScheduleEntryPrismaRepo(prisma),
        await getWorkCalendar(),
        new MachineSetupPrismaRepo(prisma),
        new UnitConversionPrismaRepo(prisma),
      )
      return useCase.execute(input.workOrderId)
    }),

  getById: publicProcedure.input(z.object({ id: z.string() })).query(async ({ input }) => {
    return prisma.workOrder.findUnique({
      where: { id: input.id },
      include: {
        article: { select: { code: true, name: true } },
        operations: { orderBy: { sequence: 'asc' } },
        entries: {
          include: { machine: true, physicalResource: true, operation: true },
          orderBy: { startAt: 'asc' },
        },
      },
    })
  }),
})
