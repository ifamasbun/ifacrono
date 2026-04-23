import { useState } from 'react'
import { Gantt, Task, ViewMode } from 'gantt-task-react'
import 'gantt-task-react/dist/index.css'
import { trpc } from '../../lib/trpc'
import { addDays, format, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'

export function GanttView() {
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.Day)
  const [from] = useState(() => startOfDay(new Date()))
  const to = addDays(from, 30)

  const { data, isLoading, error } = trpc.gantt.getData.useQuery({
    from: from.toISOString(),
    to: to.toISOString(),
  })

  if (isLoading) {
    return <div className="text-center py-20 text-gray-500">Cargando schedule...</div>
  }

  if (error) {
    return <div className="text-center py-20 text-red-500">{error.message}</div>
  }

  if (!data || data.tasks.length === 0) {
    return (
      <div className="text-center py-20 text-gray-400">
        No hay órdenes programadas en los próximos 30 días.
      </div>
    )
  }

  const tasks: Task[] = data.tasks.map(t => ({
    id:           t.id,
    name:         t.name,
    start:        new Date(t.start),
    end:          new Date(t.end),
    type:         t.type,
    progress:     t.progress,
    dependencies: t.dependencies,
    styles:       t.styles,
    isDisabled:   false,
  }))

  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b">
        <div className="flex items-center gap-4">
          <h2 className="font-semibold text-gray-800">
            Diagrama de Gantt — {format(from, 'dd/MM/yyyy', { locale: es })} al{' '}
            {format(to, 'dd/MM/yyyy', { locale: es })}
          </h2>
          {/* Leyenda */}
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <span className="inline-block w-3 h-3 rounded" style={{ background: '#D1D5DB' }} />
              Preparación
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-3 h-3 rounded" style={{ background: '#3B82F6' }} />
              Producción
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {[ViewMode.Hour, ViewMode.Day, ViewMode.Week].map(mode => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-3 py-1 rounded text-sm ${
                viewMode === mode
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {mode === ViewMode.Hour ? 'Hora' : mode === ViewMode.Day ? 'Día' : 'Semana'}
            </button>
          ))}
        </div>
      </div>

      <Gantt
        tasks={tasks}
        viewMode={viewMode}
        locale="es"
        listCellWidth="280px"
        columnWidth={viewMode === ViewMode.Hour ? 50 : viewMode === ViewMode.Day ? 60 : 200}
        barFill={80}
        todayColor="rgba(59,130,246,0.1)"
        TooltipContent={({ task }) => {
          const meta = data.tasks.find(t => t.id === task.id)?.meta
          if (!meta) return null

          return (
            <div className="bg-white border rounded shadow p-3 text-sm max-w-xs">
              <p className="font-semibold text-gray-800">{task.name}</p>
              <p className="text-gray-500 text-xs mt-0.5">
                {format(task.start, 'dd/MM HH:mm')} → {format(task.end, 'dd/MM HH:mm')}
              </p>

              {meta.isSetupPhase ? (
                <p className="text-amber-600 text-xs mt-1">
                  Preparación: {meta.setupMinutes} min
                </p>
              ) : (
                <>
                  {meta.setupMinutes > 0 && (
                    <p className="text-gray-400 text-xs mt-1">
                      Setup previo: {meta.setupMinutes} min
                    </p>
                  )}
                  {meta.physicalResourceCode && (
                    <p className="text-amber-600 text-xs mt-0.5">
                      Troquel: {meta.physicalResourceCode}
                    </p>
                  )}
                </>
              )}

              <p className="text-gray-400 text-xs mt-1">{meta.machineName}</p>
            </div>
          )
        }}
      />
    </div>
  )
}
