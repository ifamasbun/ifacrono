import type { Redis } from 'ioredis'
import { ResourceConflictError } from '../../domain/errors.js'

const PREFIX = 'rlock:'

interface LockPayload {
  machineId: string
  workOrderId: string
  acquiredAt: string
  expiresAt: string
}

// Script Lua: libera el lock SOLO si el valor coincide (operación atómica).
const LUA_RELEASE = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`

/**
 * Adaptador de bloqueo global para recursos físicos únicos (troqueles, moldes, etc.)
 *
 * SOLO se usa durante la ejecución real de un trabajo (estado IN_PROGRESS).
 * Para reservas futuras en el schedule se consulta ScheduleEntry en Postgres.
 */
export class ResourceLockAdapter {
  constructor(private readonly redis: Redis) {}

  async acquire(
    resourceId: string,
    machineId: string,
    workOrderId: string,
    ttlSeconds = 7200,
  ): Promise<void> {
    const key = `${PREFIX}${resourceId}`
    const payload: LockPayload = {
      machineId,
      workOrderId,
      acquiredAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    }
    const value = JSON.stringify(payload)

    // SET NX EX → atómico. Los tipos de ioredis v5 no tienen overload para NX+EX
    // combinados, pero el comando Redis es válido. El cast limita el scope al mínimo.
    type SetNxEx = (k: string, v: string, nx: 'NX', ex: 'EX', t: number) => Promise<'OK' | null>
    const result = await (this.redis.set as unknown as SetNxEx)(key, value, 'NX', 'EX', ttlSeconds)

    if (result === null) {
      const holder = await this.getHolder(resourceId)
      throw new ResourceConflictError(
        resourceId,
        holder?.machineId ?? 'unknown',
        holder?.workOrderId ?? 'unknown',
      )
    }
  }

  async release(resourceId: string, machineId: string, workOrderId: string): Promise<void> {
    const key = `${PREFIX}${resourceId}`
    const holder = await this.getHolder(resourceId)
    if (!holder) return

    // Solo libera quien lo adquirió
    if (holder.machineId !== machineId || holder.workOrderId !== workOrderId) return

    const value = JSON.stringify(holder)
    await this.redis.eval(LUA_RELEASE, 1, key, value)
  }

  async getHolder(resourceId: string): Promise<LockPayload | null> {
    const raw = await this.redis.get(`${PREFIX}${resourceId}`)
    return raw ? (JSON.parse(raw) as LockPayload) : null
  }

  async isAvailable(resourceId: string): Promise<boolean> {
    return (await this.getHolder(resourceId)) === null
  }
}
