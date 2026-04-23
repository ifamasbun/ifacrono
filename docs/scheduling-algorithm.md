# Algoritmo de Scheduling — ifacrono

Referencia técnica del motor de planificación.

---

## Flujo completo de `ScheduleWorkOrderUseCase.execute()`

```
WorkOrder (con operaciones ordenadas por sequence)
       │
       ▼ para cada operación
┌──────────────────────────────────────────────────────┐
│ 1. findBestAvailable(machineType, cursor)             │
│    → Máquina del tipo requerido con menor `freeAt`   │
│                                                      │
│ 2. calcDuration = stdTimePerUnit × qty / speedFactor │
│                                                      │
│ 3. findNextFreeSlot(machineId, resourceId, cursor)   │
│    → Loop greedy con máx. 500 iteraciones:           │
│      a. candidate = advanceToWorkingTime(cursor)     │
│      b. candidateEnd = addWorkMinutes(candidate, dur)│
│      c. ¿conflicto de máquina en [cand, candEnd)?   │
│         SÍ → cursor = endAt del conflicto, goto (a) │
│      d. ¿conflicto de recurso en [cand, candEnd)?   │
│         SÍ → cursor = endAt del conflicto, goto (a) │
│      e. Slot libre encontrado                        │
│                                                      │
│ 4. scheduleEntryRepo.create(slot)                    │
│ 5. cursor = slot.endAt  (operaciones son secuenciales│
└──────────────────────────────────────────────────────┘
       │
       ▼
workOrderRepo.updateStatus('SCHEDULED')
return { estimatedCompletion: cursor }
```

---

## CalendarService — Funciones clave

### `addWorkMinutes(from, minutes, calendar) → Date`

El corazón del sistema. Suma `minutes` minutos de tiempo TRABAJADO.

**Ejemplo:**
- `from = lunes 13:45` (15 min antes del fin del turno mañana 14:00)
- `minutes = 60`
- Resultado: `lunes 14:30` del turno tarde
  (15 min al final del turno mañana + 45 min al inicio del turno tarde, saltando la franja 14:00–14:00)

```
06:00 ──────────────── 12:00 [almuerzo] 12:30 ──── 13:45[START]──14:00
                                                              ↑15 min
14:00 ──────────── 14:45[END] ← 45 min restantes
```

### `advanceToWorkingTime(from, calendar) → Date`

Avanza `from` hasta el próximo instante trabajado. Si ya está en tiempo trabajado, retorna sin cambios.

**Casos manejados:**
1. Dentro de turno → retorna inmediatamente
2. En almuerzo → avanza a fin del almuerzo
3. Fuera del turno del día → avanza al inicio del próximo turno
4. Feriado → salta al día siguiente

### Turnos nocturnos (22:00–06:00)

`isOvernightShift(shift)` detecta que `endTime < startTime`.

`getWorkingPeriods(date, shift)` calcula el fin con `addDays(base, 1)`:
```
fecha base: lunes 22:00 → martes 06:00
```

`isWorkingTime(dt)` chequea DOS escenarios:
1. Turno que inicia en el día de `dt`
2. Turno nocturno que inició AYER y cuyo período de trabajo todavía no terminó

---

## Detección de conflictos en Postgres

### Fórmula de solapamiento de intervalos

Dos intervalos [A_start, A_end) y [B_start, B_end) se solapan si:
```
A_start < B_end  AND  A_end > B_start
```

Traducido a Prisma:
```typescript
where: {
  startAt: { lt: candidateEnd },  // A_start < B_end
  endAt:   { gt: candidate },     // A_end   > B_start
}
```

Esta es la query crítica que se ejecuta en cada iteración del scheduler.
El índice `(machineId, startAt, endAt)` la hace O(log n).

---

## Locks de recursos físicos (Redis)

### Ciclo de vida de un troquel durante una orden

```
SCHEDULED → [slot en Postgres con physicalResourceId]
     │
     ▼  operario confirma inicio
IN_PROGRESS → Redis: SET rlock:TROQ-001 {machineId,workOrderId} NX EX ttl
     │
     ▼  operario confirma fin
COMPLETED → Redis: DEL rlock:TROQ-001 (script Lua)
            Postgres: entry.status = COMPLETED
```

### Por qué Redis y no solo Postgres para runtime

Si dos máquinas intentan iniciar simultáneamente una operación con el mismo recurso:

| Solución | Atomicidad |
|----------|-----------|
| `UPDATE ... WHERE status='PLANNED'` | No atómica — posible race condition |
| Redis `SET NX EX` | Atómico — solo uno gana |

### TTL del lock
```
ttl = (durationMinutes × 60) + 3600 segundos de buffer
```
El buffer de 1h evita que un lock expire justo antes de que termine la operación.
Si el proceso API muere durante una operación, el lock expira automáticamente después del buffer.
