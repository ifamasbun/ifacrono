import type { IMachineSetupRepository } from './machine-setup.repository.js'
import type { OperationContext } from './machine-setup.types.js'

export class MachineSetupService {
  constructor(private readonly repo: IMachineSetupRepository) {}

  /**
   * Resuelve cuántos minutos de setup corresponden para la operación actual
   * en la máquina dada, evaluando los atributos del trabajo previo.
   *
   * Orden de evaluación (priority DESC):
   *   1. Perfiles con conditionAttribute → compara el valor del atributo
   *      entre operación anterior y actual (SAME / DIFFERENT).
   *      El atributo "requiresResourceId" es especial (FK de troquel).
   *      El resto se resuelven desde el mapa genérico `attributes`.
   *   2. Si ningún perfil no-default aplica → usa isDefault.
   *   3. Si no hay trabajo previo → usa isDefault.
   */
  async resolveSetupMinutes(
    machineId: string,
    machineType: string,
    candidateStart: Date,
    currentOp: OperationContext,
  ): Promise<number> {
    const profiles = await this.repo.findProfiles(machineType)
    const defaultProfile = profiles.find(p => p.isDefault)

    const prevCtx = await this.repo.findPreviousOperationContext(machineId, candidateStart)

    if (!prevCtx) {
      return defaultProfile?.setupMinutes ?? 0
    }

    for (const profile of profiles.filter(p => !p.isDefault)) {
      if (!profile.conditionAttribute || !profile.conditionOperator) continue

      const prevValue = this.resolveAttribute(prevCtx, profile.conditionAttribute)
      const currValue = this.resolveAttribute(currentOp, profile.conditionAttribute)

      if (this.matches(prevValue, currValue, profile.conditionOperator)) {
        return profile.setupMinutes
      }
    }

    return defaultProfile?.setupMinutes ?? 0
  }

  private resolveAttribute(ctx: OperationContext, attribute: string): string | null {
    if (attribute === 'requiresResourceId') return ctx.requiresResourceId
    return ctx.attributes[attribute] ?? null
  }

  private matches(prev: string | null, curr: string | null, operator: string): boolean {
    if (prev === null || curr === null) return false
    if (operator === 'SAME') return prev === curr
    if (operator === 'DIFFERENT') return prev !== curr
    return false
  }
}
