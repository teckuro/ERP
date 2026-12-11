# Política de seguridad

Este ERP procesa datos personales y de remuneraciones de trabajadores (RUT, sueldos, cotizaciones, licencias médicas). Los reportes de seguridad se tratan en privado.

## Cómo reportar una vulnerabilidad

**No abra un issue público.** Use el reporte privado de GitHub:

1. Pestaña **Security** del repositorio → **Report a vulnerability**
   (https://github.com/teckuro/ERP/security/advisories/new).
2. Describa qué encontró, cómo reproducirlo y qué datos o permisos quedan expuestos.

El reporte llega solo al responsable del repositorio.

## Qué incluir y qué no

- Incluya pasos, URL o pantalla afectada, rol del usuario y el resultado esperado frente al obtenido.
- **No incluya datos personales reales** (RUT, nombres, sueldos) ni credenciales. Si hace falta un ejemplo, use datos ficticios.
- No pruebe contra producción. Si necesita un ambiente, pídalo en el mismo reporte.

## Alcance

- La aplicación desplegada desde `main` (producción) y desde `develop` (preview de pruebas).
- La base de datos y las Edge Functions de `supabase/`.

## Si un secreto quedó expuesto

Si encuentra una clave o contraseña en el código, en un commit o en un log, repórtelo por el mismo canal y no la copie a ningún otro lugar. Se revoca y se rota antes de corregir el historial.
