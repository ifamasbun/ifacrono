export interface MachineSetupProfileRecord {
  id: string
  machineType: string
  name: string
  conditionAttribute: string | null  // key del atributo a comparar (o null si isDefault)
  conditionOperator: string | null   // "SAME" | "DIFFERENT"
  setupMinutes: number
  priority: number
  isDefault: boolean
}

// Contexto genérico de la operación anterior en la misma máquina.
// `attributes` contiene los valores de todos sus OperationAttributeValue.
// `requiresResourceId` se mantiene aparte por ser FK de conflicto de scheduling.
export interface OperationContext {
  requiresResourceId: string | null
  attributes: Record<string, string>
}
