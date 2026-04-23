import { trpc } from '../../lib/trpc'
import { format } from 'date-fns'

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pendiente',
  SCHEDULED: 'Programada',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Completada',
  CANCELLED: 'Cancelada',
}

const STATUS_COLOR: Record<string, string> = {
  PENDING: 'bg-gray-100 text-gray-700',
  SCHEDULED: 'bg-blue-100 text-blue-800',
  IN_PROGRESS: 'bg-amber-100 text-amber-800',
  COMPLETED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-700',
}

interface Props {
  onSelect: (id: string) => void
}

export function WorkOrderList({ onSelect }: Props) {
  const { data, isLoading } = trpc.workOrders.list.useQuery()
  const schedule = trpc.workOrders.schedule.useMutation()

  if (isLoading) return <div className="text-center py-10 text-gray-400">Cargando...</div>

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-800">Órdenes de Trabajo</h2>

      {data?.map(wo => (
        <div key={wo.id} className="bg-white rounded-lg shadow p-4 flex items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-gray-900">{wo.code}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLOR[wo.status]}`}>
                {STATUS_LABEL[wo.status]}
              </span>
              {wo.priority >= 7 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                  ALTA PRIORIDAD
                </span>
              )}
            </div>
            <p className="text-sm text-gray-600 mt-0.5">
              {(wo as any).article?.name ?? '—'} · {wo.quantity} uds · {wo.operations.length} ops
            </p>
            {wo.dueDate && (
              <p className="text-xs text-gray-400">
                Vence: {format(new Date(wo.dueDate), 'dd/MM/yyyy')}
              </p>
            )}
          </div>

          <div className="flex gap-2">
            {wo.status === 'PENDING' && (
              <button
                onClick={() => schedule.mutate({ workOrderId: wo.id })}
                disabled={schedule.isPending}
                className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50"
              >
                Programar
              </button>
            )}
            {wo.status === 'SCHEDULED' && (
              <button
                onClick={() => onSelect(wo.id)}
                className="px-3 py-1.5 bg-gray-100 text-gray-700 text-sm rounded hover:bg-gray-200"
              >
                Ver Gantt
              </button>
            )}
          </div>
        </div>
      ))}

      {data?.length === 0 && (
        <p className="text-center text-gray-400 py-10">No hay órdenes de trabajo.</p>
      )}
    </div>
  )
}
