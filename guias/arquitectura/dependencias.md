# Dependencias entre módulos

Grafo obtenido de los `import` relativos de los archivos `.ts` (sin specs) de `src/app/`.
El número entre paréntesis es la cantidad de sentencias `import` de un área hacia otra.
Abreviaturas: `shared/ui` = `src/app/shared/components/ui`; `shared/documento-liquidacion-sheet` = `src/app/shared/components/documento-liquidacion-sheet`.

## Grafo entre features

```mermaid
flowchart LR
  NM[nomina-mensual]
  NV2[nomina-mensual-v2]
  EMP[empleados]
  HD[haberes-descuentos]
  MV[movimientos-variables]
  PG[parametros-generales]
  LIQ[liquidaciones-oficiales]
  PRE[previred]
  LRE[lre]
  RS[remuneraciones-salidas]
  LM[licencias-medicas]
  EMPR[empresas]
  RES[resumen]

  NV2 -- 58 --> NM
  NM -- 7 --> NV2
  NM -- 20 --> HD
  NM --> EMP
  NM --> PG
  NM --> MV
  NV2 --> PG
  NV2 --> HD
  LIQ -- 23 --> NM
  LIQ --> NV2
  LIQ --> PRE
  PRE -- 10 --> NM
  PRE --> LIQ
  PRE --> RS
  LRE --> NM
  LRE --> RS
  LRE --> LIQ
  RS --> NM
  MV --> HD
  MV --> EMP
  HD --> EMP
  LM --> NM
  LM --> EMP
  EMPR --> EMP
  RES --> NM
  RES --> EMP
  RES --> LM
```

## Tabla completa

| Área | Depende de |
|------|-----------|
| `features/nomina-mensual` | core (40), shared/ui (38), haberes-descuentos (20), empleados (9), parametros-generales (9), nomina-mensual-v2 (7), movimientos-variables (5), layout (3), lre (1), liquidaciones-oficiales (1) |
| `features/nomina-mensual-v2` | nomina-mensual (58), shared/ui (29), core (23), parametros-generales (6), haberes-descuentos (4), documento-liquidacion-sheet (3), layout (3), liquidaciones-oficiales (2) |
| `features/liquidaciones-oficiales` | nomina-mensual (23), shared/ui (12), core (9), documento-liquidacion-sheet (4), nomina-mensual-v2 (2), parametros-generales (2), empleados (2), previred (2), remuneraciones-salidas (1), layout (1) |
| `features/previred` | nomina-mensual (10), shared/ui (8), core (8), liquidaciones-oficiales (5), remuneraciones-salidas (3), layout (1) |
| `features/lre` | core (8), nomina-mensual (6), shared/ui (5), remuneraciones-salidas (3), liquidaciones-oficiales (2), layout (1) |
| `features/remuneraciones-salidas` | nomina-mensual (5), shared/ui (2), liquidaciones-oficiales (1), core (1) |
| `features/resumen` | nomina-mensual (7), empleados (3), licencias-medicas (3), core (2), layout (2), parametros-generales (2), shared/ui (2) |
| `features/licencias-medicas` | shared/ui (5), core (5), empleados (2), layout (2), nomina-mensual (2) |
| `features/movimientos-variables` | core (6), shared/ui (5), haberes-descuentos (5), empleados (4) |
| `features/haberes-descuentos` | shared/ui (13), core (7), empleados (3), layout (1) |
| `features/empresas` | shared/ui (6), core (6), layout (4), empleados (4) |
| `features/empleados` | shared/ui (28), core (11), layout (1) |
| `features/parametros-generales` | shared/ui (20), core (6), layout (2), nomina-mensual (1) |
| `features/administracion` | core (13), shared/ui (5), layout (2), documento-liquidacion-sheet (1) |
| `features/asistente-preguntor` | shared/ui (2), core (1), layout (1) |
| `shared/documento-liquidacion-sheet` | empleados (3), nomina-mensual (3), liquidaciones-oficiales (1), parametros-generales (1), administracion (1) |
| `shared/ui` | core (1) |
| `layout` | core (9), config (1) |
| `core` | config (2) |

## Lectura

- **Base del dominio:** `empleados` no depende de ningún otro feature; casi todos dependen de él.
- **Núcleo de nómina:** `nomina-mensual` es el centro del grafo. Previred, LRE, liquidaciones, licencias y resumen leen sus modelos y servicios.
- **`parametros-generales`** y **`haberes-descuentos`** son proveedores de catálogo para la nómina.

## Observaciones (sin cambios aplicados)

| # | Observación | Impacto |
|---|------------|---------|
| D-1 | Ciclo `nomina-mensual` ⇄ `nomina-mensual-v2` (58 imports en un sentido, 7 en el otro). | Ninguno de los dos se puede leer o mover de forma aislada. |
| D-2 | Ciclos `previred` ⇄ `liquidaciones-oficiales` y `nomina-mensual` ⇄ `parametros-generales` / `lre` / `liquidaciones-oficiales` (1-2 imports en el sentido inverso). | Acoplamientos puntuales; candidatos a mover a un área común. |
| D-3 | `shared/documento-liquidacion-sheet` importa de 5 features. | No es un componente "shared" puro: depende del dominio. |
| D-4 | `app.config.ts` importa íconos de `features/nomina-mensual` (`ADMIN_NOMINAS_LUCIDE_ICONS`). | El registro global de íconos depende de un feature. |

Para regenerar la tabla, recorrer `src/app` y agrupar los `import` relativos por carpeta de primer nivel (y por feature dentro de `features/`).
