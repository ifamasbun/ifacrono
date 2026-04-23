import type { IUnitConversionRepository } from './unit-conversion.repository.js'

export class UnitConversionService {
  constructor(private readonly repo: IUnitConversionRepository) {}

  /**
   * Convierte `quantity` de `fromUnit` a `toUnit`.
   * Si se provee `referenceCode` (ej: Article.code), intenta primero la conversión BY_CODE.
   * Si no existe, usa la conversión GLOBAL.
   * Si son la misma unidad, retorna quantity sin conversión.
   */
  async convert(
    fromUnitCode: string,
    toUnitCode: string,
    quantity: number,
    referenceCode?: string,
  ): Promise<number> {
    if (fromUnitCode === toUnitCode) return quantity

    const conversions = await this.repo.findConversions(fromUnitCode, toUnitCode)

    const specific = referenceCode
      ? conversions.find(c => c.scope === 'BY_CODE' && c.referenceCode === referenceCode)
      : undefined

    const global = conversions.find(c => c.scope === 'GLOBAL')

    const conv = specific ?? global

    if (!conv) {
      throw new Error(
        `No existe conversión de ${fromUnitCode} → ${toUnitCode}` +
          (referenceCode ? ` para código "${referenceCode}"` : ''),
      )
    }

    return conv.operation === 'MULTIPLY' ? quantity * conv.factor : quantity / conv.factor
  }
}
