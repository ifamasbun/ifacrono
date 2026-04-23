import { Redis } from 'ioredis'

const url = process.env['REDIS_URL'] ?? 'redis://localhost:6379'

export const redis = new Redis(url, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: true,
})

redis.on('error', (err: Error) => console.error('[Redis]', err))
