# Crear una empresa

Una empresa se crea con el script, no desde la pantalla Empresas: la base no tiene permiso de inserción (RLS) y faltaría su configuración. El script crea todo en **una transacción**: o queda completa y con administrador, o no se crea.

| Se crea | Contenido |
|---|---|
| Empresa | Datos del JSON, con RUT validado |
| Documento de liquidación | Configuración por defecto |
| Sucursal y departamento | Los del JSON, o Casa Matriz y Administración |
| Plantillas de nómina | MES, MES-ANT-15, QUIN y SEM |
| Perfiles de acceso | Los cuatro roles base |
| Administrador | Su cuenta, si no existe, con empresa, rol y perfil en `app_metadata` (SEC-07) |

Anticipos y nóminas extraordinarias parten desactivados (`feature_gates`).

## Pasos

1. **Preparar los datos:** copiar [empresa.ejemplo.json](../scripts/ejemplos/empresa.ejemplo.json) como `algo.empresa.json` (fuera de git). Obligatorios: `razonSocial`, `rut` y `administradorEmail`. `mutual.idOrganismo` es el id de `organismo_administrador_ley_16744`.
2. **Simular en dev:** `npm run empresa:crear -- dev algo.empresa.json`. Hace todo y lo revierte.
3. **Crear:** agregar `--aplicar`. En producción, además, `ERP_CONFIRMO_PROD=si` y el OK explícito del dueño.
4. **Verificar:** `npm run empresa:verificar -- dev` (o `prod`, solo lectura).

La cuenta nueva nace con una clave aleatoria que nadie conoce: el administrador define la suya en **Recuperar contraseña**. Después crea al resto desde Administrador → Usuarios, que les asigna su empresa.

## Qué rechaza

- RUT inválido o ya registrado, o un campo desconocido en el JSON.
- Un correo que ya pertenece a otra empresa. Se acepta al recién invitado (sin rol ni perfil, que nunca entró), porque la base le asigna sola la única empresa existente.

## Ningún usuario sin empresa (EMP-01)

La base rechaza crear un usuario sin una empresa existente, quitársela, o eliminar una empresa con usuarios (`20261130120000_usuario_con_empresa_obligatoria.sql`).

Mientras exista una sola empresa, `tg_seed_id_empresa_jwt` la completa sola. Desde la segunda, crear un usuario directo en el panel de Supabase **falla** («Database error»): se crea desde Administrador → Usuarios.
