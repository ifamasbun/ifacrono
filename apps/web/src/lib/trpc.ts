import { createTRPCReact } from '@trpc/react-query'
import type { AppRouter } from '@ifacrono/api'

export const trpc = createTRPCReact<AppRouter>()
