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

Anticipos y nóminas extraordinarias parten desactivados (`feature_gates`). Si la empresa tiene plan, manda el plan.

## Pasos

1. **Preparar los datos:** copiar [empresa.ejemplo.json](../scripts/ejemplos/empresa.ejemplo.json) como `algo.empresa.json` (fuera de git). Obligatorios: `razonSocial`, `rut` y `administradorEmail`. `mutual.idOrganismo` es el id de `organismo_administrador_ley_16744`.
2. **Simular en dev:** `npm run empresa:crear -- dev algo.empresa.json`. Hace todo y lo revierte.
3. **Crear:** agregar `--aplicar`. En producción, además, `ERP_CONFIRMO_PROD=si` y el OK explícito del dueño.
4. **Verificar:** `npm run empresa:verificar -- dev` (o `prod`, solo lectura).

La cuenta nueva nace con una clave aleatoria que nadie conoce: el administrador define la suya en **Recuperar contraseña**. Después crea al resto desde Administrador → Usuarios, que les asigna su empresa.

## Dueño del ERP (EMP-02)

La pantalla Empresas y los cambios a empresa, sucursales y departamentos son solo del dueño del ERP. Ningún nivel de acceso ni perfil los da. La cuenta se marca una vez, desde la base (en producción, con el OK explícito del dueño), y la persona vuelve a ingresar:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"dueno_erp": true}' where id = '…';
```

Si a un cliente le falta la mutual o la comuna, la pantalla le pide avisar al administrador del ERP.

## Plan contratado (PLAN-01)

El dueño del ERP lo elige en Empresas, en la pestaña Datos. Una empresa nueva parte sin plan y usa todo. Cada plan suma al anterior:

| Plan | Qué trae |
|---|---|
| Esencial | Todo lo que pide la ley: nómina, liquidaciones, declaraciones, vacaciones, licencias a mano, contratos y finiquitos |
| Completo | Pagos con archivo para el banco, reportes, certificados, documentos del trabajador y plantillas de contrato propias |
| Avanzado | Asistente, licencias por correo, nóminas quincenales, semanales y extraordinarias, perfiles a medida e historial de cambios |

El reparto está en dos lados que se cambian juntos: `core/plan-empresa/plan-empresa.rules.ts` y `plan_empresa_incluye()` en la base. Bajar de plan no borra datos: solo impide crear lo nuevo.

## Qué rechaza

- RUT inválido o ya registrado, o un campo desconocido en el JSON.
- Un correo que ya pertenece a otra empresa. Se acepta al recién invitado (sin rol ni perfil, que nunca entró), porque la base le asigna sola la única empresa existente.

## Ningún usuario sin empresa (EMP-01)

La base rechaza crear un usuario sin una empresa existente, quitársela, o eliminar una empresa con usuarios (`20261130120000_usuario_con_empresa_obligatoria.sql`).

Mientras exista una sola empresa, `tg_seed_id_empresa_jwt` la completa sola. Desde la segunda, crear un usuario directo en el panel de Supabase **falla** («Database error»): se crea desde Administrador → Usuarios.
