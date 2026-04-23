import { useState } from 'react'
import { trpc } from '../../lib/trpc'

const OPERATION_TYPES = ['OFFSET', 'BARNIZADO', 'TROQUELADO', 'PEGADO', 'GENERIC'] as const
const DEPENDENCY_TYPES = [
  { value: 'FULL',            label: 'Secuencial (espera fin)' },
  { value: 'CONTINUOUS_FLOW', label: 'Flujo continuo (solapado)' },
] as const

interface OperationInput {
  sequence:          number
  name:              string
  operationType:     string
  machineType:       string
  stdTimePerUnit:    number
  productionUnitId:  string
  dependencyType:    'FULL' | 'CONTINUOUS_FLOW'
  requiresResourceId: string
  attributes:        Record<string, string>
}

interface Props {
  onSuccess: () => void
}

export function CreateWorkOrderForm({ onSuccess }: Props) {
  const [code, setCode]         = useState('')
  const [articleId, setArticleId] = useState('')
  const [quantity, setQuantity] = useState(1000)
  const [priority, setPriority] = useState(0)
  const [operations, setOperations] = useState<OperationInput[]>([defaultOp(1)])

  const { data: articles }   = trpc.resources.listArticles.useQuery()
  const { data: units }      = trpc.resources.listUnits.useQuery()
  const { data: resources }  = trpc.resources.listPhysical.useQuery()
  const { data: attrDefs }   = trpc.resources.listAttributeDefs.useQuery()
  const { data: machines }   = trpc.resources.listMachines.useQuery()

  // Tipos de máquina únicos disponibles en la DB
  const machineTypes = [...new Set(machines?.map(m => m.type) ?? [])].sort()

  const create = trpc.workOrders.create.useMutation({
    onSuccess: () => {
      setCode(''); setArticleId(''); setQuantity(1000); setPriority(0)
      setOperations([defaultOp(1)])
      onSuccess()
    },
  })

  const isDuplicateCode = create.error?.message?.includes('mismo')

  const addOp = () =>
    setOperations(prev => [...prev, defaultOp(prev.length + 1)])

  const removeOp = (i: number) =>
    setOperations(prev =>
      prev.filter((_, idx) => idx !== i).map((op, idx) => ({ ...op, sequence: idx + 1 })),
    )

  const updateOp = <K extends keyof OperationInput>(
    i: number,
    field: K,
    value: OperationInput[K],
  ) => setOperations(prev => prev.map((op, idx) => (idx === i ? { ...op, [field]: value } : op)))

  const setAttr = (opIdx: number, key: string, value: string) =>
    setOperations(prev =>
      prev.map((op, idx) => {
        if (idx !== opIdx) return op
        const next = { ...op.attributes }
        if (value === '') { delete next[key] } else { next[key] = value }
        return { ...op, attributes: next }
      }),
    )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    create.mutate({
      code,
      articleId: articleId || undefined,
      quantity,
      priority,
      operations: operations.map(op => ({
        sequence:           op.sequence,
        name:               op.name,
        operationType:      op.operationType,
        machineType:        op.machineType,
        stdTimePerUnit:     op.stdTimePerUnit,
        productionUnitId:   op.productionUnitId || undefined,
        dependencyType:     op.dependencyType,
        requiresResourceId: op.requiresResourceId || undefined,
        attributes:         Object.keys(op.attributes).length > 0 ? op.attributes : undefined,
      })),
    })
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-5 bg-white p-6 rounded-lg shadow">
      <h2 className="text-lg font-semibold text-gray-800">Nueva Orden de Trabajo</h2>

      {/* Cabecera de OT */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Código OT</label>
          <input
            className={`w-full border rounded px-3 py-2 text-sm ${isDuplicateCode ? 'border-red-500 bg-red-50' : ''}`}
            value={code}
            onChange={e => { setCode(e.target.value); create.reset() }}
            placeholder="OT-IMP-2026-002"
            required
          />
          {isDuplicateCode && (
            <p className="text-xs text-red-600 mt-0.5">Código ya existe</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Artículo</label>
          <select
            className="w-full border rounded px-3 py-2 text-sm text-gray-700"
            value={articleId}
            onChange={e => setArticleId(e.target.value)}
          >
            <option value="">Sin artículo específico</option>
            {articles?.map(a => (
              <option key={a.id} value={a.id}>
                {a.code} — {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad (unidades)</label>
          <input
            type="number" min={1}
            className="w-full border rounded px-3 py-2 text-sm"
            value={quantity}
            onChange={e => setQuantity(Number(e.target.value))}
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Prioridad (0–10)</label>
          <input
            type="number" min={0} max={10}
            className="w-full border rounded px-3 py-2 text-sm"
            value={priority}
            onChange={e => setPriority(Number(e.target.value))}
          />
        </div>
      </div>

      {/* Operaciones */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-medium text-gray-700">Operaciones</h3>
          <button type="button" onClick={addOp} className="text-sm text-blue-600 hover:underline">
            + Agregar operación
          </button>
        </div>

        <div className="space-y-4">
          {operations.map((op, i) => (
            <div key={i} className="border rounded-lg p-4 space-y-3 bg-gray-50">
              {/* Encabezado de operación */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">
                  #{op.sequence} — {op.name || 'Sin nombre'}
                </span>
                {operations.length > 1 && (
                  <button
                    type="button" onClick={() => removeOp(i)}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Eliminar
                  </button>
                )}
              </div>

              {/* Fila 1: nombre + tipo operación */}
              <div className="grid grid-cols-2 gap-2">
                <input
                  className="border rounded px-2 py-1.5 text-sm bg-white"
                  placeholder="Nombre operación"
                  value={op.name}
                  onChange={e => updateOp(i, 'name', e.target.value)}
                  required
                />
                <select
                  className="border rounded px-2 py-1.5 text-sm bg-white text-gray-700"
                  value={op.operationType}
                  onChange={e => updateOp(i, 'operationType', e.target.value)}
                >
                  {OPERATION_TYPES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              {/* Fila 2: tipo máquina + unidad producción */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Tipo de máquina</label>
                  <select
                    className="w-full border rounded px-2 py-1.5 text-sm bg-white text-gray-700"
                    value={op.machineType}
                    onChange={e => updateOp(i, 'machineType', e.target.value)}
                    required
                  >
                    <option value="">Seleccionar...</option>
                    {machineTypes.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Unidad de producción</label>
                  <select
                    className="w-full border rounded px-2 py-1.5 text-sm bg-white text-gray-700"
                    value={op.productionUnitId}
                    onChange={e => updateOp(i, 'productionUnitId', e.target.value)}
                  >
                    <option value="">UNIDAD (base)</option>
                    {units?.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Fila 3: tiempo std + dependencia + recurso */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Tiempo std. (min/ud)</label>
                  <input
                    type="number" step="0.01" min="0.001"
                    className="w-full border rounded px-2 py-1.5 text-sm bg-white"
                    value={op.stdTimePerUnit}
                    onChange={e => updateOp(i, 'stdTimePerUnit', parseFloat(e.target.value))}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Dependencia</label>
                  <select
                    className="w-full border rounded px-2 py-1.5 text-sm bg-white text-gray-700"
                    value={op.dependencyType}
                    onChange={e => updateOp(i, 'dependencyType', e.target.value as 'FULL' | 'CONTINUOUS_FLOW')}
                    disabled={i === 0}
                  >
                    {DEPENDENCY_TYPES.map(d => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Recurso exclusivo</label>
                  <select
                    className="w-full border rounded px-2 py-1.5 text-sm bg-white text-gray-700"
                    value={op.requiresResourceId}
                    onChange={e => updateOp(i, 'requiresResourceId', e.target.value)}
                  >
                    <option value="">Ninguno</option>
                    {resources?.map(r => (
                      <option key={r.id} value={r.id}>{r.code}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Atributos de operación */}
              {attrDefs && attrDefs.length > 0 && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Atributos de operación</label>
                  <div className="grid grid-cols-2 gap-2">
                    {attrDefs.map(def => (
                      <div key={def.key} className="flex items-center gap-1">
                        <span className="text-xs text-gray-600 w-28 shrink-0" title={def.description ?? ''}>
                          {def.name}
                        </span>
                        <input
                          className="flex-1 border rounded px-2 py-1 text-xs bg-white"
                          placeholder={`valor de ${def.key}...`}
                          value={op.attributes[def.key] ?? ''}
                          onChange={e => setAttr(i, def.key, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={create.isPending}
        className="w-full bg-blue-600 text-white py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {create.isPending ? 'Creando...' : 'Crear Orden de Trabajo'}
      </button>

      {create.error && !isDuplicateCode && (
        <div className="rounded border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm font-medium text-red-700">No se pudo crear la orden</p>
          <p className="text-sm text-red-600 mt-0.5">{create.error.message}</p>
        </div>
      )}
    </form>
  )
}

function defaultOp(sequence: number): OperationInput {
  return {
    sequence,
    name:               '',
    operationType:      'GENERIC',
    machineType:        '',
    stdTimePerUnit:     1,
    productionUnitId:  '',
    dependencyType:    'FULL',
    requiresResourceId: '',
    attributes:        {},
  }
}
