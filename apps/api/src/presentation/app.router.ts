import { router } from './trpc.js'
import { workOrdersRouter } from './routers/work-orders.router.js'
import { ganttRouter } from './routers/gantt.router.js'
import { resourcesRouter } from './routers/resources.router.js'

export const appRouter = router({
  workOrders: workOrdersRouter,
  gantt: ganttRouter,
  resources: resourcesRouter,
})

export type AppRouter = typeof appRouter
