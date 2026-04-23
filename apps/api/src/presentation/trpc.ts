import { initTRPC, TRPCError } from '@trpc/server'
import { Prisma } from '@prisma/client'
import {
  NotFoundError,
  ResourceConflictError,
  NoMachineAvailableError,
  SchedulingError,
} from '../domain/errors.js'

const t = initTRPC.create()

export const router = t.router
export const publicProcedure = t.procedure.use(async ({ next }) => {
  try {
    return await next()
  } catch (err) {
    if (err instanceof NotFoundError) {
      throw new TRPCError({ code: 'NOT_FOUND', message: err.message })
    }
    if (err instanceof ResourceConflictError) {
      throw new TRPCError({ code: 'CONFLICT', message: err.message })
    }
    if (err instanceof NoMachineAvailableError || err instanceof SchedulingError) {
      throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: err.message })
    }
    // Errores conocidos de Prisma → mensaje legible en lugar de INTERNAL_SERVER_ERROR
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        const fields = (err.meta?.target as string[] | undefined)?.join(', ') ?? 'campo'
        throw new TRPCError({
          code: 'CONFLICT',
          message: `Ya existe un registro con el mismo ${fields}. Usá un valor diferente.`,
        })
      }
      if (err.code === 'P2025') {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'El registro no existe.' })
      }
    }
    throw err
  }
})
