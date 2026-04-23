import { addWorkMinutes, advanceToWorkingTime } from '../domain/calendar/calendar.service.js'
import type { WorkCalendar } from '../domain/calendar/calendar.types.js'
import { NoMachineAvailableError, NotFoundError, SchedulingError } from '../domain/errors.js'
import type { IMachineRepository } from '../domain/machine/machine.repository.js'
import type { IMachineSetupRepository } from '../domain/machine-setup/machine-setup.repository.js'
import { MachineSetupService } from '../domain/machine-setup/machine-setup.service.js'
import type { IUnitConversionRepository } from '../domain/unit-conversion/unit-conversion.repository.js'
import { UnitConversionService } from '../domain/unit-conversion/unit-conversion.service.js'
import type { IScheduleEntryRepository } from '../domain/schedule/schedule-entry.repository.js'
import type { TimeSlot } from '../domain/schedule/schedule-entry.types.js'
import type { IWorkOrderRepository } from '../domain/work-order/work-order.repository.js'
import type { OperationRecord } from '../domain/work-order/work-order.types.js'
import type { OperationContext } from '../domain/machine-setup/machine-setup.types.js'
import type { ScheduleResultDTO } from '@ifacrono/shared-types'

const MAX_SLOT_SEARCH = 500
const BASE_UNIT = 'UNIDAD'

// Estado de la operación previa para calcular solapamiento CONTINUOUS_FLOW
interface PreviousOpSnapshot {
  slot: TimeSlot
  productionMinutes: number  // minutos de producción pura (sin setup) de la etapa anterior
}

export class ScheduleWorkOrderUseCase {
  private readonly setupService: MachineSetupService
  private readonly conversionService: UnitConversionService

  constructor(
    private readonly workOrderRepo: IWorkOrderRepository,
    private readonly machineRepo: IMachineRepository,
    private readonly scheduleEntryRepo: IScheduleEntryRepository,
    private readonly calendar: WorkCalendar,
    machineSetupRepo: IMachineSetupRepository,
    unitConversionRepo: IUnitConversionRepository,
  ) {
    this.setupService = new MachineSetupService(machineSetupRepo)
    this.conversionService = new UnitConversionService(unitConversionRepo)
  }

  async execute(workOrderId: string): Promise<ScheduleResultDTO> {
    const workOrder = await this.workOrderRepo.findWithOperations(workOrderId)
    if (!workOrder) throw new NotFoundError('WorkOrder', workOrderId)

    if (workOrder.status === 'COMPLETED' || workOrder.status === 'CANCELLED') {
      throw new SchedulingError(`WorkOrder ${workOrderId} está en estado ${workOrder.status}`)
    }

    let cursor = new Date()
    let prev: PreviousOpSnapshot | null = null
    let entriesCreated = 0

    for (const operation of workOrder.operations) {
      const machine = await this.machineRepo.findBestAvailable(operation.machineType, cursor)
      if (!machine) throw new NoMachineAvailableError(operation.machineType)

      const operationQuantity = await this.resolveOperationQuantity(
        workOrder.quantity,
        operation,
        workOrder.articleCode,
      )

      const productionMinutes = Math.ceil(
        (operation.stdTimePerUnit * operationQuantity) / machine.speedFactor,
      )

      // Para CONTINUOUS_FLOW: calcular cursor de solapamiento en lugar de esperar endAt previo
      const effectiveCursor =
        operation.dependencyType === 'CONTINUOUS_FLOW' && prev !== null
          ? this.computeFlowCursor(prev, productionMinutes)
          : cursor

      const opCtx: OperationContext = {
        requiresResourceId: operation.requiresResourceId,
        attributes: operation.attributes,
      }

      const slot = await this.findNextFreeSlot(
        machine.id,
        machine.type,
        opCtx,
        effectiveCursor,
        productionMinutes,
      )

      await this.scheduleEntryRepo.create({
        workOrderId,
        operationId: operation.id,
        machineId: machine.id,
        physicalResourceId: operation.requiresResourceId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        setupEndAt: slot.setupEndAt,
        durationMinutes: Math.ceil((slot.endAt.getTime() - slot.startAt.getTime()) / 60000),
        setupMinutes: slot.setupMinutes,
      })

      entriesCreated++
      prev = { slot, productionMinutes }
      cursor = slot.endAt
    }

    await this.workOrderRepo.updateStatus(workOrderId, 'SCHEDULED')

    return {
      workOrderId,
      estimatedCompletion: cursor.toISOString(),
      entriesCreated,
    }
  }

