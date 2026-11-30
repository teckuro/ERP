# Crear una empresa

Una empresa se crea con el script, no desde la pantalla Empresas: la base no tiene permiso de inserción (RLS) y faltaría su configuración. El script crea todo en **una transacción**: o queda completa y con administrador, o no se crea.

| Se crea | Contenido |
|---|---|
| Empresa | Datos del JSON, con RUT validado |
| Documento de liquidación | Configuración por defecto |
| Sucursal y departamento | Los del JSON, o Casa Matriz y Administración |
| Plantillas de nómina | MES, MES-ANT-15, QUIN y SEM |
| Perfiles de acceso | Los cuatro roles base |
| Administrador | Empresa, rol y perfil en `app_metadata` (SEC-07) |

Anticipos y nóminas extraordinarias parten desactivados (`feature_gates`).

## Pasos

1. **Invitar al administrador** en Supabase (Authentication → Users). El script no crea usuarios ni maneja contraseñas. Que no inicie sesión todavía.
2. **Preparar los datos:** copiar [empresa.ejemplo.json](../scripts/ejemplos/empresa.ejemplo.json) como `algo.empresa.json` (fuera de git). Obligatorios: `razonSocial`, `rut` y `administradorEmail`. `mutual.idOrganismo` es el id de `organismo_administrador_ley_16744`.
3. **Simular en dev:** `npm run empresa:crear -- dev algo.empresa.json`. Hace todo y lo revierte. El administrador debe existir también en dev.
4. **Crear:** agregar `--aplicar`. En producción, además, `ERP_CONFIRMO_PROD=si` y el OK explícito del dueño.
5. **Verificar:** `npm run empresa:verificar -- dev` (o `prod`, solo lectura).

El administrador entra después y crea al resto desde Administrador → Usuarios, que les asigna su empresa.

## Qué rechaza

- RUT inválido o ya registrado, o un campo desconocido en el JSON.
- Un administrador que no existe o que ya pertenece a otra empresa. Se acepta a quien no tiene empresa, y también al recién invitado (sin rol ni perfil, que nunca entró), porque la base le asigna sola la única empresa existente.

## Con más de una empresa

El trigger `tg_seed_id_empresa_jwt` asigna empresa a los usuarios nuevos **solo mientras exista una**. Desde la segunda, un usuario creado directo en el panel de Supabase queda sin empresa: hay que crearlo desde Administrador → Usuarios. `empresa:verificar` detecta esos casos y termina con error.
