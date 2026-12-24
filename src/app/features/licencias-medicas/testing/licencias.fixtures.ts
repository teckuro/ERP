import type { LicenciaMedica } from '../models/licencia-medica.model';

/** Datos ficticios para los specs de Licencias. */
export function licenciaFicticia(datos: Partial<LicenciaMedica> = {}): LicenciaMedica {
  return {
    idLicencia: 1,
    idEmpresa: 1,
    idPersona: 1,
    idContrato: 10,
    folio: '3-1000001',
    tipo: 'comun',
    fechaInicio: '2026-12-04',
    fechaTermino: '2026-12-15',
    dias: 12,
    estado: 'pendiente_revision',
    montoSubsidio: null,
    observacion: null,
    origen: 'manual',
    idIngreso: null,
    fechaCreacion: '2026-12-04T12:00:00Z',
    nombreTrabajador: 'Ana Prueba Rojas',
    rutTrabajador: '11.111.111-1',
    ...datos,
  };
}
