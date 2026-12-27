import type { PermisosPorModulo } from '../../../core/auth/erp-permisos-modulos.rules';
import type { IdReporte, ReporteCatalogo } from '../models/reportes.model';

const REPORTES: readonly ReporteCatalogo[] = [
  {
    id: 'costo-departamento',
    nombre: 'Costo por centro de costo',
    descripcion: 'Cuánto cuesta cada centro, con los aportes de la empresa',
    mensual: true,
  },
  {
    id: 'remuneraciones',
    nombre: 'Remuneraciones por trabajador',
    descripcion: 'Haberes, descuentos, aportes y líquido de cada persona',
    mensual: true,
  },
  {
    id: 'cambios',
    nombre: 'Cambios respecto del mes anterior',
    descripcion: 'A quién le subió o bajó el líquido, y cuánto',
    mensual: true,
  },
  {
    id: 'vacaciones',
    nombre: 'Vacaciones por pagar',
    descripcion: 'Días pendientes y su valor, para la provisión contable',
    mensual: false,
  },
  {
    id: 'ausencias',
    nombre: 'Ausencias',
    descripcion: 'Licencias médicas y vacaciones registradas',
    mensual: false,
  },
];

function puedeVer(id: IdReporte, permisos: PermisosPorModulo): boolean {
  const { empleados, licencias, liquidaciones } = permisos;
  // El centro de costo sale de la ficha y la valorización usa el sueldo: piden ver empleados.
  if (id === 'vacaciones' || id === 'costo-departamento') {
    return empleados.ver && liquidaciones.ver;
  }
  if (id === 'ausencias') return empleados.ver || licencias.ver;
  return liquidaciones.ver;
}

export function reportesVisibles(permisos: PermisosPorModulo): ReporteCatalogo[] {
  return REPORTES.filter((reporte) => puedeVer(reporte.id, permisos)).map((reporte) =>
    reporte.id === 'ausencias' && !permisos.licencias.ver
      ? { ...reporte, descripcion: 'Vacaciones registradas' }
      : reporte,
  );
}