  /**
   * Calcula el cursor de inicio para una operación con dependencia CONTINUOUS_FLOW.
   *
   * Sea A la etapa upstream y B la actual:
   *   rA = 1 / stdTimePerUnit_A × speedFactor_A  → tasa de producción de A
   *   rB = 1 / stdTimePerUnit_B × speedFactor_B  → tasa de consumo de B
   *
   * Equivalentemente, usando los minutos de producción ya calculados para la misma cantidad Q:
   *   rA ≥ rB  ⟺  prodMinA ≤ prodMinB  (A tarda menos o igual que B en procesar Q unidades)
   *
   * Caso 1 — A produce ≥ rápido que B consume (prodMinA ≤ prodMinB):
   *   B puede arrancar setup en cuanto A empieza a producir.
   *   cursor_B = tProdA = slot_prev.setupEndAt
   *   → B nunca se queda sin material porque el buffer crece o se mantiene.
   *
   * Caso 2 — A produce más lento que B consume (prodMinA > prodMinB):
   *   B debe empezar tarde para que ambas terminen juntas sin cortes.
   *   lead = prodMinA - prodMinB  (minutos de ventaja que necesita A)
   *   cursor_B = addWorkMinutes(tProdA, lead)
   *   → Al tiempo cursor_B, A ya acumuló exactamente las unidades que B consumirá
   *     durante su setup, y luego A mantiene el ritmo.
   *
   * Nota: el setup de B se suma DESPUÉS del cursor dentro de findNextFreeSlot,
   * lo que provoca que B termine ~setupMinutes_B después del ideal teórico en el
   * caso 2. Para v1 esto es aceptable; una v2 puede precalcular el setup y
   * retroceder el cursor en ese margen.
   */
  private computeFlowCursor(prev: PreviousOpSnapshot, currentProductionMinutes: number): Date {
    const tProdA = prev.slot.setupEndAt // cuando A realmente empieza a producir

    if (prev.productionMinutes <= currentProductionMinutes) {
      // Caso 1: A es al menos tan rápida como B → B empieza en cuanto A produce
      return tProdA
    }

    // Caso 2: A es más lenta → B espera que A acumule el buffer necesario
    const leadMinutes = prev.productionMinutes - currentProductionMinutes
    return addWorkMinutes(tProdA, leadMinutes, this.calendar)
  }

  /**
   * Convierte la cantidad de la OT (en UNIDAD base) a la unidad de producción
   * de esta etapa. Si ya es UNIDAD o no tiene unidad definida, retorna sin convertir.
   */
  private async resolveOperationQuantity(
    quantityUnidades: number,
    operation: Pick<OperationRecord, 'productionUnitCode'>,
    articleCode: string | null,
  ): Promise<number> {
    const targetUnit = operation.productionUnitCode
    if (!targetUnit || targetUnit === BASE_UNIT) return quantityUnidades

    return this.conversionService.convert(
      BASE_UNIT,
      targetUnit,
      quantityUnidades,
      articleCode ?? undefined,
    )
  }

  /**
   * Busca el próximo slot libre para la máquina/recurso dado, a partir de `after`.
   * Cada iteración:
   *  1. Resuelve setup dinámico según el trabajo previo en la máquina.
   *  2. Verifica conflictos de máquina en [candidate, candidateEnd).
   *  3. Verifica conflictos de recurso físico si aplica.
   *  4. Retorna el primer slot libre encontrado.
   */
  private async findNextFreeSlot(
    machineId: string,
    machineType: string,
    opCtx: OperationContext,
    after: Date,
    productionMinutes: number,
  ): Promise<TimeSlot> {
    let candidate = advanceToWorkingTime(after, this.calendar)

    for (let i = 0; i < MAX_SLOT_SEARCH; i++) {
      const setupMinutes = await this.setupService.resolveSetupMinutes(
        machineId,
        machineType,
        candidate,
        opCtx,
      )

      const setupEndAt = addWorkMinutes(candidate, setupMinutes, this.calendar)
      const candidateEnd = addWorkMinutes(setupEndAt, productionMinutes, this.calendar)

      const machineConflict = await this.scheduleEntryRepo.findFirstMachineConflict(
        machineId,
        candidate,
        candidateEnd,
      )

      if (machineConflict) {
        candidate = advanceToWorkingTime(machineConflict.endAt, this.calendar)
        continue
      }

      if (opCtx.requiresResourceId) {
        const resourceConflict = await this.scheduleEntryRepo.findFirstResourceConflict(
          opCtx.requiresResourceId,
          candidate,
          candidateEnd,
        )

        if (resourceConflict) {
          candidate = advanceToWorkingTime(resourceConflict.endAt, this.calendar)
          continue
        }
      }

      return { startAt: candidate, endAt: candidateEnd, setupEndAt, setupMinutes }
    }

    throw new SchedulingError(
      `No se encontró slot libre para máquina ${machineId} en ${MAX_SLOT_SEARCH} intentos`,
    )
  }
}
