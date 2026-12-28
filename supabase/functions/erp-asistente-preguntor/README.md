# Asistente preguntor (Edge Function)

Código fuente desplegado en Supabase como **`super-service`**. El ERP llama vía `functions.invoke` con `{ "pregunta": "..." }`.

## Dashboard

1. **Secrets:** `NVIDIA_API_KEY`, `NVIDIA_MODEL` (`qwen/qwen3.5-122b-a10b`).
2. **`ERP_ALLOWED_ORIGIN`** (obligatorio en producción, SEC-05/SEC-06): orígenes del ERP separados por coma. Un origen ajeno recibe 403. `localhost` solo se acepta con `ERP_AMBIENTE=dev`, que se define únicamente en staging.
3. **Permiso y límite (ASIS-01):** `asistente_consumir_consulta()` revisa el permiso «asistente» del perfil y cuenta 10 consultas por minuto y usuario en `asistente_uso`. Requiere la migración `20261216120000`: sin ella responde 503.
4. **Publicar:** `supabase functions deploy super-service`. Toma el código de esta carpeta (`supabase/config.toml`). No publicar `erp-asistente-preguntor`: sería una segunda copia que nadie usa.
5. No usar `jsr:@supabase/server` en el editor (provoca 500).

## Local

```powershell
.\scripts\supabase-deploy-asistente.ps1
```

Genera `supabase/.env` desde `Python/.env` y sube secrets si hay Supabase CLI.

## ERP

`public/app-config.json`:

```json
"asistentePreguntorFunction": "super-service"
```

Ruta: `/preguntor`.
