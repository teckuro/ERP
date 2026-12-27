# Guías del proyecto

Documentación técnica versionada del ERP de remuneraciones. Todo lo descrito aquí está verificado contra el código; las rutas son relativas a la raíz del repo salvo que digan `src/app/…` implícito (`core/`, `features/`, `shared/`).

## Arquitectura

| Guía | Contenido |
|------|-----------|
| [Vista general](arquitectura/vista-general.md) | Stack, estructura de carpetas, anatomía de un feature, módulos y rutas |
| [Capas y arranque](arquitectura/capas.md) | `main.ts`, cliente Supabase, capas page → container → service → repository, shell, servicios globales |
| [Dependencias entre módulos](arquitectura/dependencias.md) | Grafo de imports entre features y observaciones de acoplamiento |
| [Flujo de datos y seguridad](arquitectura/flujo-datos.md) | Lecturas, estado con signals, sesión, roles, permisos por módulo, RLS, Edge Functions |

## Desarrollo

| Guía | Contenido |
|------|-----------|
| [Consultas a Supabase](consultas-supabase.md) | Repository → service → container, errores, RLS y tests |
| [Patrones de código](patrones-codigo.md) | Dónde va cada cosa, reglas de Angular y TypeScript, escritura, pruebas |

## Diseño

| Guía | Contenido |
|------|-----------|
| [Reglas](diseno/reglas.md) | Reglas con código y nivel (bloquea, corregir, sugerida), cuáles son fijas y cuáles se pueden cuestionar, checklist y diferencias con la documentación local |
| [Tokens](diseno/tokens.md) | Color, tipografía, espacio, radio, foco, elevación, movimiento, breakpoints, capas, íconos |
| [Componentes](diseno/componentes.md) | Qué componente compartido usar, rutas vigentes, formularios y estados de un control |
| [Patrones de pantalla](diseno/patrones-pantalla.md) | Listado, ficha, proceso, configuración, exportación, resumen, diálogo |
| [Mejoras globales](diseno/mejoras-globales.md) | Incumplimientos actuales y cambios compartidos que necesitan aprobación |
| [UI UX Pro Max](diseno/ui-ux-pro-max.md) | Qué se adoptó, adaptó y descartó del catálogo, y por qué |

## Pendiente

Orden previsto para completar la documentación:

1. **UI compartida** (`shared/components/ui`): ficha completa por componente (hoy hay una guía de uso).
2. **Shell y core:** fichas de header, sidebar, guards y servicios globales.
3. **Backend:** repositorios por módulo, RPC, Edge Functions, migraciones.
4. **Features:** fichas de containers y componentes por módulo.
5. **Calidad:** duplicados, componentes sin documentar, candidatos a reutilización.
