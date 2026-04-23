import { useState } from 'react'
import { GanttView } from './features/gantt/GanttView'
import { WorkOrderList } from './features/work-orders/WorkOrderList'
import { CreateWorkOrderForm } from './features/work-orders/CreateWorkOrderForm'

type Tab = 'gantt' | 'orders' | 'new'

export default function App() {
  const [tab, setTab] = useState<Tab>('gantt')

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-slate-900 text-white px-6 py-3 flex items-center gap-6">
        <h1 className="text-lg font-bold tracking-tight">ifacrono</h1>
        <nav className="flex gap-2">
          {(['gantt', 'orders', 'new'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                tab === t ? 'bg-blue-600' : 'hover:bg-slate-700'
              }`}
            >
              {t === 'gantt' ? 'Diagrama Gantt' : t === 'orders' ? 'Órdenes' : 'Nueva OT'}
            </button>
          ))}
        </nav>
      </header>

      <main className="p-6">
        {tab === 'gantt' && <GanttView />}
        {tab === 'orders' && <WorkOrderList onSelect={() => setTab('gantt')} />}
        {tab === 'new' && <CreateWorkOrderForm onSuccess={() => setTab('orders')} />}
      </main>
    </div>
  )
}
