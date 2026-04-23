import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  console.log('🌱 Iniciando seed...')

  // Eliminar turnos viejos que ya no aplican (Mañana / Tarde / Noche)
  await db.shift.deleteMany({
    where: { name: { in: ['Turno Mañana', 'Turno Tarde', 'Turno Noche'] } },
  })

  // ── Turno único estándar ──────────────────────────────────────────────────
  // 08:00–17:30, Lun–Vie, almuerzo 12:00–13:00
  // Horas productivas netas: 8.5h − 1h almuerzo = 7.5h = 450 min/día
  const turnoEstandar = await db.shift.upsert({
    where: { name: 'Turno Estándar' },
    update: {
      startTime: '08:00',
      endTime:   '17:30',
      days:      [1, 2, 3, 4, 5],
      lunchStart: '12:00',
      lunchEnd:   '13:00',
    },
    create: {
      name:      'Turno Estándar',
      startTime: '08:00',
      endTime:   '17:30',
      days:      [1, 2, 3, 4, 5],
      lunchStart: '12:00',
      lunchEnd:   '13:00',
    },
  })

  // ── Máquinas de Imprenta ──────────────────────────────────────────────────
  const maquinas = [
    // Impresión Offset
    { code: 'MOZP',          name: 'MOZP',                  type: 'offset',       speedFactor: 1.0,  shiftId: turnoEstandar.id },
    { code: 'SPEEDMASTER',   name: 'Speedmaster',           type: 'offset',       speedFactor: 1.3,  shiftId: turnoEstandar.id },
    { code: 'GTO-52',        name: 'GTO-52',                type: 'offset',       speedFactor: 0.8,  shiftId: turnoEstandar.id },
    // Barnizado
    { code: 'KORD-2',        name: 'Kord 2',                type: 'barniz',       speedFactor: 1.0,  shiftId: turnoEstandar.id },
    { code: 'KORD-3',        name: 'Kord 3',                type: 'barniz',       speedFactor: 1.0,  shiftId: turnoEstandar.id },
    // Troquelado
    { code: 'TROQ-57',       name: 'Troqueladora 57',       type: 'troqueladora', speedFactor: 1.0,  shiftId: turnoEstandar.id },
    { code: 'TROQ-72',       name: 'Troqueladora 72',       type: 'troqueladora', speedFactor: 1.1,  shiftId: turnoEstandar.id },
    { code: 'TROQ-77',       name: 'Troqueladora 77',       type: 'troqueladora', speedFactor: 0.9,  shiftId: turnoEstandar.id },
    { code: 'TROQ-MERCEDES', name: 'Troqueladora Mercedes', type: 'troqueladora', speedFactor: 1.2,  shiftId: turnoEstandar.id },
    // Pegado
    { code: 'GAOTIAN',       name: 'Gaotian',               type: 'pegadora',     speedFactor: 1.0,  shiftId: turnoEstandar.id },
  ]

  for (const m of maquinas) {
    await db.machine.upsert({ where: { code: m.code }, update: {}, create: m })
  }

  // ── Troqueles (recursos físicos exclusivos) ───────────────────────────────
  const troqueles = [
    { code: 'TROQUEL-1',  name: 'Troquel 1',  type: 'troquel' },
    { code: 'TROQUEL-2',  name: 'Troquel 2',  type: 'troquel' },
    { code: 'TROQUEL-3',  name: 'Troquel 3',  type: 'troquel' },
    { code: 'TROQUEL-4',  name: 'Troquel 4',  type: 'troquel' },
    { code: 'TROQUEL-5',  name: 'Troquel 5',  type: 'troquel' },
    { code: 'TROQUEL-6',  name: 'Troquel 6',  type: 'troquel' },
    { code: 'TROQUEL-7',  name: 'Troquel 7',  type: 'troquel' },
    { code: 'TROQUEL-8',  name: 'Troquel 8',  type: 'troquel' },
    { code: 'TROQUEL-9',  name: 'Troquel 9',  type: 'troquel' },
    { code: 'TROQUEL-10', name: 'Troquel 10', type: 'troquel' },
  ]

  for (const t of troqueles) {
    await db.physicalResource.upsert({ where: { code: t.code }, update: {}, create: t })
  }

  // ── Unidades de producción ────────────────────────────────────────────────
  const unitUnidad = await db.unit.upsert({
    where: { code: 'UNIDAD' },
    update: {},
    create: { code: 'UNIDAD', name: 'Unidad', type: 'DISCRETA' },
  })

  const unitTiraje = await db.unit.upsert({
    where: { code: 'TIRAJE' },
    update: {},
    create: { code: 'TIRAJE', name: 'Tiraje', type: 'DISCRETA' },
  })

  const unitPliego = await db.unit.upsert({
    where: { code: 'PLIEGO' },
    update: {},
    create: { code: 'PLIEGO', name: 'Pliego', type: 'DISCRETA' },
  })

  // ── Conversiones globales ─────────────────────────────────────────────────
  // UNIDAD → TIRAJE global: 1 tiraje = 100 unidades  →  UNIDAD / 100 = TIRAJE
  await db.unitConversion.upsert({
    where: { id: 'conv-global-unidad-tiraje' },
    update: {},
    create: {
      id: 'conv-global-unidad-tiraje',
      fromUnitId: unitUnidad.id,
      toUnitId: unitTiraje.id,
      operation: 'DIVIDE',
      scope: 'GLOBAL',
      factor: 100,
    },
  })

  // TIRAJE → UNIDAD global: 1 tiraje = 100 unidades  →  TIRAJE × 100 = UNIDAD
  await db.unitConversion.upsert({
    where: { id: 'conv-global-tiraje-unidad' },
    update: {},
    create: {
      id: 'conv-global-tiraje-unidad',
      fromUnitId: unitTiraje.id,
      toUnitId: unitUnidad.id,
      operation: 'MULTIPLY',
      scope: 'GLOBAL',
      factor: 100,
    },
  })

  // PLIEGO → TIRAJE global: 1 pliego = 4 tirajes
  await db.unitConversion.upsert({
    where: { id: 'conv-global-pliego-tiraje' },
    update: {},
    create: {
      id: 'conv-global-pliego-tiraje',
      fromUnitId: unitPliego.id,
      toUnitId: unitTiraje.id,
      operation: 'MULTIPLY',
      scope: 'GLOBAL',
      factor: 4,
    },
  })

  // ── Artículos de ejemplo ──────────────────────────────────────────────────
  const articuloCajaA = await db.article.upsert({
    where: { code: 'CAJA-A' },
    update: {},
    create: {
      code: 'CAJA-A',
      name: 'Caja Modelo A',
      description: 'Caja estándar 200x150x80mm',
    },
  })

  const articuloCajaB = await db.article.upsert({
    where: { code: 'CAJA-B' },
    update: {},
    create: {
      code: 'CAJA-B',
      name: 'Caja Modelo B',
      description: 'Caja grande 350x250x120mm',
    },
  })

  // ── Conversiones por artículo (BY_CODE) ───────────────────────────────────
  // CAJA-A: 1 tiraje = 250 unidades  →  UNIDAD / 250 = TIRAJE
  await db.unitConversion.upsert({
    where: { id: 'conv-caja-a-unidad-tiraje' },
    update: {},
    create: {
      id: 'conv-caja-a-unidad-tiraje',
      fromUnitId: unitUnidad.id,
      toUnitId: unitTiraje.id,
      operation: 'DIVIDE',
      scope: 'BY_CODE',
      referenceCode: 'CAJA-A',
      factor: 250,
    },
  })

  // CAJA-B: 1 tiraje = 120 unidades  →  UNIDAD / 120 = TIRAJE
  await db.unitConversion.upsert({
    where: { id: 'conv-caja-b-unidad-tiraje' },
    update: {},
    create: {
      id: 'conv-caja-b-unidad-tiraje',
      fromUnitId: unitUnidad.id,
      toUnitId: unitTiraje.id,
      operation: 'DIVIDE',
      scope: 'BY_CODE',
      referenceCode: 'CAJA-B',
      factor: 120,
    },
  })

  // ── Perfiles de setup de máquina ──────────────────────────────────────────

  // OFFSET: mismo colorGroup → solo cambio de placa (sin lavado)
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-offset-same-color' },
    update: {},
    create: {
      id: 'setup-offset-same-color',
      machineType: 'offset',
      name: 'Mismo color group — cambio de placa sin lavado',
      conditionAttribute: 'colorGroup',
      conditionOperator: 'SAME',
      setupMinutes: 20,
      priority: 10,
      isDefault: false,
    },
  })

  // OFFSET: distinto colorGroup → lavado completo + preparado + cambio de placa
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-offset-diff-color' },
    update: {},
    create: {
      id: 'setup-offset-diff-color',
      machineType: 'offset',
      name: 'Distinto color group — lavado + preparado + placa',
      conditionAttribute: 'colorGroup',
      conditionOperator: 'DIFFERENT',
      setupMinutes: 90,
      priority: 5,
      isDefault: false,
    },
  })

  // OFFSET: default (primera OT del día / sin trabajo previo)
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-offset-default' },
    update: {},
    create: {
      id: 'setup-offset-default',
      machineType: 'offset',
      name: 'Setup inicial de máquina',
      conditionAttribute: null,
      conditionOperator: null,
      setupMinutes: 90,
      priority: 0,
      isDefault: true,
    },
  })

  // BARNIZADO: cambio de formato (siempre aplica, se agrupa por troquel para minimizar)
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-barniz-default' },
    update: {},
    create: {
      id: 'setup-barniz-default',
      machineType: 'barniz',
      name: 'Cambio de formato',
      conditionAttribute: null,
      conditionOperator: null,
      setupMinutes: 25,
      priority: 0,
      isDefault: true,
    },
  })

  // TROQUELADO: mismo troquel (requiresResourceId igual) → sin cambio de troquel
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-troq-same' },
    update: {},
    create: {
      id: 'setup-troq-same',
      machineType: 'troqueladora',
      name: 'Mismo troquel — regulado y aprobación',
      conditionAttribute: 'requiresResourceId',
      conditionOperator: 'SAME',
      setupMinutes: 15,
      priority: 10,
      isDefault: false,
    },
  })

  // TROQUELADO: troquel distinto → cambio + regulado + aprobación
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-troq-diff' },
    update: {},
    create: {
      id: 'setup-troq-diff',
      machineType: 'troqueladora',
      name: 'Cambio de troquel + regulado + aprobación',
      conditionAttribute: 'requiresResourceId',
      conditionOperator: 'DIFFERENT',
      setupMinutes: 50,
      priority: 5,
      isDefault: false,
    },
  })

  // TROQUELADO: default
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-troq-default' },
    update: {},
    create: {
      id: 'setup-troq-default',
      machineType: 'troqueladora',
      name: 'Setup inicial de troqueladora',
      conditionAttribute: null,
      conditionOperator: null,
      setupMinutes: 50,
      priority: 0,
      isDefault: true,
    },
  })

  // PEGADO: cambio de formato
  await db.machineSetupProfile.upsert({
    where: { id: 'setup-pegado-default' },
    update: {},
    create: {
      id: 'setup-pegado-default',
      machineType: 'pegadora',
      name: 'Cambio de formato Gaotian',
      conditionAttribute: null,
      conditionOperator: null,
      setupMinutes: 30,
      priority: 0,
      isDefault: true,
    },
  })

  // ── Definiciones de atributos de operación (pool genérico) ───────────────
  const attrDefs = [
    { key: 'colorGroup',  name: 'Grupo de colores',  description: 'Combinación de tintas usada en OFFSET. Determina si se requiere lavado de rodillos.' },
    { key: 'substrate',   name: 'Sustrato',           description: 'Tipo de cartulina o material base.' },
    { key: 'finishing',   name: 'Terminación',        description: 'Acabado superficial (brillo, mate, etc.).' },
    { key: 'format',      name: 'Formato',            description: 'Tamaño de pliego o formato de trabajo.' },
  ]

  for (const def of attrDefs) {
    await db.operationAttributeDef.upsert({
      where: { key: def.key },
      update: { name: def.name, description: def.description },
      create: def,
    })
  }

  // ── Feriados nacionales Argentina 2026 ────────────────────────────────────
  const feriados = [
    { date: new Date('2026-01-01'), name: 'Año Nuevo' },
    { date: new Date('2026-02-16'), name: 'Carnaval' },
    { date: new Date('2026-02-17'), name: 'Carnaval' },
    { date: new Date('2026-03-24'), name: 'Día Nac. de la Memoria' },
    { date: new Date('2026-04-02'), name: 'Día del Veterano' },
    { date: new Date('2026-04-03'), name: 'Viernes Santo' },
    { date: new Date('2026-05-01'), name: 'Día del Trabajador' },
    { date: new Date('2026-05-25'), name: 'Revolución de Mayo' },
    { date: new Date('2026-06-20'), name: 'Día de la Bandera' },
    { date: new Date('2026-07-09'), name: 'Día de la Independencia' },
    { date: new Date('2026-08-17'), name: 'San Martín' },
    { date: new Date('2026-10-12'), name: 'Día del Respeto a la Diversidad' },
    { date: new Date('2026-11-20'), name: 'Día de la Soberanía' },
    { date: new Date('2026-12-08'), name: 'Inmaculada Concepción' },
    { date: new Date('2026-12-25'), name: 'Navidad' },
  ]

  for (const f of feriados) {
    await db.holiday.upsert({
      where: { date: f.date },
      update: { name: f.name },
      create: f,
    })
  }

  // ── Orden de trabajo de ejemplo (imprenta real) ───────────────────────────
  const troquel3 = await db.physicalResource.findUniqueOrThrow({ where: { code: 'TROQUEL-3' } })

  await db.workOrder.upsert({
    where: { code: 'OT-IMP-2026-001' },
    update: {},
    create: {
      code: 'OT-IMP-2026-001',
      articleId: articuloCajaA.id,
      quantity: 5000,           // 5000 unidades
      priority: 5,
      notes: 'Pedido urgente — cliente XYZ. Color group: CMYK-A',
      operations: {
        create: [
          {
            sequence: 1,
            name: 'Impresión Offset',
            operationType: 'OFFSET',
            machineType: 'offset',
            stdTimePerUnit: 0.8,
            productionUnitId: unitTiraje.id,
            dependencyType: 'FULL',
            attributes: {
              create: [
                { key: 'colorGroup', value: 'CMYK-A' },
                { key: 'substrate',  value: 'cartulina-300g' },
              ],
            },
          },
          {
            sequence: 2,
            name: 'Barnizado',
            operationType: 'BARNIZADO',
            machineType: 'barniz',
            stdTimePerUnit: 0.6,        // 0.6 min/tiraje
            productionUnitId: unitTiraje.id,
            dependencyType: 'CONTINUOUS_FLOW',
          },
          {
            sequence: 3,
            name: 'Troquelado',
            operationType: 'TROQUELADO',
            machineType: 'troqueladora',
            stdTimePerUnit: 1.2,        // 1.2 min/tiraje
            productionUnitId: unitTiraje.id,
            requiresResourceId: troquel3.id,
            dependencyType: 'FULL',
          },
          {
            sequence: 4,
            name: 'Pegado',
            operationType: 'PEGADO',
            machineType: 'pegadora',
            stdTimePerUnit: 0.04,       // 0.04 min/unidad
            productionUnitId: unitUnidad.id,
            dependencyType: 'FULL',
          },
        ],
      },
    },
  })

  console.log('✅ Seed completado')
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect())
