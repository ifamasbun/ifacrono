import type { UnitConversionRecord } from './unit-conversion.types.js'

export interface IUnitConversionRepository {
  /**
   * Busca conversiones entre dos unidades.
   * Devuelve primero las BY_CODE (mayor prioridad) luego GLOBAL.
   */
  findConversions(fromUnitCode: string, toUnitCode: string): Promise<UnitConversionRecord[]>
}
