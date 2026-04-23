export interface UnitConversionRecord {
  id: string
  fromUnitCode: string
  toUnitCode: string
  operation: 'MULTIPLY' | 'DIVIDE'
  scope: 'GLOBAL' | 'BY_CODE'
  referenceCode: string | null
  factor: number
}
