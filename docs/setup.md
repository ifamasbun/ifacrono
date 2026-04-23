# Guía de Setup — ifacrono

## Prerequisitos

- Node.js 22+
- pnpm 9+ (`npm install -g pnpm`)
- Docker Desktop

> **Windows:** Si pnpm no se reconoce después de instalar, abrir una nueva terminal o
> agregar `%APPDATA%\npm` al PATH del sistema.

> **Puerto 5432 ocupado:** Si hay una instalación local de PostgreSQL, Docker usa el
> puerto **5433** para evitar conflictos. La `DATABASE_URL` ya apunta a `localhost:5433`.

## Primera vez

```bash
# 1. Instalar dependencias
pnpm install

# 2. Levantar Postgres y Redis
docker compose up -d

# 3. Copiar variables de entorno
cp .env.example .env

# 4. Crear tablas y generar Prisma client
pnpm db:migrate

# 5. Cargar datos iniciales (máquinas, troqueles, feriados, OT de ejemplo)
pnpm db:seed

# 6. Levantar API y Web en paralelo
pnpm dev
```

- API: http://localhost:3001
- Web: http://localhost:5173
- pgAdmin: http://localhost:5050
- Prisma Studio: `pnpm db:studio`

---

## Credenciales de servicios

| Servicio | URL | Usuario | Contraseña |
|---------|-----|---------|-----------|
| PostgreSQL | `localhost:5433` | `ifacrono` | `ifacrono_dev` |
| pgAdmin | http://localhost:5050 | `admin@ifacrono.com` | `admin` |
| Redis | `localhost:6379` | — | — |

> El servidor Postgres ya aparece pre-configurado en pgAdmin como **"ifacrono (local)"**
> sin necesidad de registrarlo manualmente. La contraseña está guardada en `pgadmin/pgpass`.

---

## Variables de entorno

| Variable | Default | Descripción |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql://ifacrono:ifacrono_dev@localhost:5432/ifacrono` | Conexión a Postgres |
| `REDIS_URL` | `redis://localhost:6379` | Conexión a Redis |
| `API_PORT` | `3001` | Puerto del servidor Express |
| `CORS_ORIGINS` | `http://localhost:5173` | Orígenes permitidos (separados por coma) |

---

## Comandos útiles

```bash
# Ver el estado de la base de datos
pnpm db:studio

# Reset completo de la DB (borra y re-migra)
pnpm db:reset

# Ver logs de Postgres
docker compose logs postgres -f

# Ver locks activos en Redis
docker compose exec redis redis-cli keys "rlock:*"

# Inspeccionar un lock específico
docker compose exec redis redis-cli get "rlock:TROQ-001"
```

---

## Flujo de uso básico

1. Crear una OT desde la pestaña **Nueva OT** del frontend.
2. En **Órdenes**, hacer click en **Programar** → el scheduler asigna máquinas y genera las entradas de schedule.
3. En **Diagrama Gantt** ver el resultado con fechas exactas.
4. Cuando la operación inicia físicamente, llamar `resources.startOperation` para adquirir el lock de Redis.
5. Al finalizar, llamar `resources.completeOperation` para liberar el lock.

---

## Estructura de directorios

```
ifacrono/
├── apps/
│   ├── api/src/
│   │   ├── domain/          ← Lógica pura, interfaces, tipos
│   │   ├── application/     ← Casos de uso
│   │   ├── infrastructure/  ← Prisma, Redis
│   │   └── presentation/    ← tRPC routers
│   └── web/src/
│       ├── features/gantt/
│       ├── features/work-orders/
│       └── lib/trpc.ts
├── packages/shared-types/   ← DTOs compartidos API ↔ Web
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
└── docs/                    ← ADRs y documentación técnica
```
