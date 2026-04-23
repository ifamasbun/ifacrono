# Architecture Decision Records — ifacrono

Historial de decisiones de arquitectura. Cada ADR explica qué se decidió, por qué y las alternativas descartadas.

---

## ADR-001: Monorepo con pnpm workspaces

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
Proyecto estructurado como monorepo con tres paquetes: `apps/api`, `apps/web`, `packages/shared-types`.

### Por qué
- `shared-types` permite compartir DTOs entre backend y frontend sin duplicar código.
- Un solo `pnpm install` en root configura todo el entorno.
- Compatible con vibe coding: la IA puede leer todo el proyecto en un contexto único.

### Alternativas descartadas
- Repos separados: introduce overhead de publicación de paquetes y versioning.
- Turborepo: agrega complejidad sin beneficio real en este tamaño de proyecto.

---

## ADR-002: Arquitectura Hexagonal con separación domain/application/infrastructure

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
Cada módulo del backend sigue la estructura:
- `domain/` — tipos puros, interfaces de repositorio, lógica de negocio sin dependencias externas.
- `application/` — casos de uso que orquestan el dominio.
- `infrastructure/` — implementaciones concretas (Prisma, Redis).
- `presentation/` — routers tRPC.

### Por qué
- **Testabilidad**: los casos de uso pueden testearse con repos mock sin levantar DB.
- **Vibe coding**: la IA puede modificar un use case sin tocar la infraestructura, y viceversa.
- **Mantenibilidad**: cambiar de Redis a otra solución de locks solo requiere modificar `infrastructure/cache/`.

### Alternativas descartadas
- MVC clásico: mezcla lógica de negocio con acceso a datos, difícil de testear.
- CQRS completo: overkill para el volumen actual de operaciones.

---

## ADR-003: PostgreSQL como base de datos principal

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
PostgreSQL para todos los datos persistentes. ORM: Prisma.

### Por qué
- El algoritmo de scheduling requiere queries complejas con rangos de fechas y JOINs.
- Los índices compuestos en `(machineId, startAt, endAt)` y `(physicalResourceId, startAt, endAt)` hacen eficiente la detección de conflictos.
- Prisma genera tipos TypeScript automáticamente del schema — ideal para vibe coding.

### Índices críticos
```sql
-- Detección de conflictos de máquina (usado en cada iteración del scheduler)
CREATE INDEX ON "ScheduleEntry"("machineId", "startAt", "endAt");

-- Detección de conflictos de recurso físico
CREATE INDEX ON "ScheduleEntry"("physicalResourceId", "startAt", "endAt");
```

### Alternativas descartadas
- MongoDB: queries de rango de fechas son más difíciles de optimizar.
- SQLite: no soporta conexiones concurrentes en producción.

---

## ADR-004: Redis para locks de recursos físicos (operación en tiempo real)

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
Redis con `SET NX EX` para bloqueos de recursos físicos durante la ejecución real de operaciones. PostgreSQL para las reservas futuras del schedule.

### Separación clara de responsabilidades
| Necesidad | Solución |
|-----------|---------|
| Reservas futuras (scheduling) | `ScheduleEntry.physicalResourceId` en PostgreSQL |
| Lock en tiempo real (operación activa) | Redis `SET NX EX` |

### Por qué Redis para runtime
- `SET NX EX` es atómico: no hay race condition entre dos máquinas intentando tomar el mismo recurso simultáneamente.
- El script Lua de release garantiza que solo el dueño puede liberar el lock.
- TTL automático evita locks huérfanos si una máquina falla.

### Por qué NO Redis para scheduling
- El scheduler lee conflictos futuros que pueden estar a días/semanas de distancia.
- Redis no tiene queries de rango de fechas eficientes.
- PostgreSQL ya tiene los datos: reutilizarlos es más simple.

---

## ADR-005: tRPC para la API

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
tRPC v11 con Express adapter en el servidor, `@trpc/react-query` en el cliente.

### Por qué
- **Tipado end-to-end automático**: cambiar el tipo de retorno de un use case actualiza el tipo en el frontend sin escribir nada adicional.
- **Vibe coding**: la IA puede leer el router completo y saber exactamente qué endpoints existen y con qué tipos.
- No requiere escribir ni mantener archivos OpenAPI/Swagger.

### Alternativas descartadas
- REST + OpenAPI: requiere codegen y sincronización manual de tipos.
- GraphQL: overhead de schema definition language para este caso.

---

## ADR-006: CalendarService como funciones puras

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
`addWorkMinutes`, `advanceToWorkingTime` y `calcWorkMinutesBetween` son funciones puras que reciben un `WorkCalendar` por parámetro.

### Por qué
- **Testabilidad**: se pueden testear con fechas y calendarios arbitrarios sin mocks.
- El calendario se carga una vez desde la DB y se cachea en memoria (`calendar.loader.ts`).
- Separación total entre lógica temporal y acceso a datos.

### Manejo de turnos nocturnos (cruzan medianoche)
Cuando `endTime < startTime` (ej: 22:00–06:00), la función `isOvernightShift()` detecta el cruce. `getWorkingPeriods()` calcula el fin en el día siguiente con `addDays(base, 1)`. `isWorkingTime()` chequea tanto el turno del día actual como el turno nocturno iniciado el día anterior.

---

## ADR-007: Algoritmo de scheduling por iteración (greedy)

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
`ScheduleWorkOrderUseCase.findNextFreeSlot()` usa un loop greedy: propone un slot, chequea conflictos en DB, avanza el cursor si hay conflicto, repite hasta encontrar un slot libre.

### Por qué
- Simple de implementar, entender y modificar con IA.
- Para el volumen esperado (decenas de máquinas, cientos de OTs), el número de iteraciones es bajo.
- El índice compuesto en `(machineId, startAt, endAt)` hace que cada query sea O(log n).

### Limitaciones conocidas
- No es globalmente óptimo (no usa backtracking ni CP-SAT).
- Para prioridades extremadamente altas podría necesitar re-scheduling de OTs existentes (feature futura).

### Cota práctica
`MAX_SLOT_SEARCH = 500` iteraciones. Para una máquina con 500 entradas planificadas, el peor caso es O(500 queries). Aceptable.

---

## ADR-008: Cache del WorkCalendar en memoria del proceso API

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
`calendar.loader.ts` cachea el `WorkCalendar` en memoria del proceso Node. Se invalida reiniciando el proceso o llamando `invalidateCalendarCache()`.

### Por qué
- Los turnos y feriados cambian muy raramente (a lo sumo semanalmente).
- Evita una query a Postgres en cada llamada al scheduler.
- Si se escala a múltiples instancias del API, agregar un endpoint `POST /admin/calendar/reload` que llame `invalidateCalendarCache()` en cada instancia.

---

## ADR-009: gantt-task-react para el frontend

**Estado:** Aceptado  
**Fecha:** 2026-04-22

### Decisión
Librería `gantt-task-react` (MIT) para el diagrama de Gantt en React.

### Por qué
- MIT license, sin restricciones comerciales.
- API React-nativa con tipado TypeScript.
- Soporta ViewMode Hour/Day/Week, tooltips customizables y dependencias entre tareas.

### Limitaciones conocidas
- No soporta nativo "horas no trabajadas" como zonas grises en la barra de tiempo.
- Las fechas de inicio/fin ya reflejan tiempo trabajado real (calculado por `addWorkMinutes`), así que las barras son correctas aunque la escala de tiempo muestre horas fuera de turno.
- Mejora futura: migrar a DHTMLX Gantt Pro si se necesita visualización de turnos en la escala.
