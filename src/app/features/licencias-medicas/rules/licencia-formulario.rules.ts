import type { GuardarLicenciaMedicaInput, LicenciaMedica } from '../models/licencia-medica.model';
import type { FormularioLicencia } from '../models/licencia-vista.model';
import { calcularDiasLicenciaInclusive } from './licencia-medica-novedades.rules';

export type ErroresLicencia = Partial<Record<keyof FormularioLicencia, string>>;

const FOLIO_MAXIMO = 40;
/** Más de un año seguido es un error al escribir la fecha: las licencias largas se renuevan. */
const DIAS_MAXIMOS = 366;

export function formularioDesdeLicencia(licencia: LicenciaMedica | null): FormularioLicencia {
  return {
    idPersona: licencia?.idPersona ?? null,
    tipo: licencia?.tipo ?? '',
    folio: licencia?.folio ?? '',
    desde: licencia?.fechaInicio ?? '',
    hasta: licencia?.fechaTermino ?? '',
    subsidio: licencia?.montoSubsidio == null ? '' : String(licencia.montoSubsidio),
    nota: licencia?.observacion ?? '',
  };
}

export function datosDesdeFormulario(
  formulario: FormularioLicencia,
  licencia: LicenciaMedica | null,
  idContrato: number | null,
): GuardarLicenciaMedicaInput {
  return {
    idLicencia: licencia?.idLicencia ?? null,
    idPersona: formulario.idPersona,
    idContrato,
    folio: formulario.folio.trim(),
    tipo: formulario.tipo || null,
    fechaInicio: formulario.desde || null,
    fechaTermino: formulario.hasta || null,
    dias: calcularDiasLicenciaInclusive(formulario.desde, formulario.hasta),
    montoSubsidio: formulario.subsidio ? Number(formulario.subsidio) : null,
    observacion: formulario.nota.trim(),
  };
}

/** Lo que impide vincularla a la nómina, por campo. */
export function validarLicencia(
  formulario: FormularioLicencia,
  licencias: readonly LicenciaMedica[],
  idLicencia: number | null,
): ErroresLicencia {
  const errores = validarParaGuardar(formulario, licencias, idLicencia);
  if (formulario.idPersona === null) errores.idPersona = 'Elija a la persona.';
  if (!formulario.tipo) errores.tipo = 'Elija el tipo.';
  if (!formulario.folio.trim()) errores.folio = 'Escriba el folio.';
  if (!formulario.desde) errores.desde = 'Indique la fecha.';
  if (!formulario.hasta) errores.hasta = 'Indique la fecha.';
  return errores;
}

/** Se puede guardar a medias, pero con lo mínimo para reconocerla y sin datos imposibles. */
export function validarParaGuardar(
  formulario: FormularioLicencia,
  licencias: readonly LicenciaMedica[],
  idLicencia: number | null,
): ErroresLicencia {
  const { desde, hasta } = formulario;
  const folio = formulario.folio.trim();
  const errores: ErroresLicencia = {};
  if (!folio && formulario.idPersona === null) {
    errores.idPersona = 'Elija a la persona o escriba el folio.';
  }
  if (folio.length > FOLIO_MAXIMO) {
    errores.folio = `El folio tiene hasta ${FOLIO_MAXIMO} caracteres.`;
  } else if (folio && licencias.some((otra) => esElMismoFolio(otra, folio, idLicencia))) {
    errores.folio = 'Ya hay una licencia con este folio.';
  }
  if (desde && hasta && hasta < desde) {
    errores.hasta = 'Debe ser igual o posterior al inicio.';
  } else if ((calcularDiasLicenciaInclusive(desde, hasta) ?? 0) > DIAS_MAXIMOS) {
    errores.hasta = 'Son más de 12 meses. Revise las fechas.';
  }
  return errores;
}

function esElMismoFolio(otra: LicenciaMedica, folio: string, idLicencia: number | null): boolean {
  return (
    otra.idLicencia !== idLicencia &&
    otra.estado !== 'rechazada' &&
    otra.folio?.trim().toLowerCase() === folio.toLowerCase()
  );
}

/** Otra licencia de la misma persona, ya en la nómina, que descuenta alguno de esos días. */
export function licenciaQueSeCruza(
  formulario: FormularioLicencia,
  licencias: readonly LicenciaMedica[],
  idLicencia: number | null,
): LicenciaMedica | null {
  const { idPersona, desde, hasta } = formulario;
  if (idPersona === null || !desde || !hasta) return null;
  return (
    licencias.find(
      (otra) =>
        otra.idLicencia !== idLicencia &&
        otra.idPersona === idPersona &&
        otra.estado === 'vinculada_nomina' &&
        !!otra.fechaInicio &&
        !!otra.fechaTermino &&
        otra.fechaInicio <= hasta &&
        desde <= otra.fechaTermino,
    ) ?? null
  );
}
