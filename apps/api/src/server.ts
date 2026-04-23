import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { createExpressMiddleware } from '@trpc/server/adapters/express'
import { appRouter } from './presentation/app.router.js'
import { prisma } from './infrastructure/db/prisma.client.js'
import { redis } from './infrastructure/cache/redis.client.js'

const app = express()
const PORT = Number(process.env['API_PORT'] ?? 3001)
const allowedOrigins = (process.env['CORS_ORIGINS'] ?? 'http://localhost:5173').split(',')

app.use(cors({ origin: allowedOrigins, credentials: true }))
app.use(express.json())

app.use(
  '/trpc',
  createExpressMiddleware({
    router: appRouter,
    onError: ({ error, path }) => {
      if (error.code === 'INTERNAL_SERVER_ERROR') {
        console.error(`[tRPC] ${path}:`, error)
      }
    },
  }),
)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() })
})

async function start() {
  await redis.connect()
  await prisma.$connect()
  app.listen(PORT, () => console.log(`[API] http://localhost:${PORT}`))
}

start().catch(err => {
  console.error(err)
  process.exit(1)
})
