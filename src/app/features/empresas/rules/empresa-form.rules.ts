import { parseRut } from '../../empleados/utils/empleado-rut';
import type {
  EmpresaFormPayload,
  EmpresaFormValidation,
  FaltanteEmpresa,
} from '../models/empresa.model';
import { comunaReconocida } from './empresa-ubicacion.rules';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Dígito verificador (módulo 11) del cuerpo de un RUT. */
export function digitoVerificadorRut(cuerpo: string): string {
  let suma = 0;
  let factor = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  return resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);
}

/** RUT con o sin puntos y guion; null si el formato o el dígito verificador no calzan. */
export function leerRutValido(valor: string | null | undefined): { rut: string; dv: string } | null {
  try {
    const partes = parseRut(valor ?? '');
    return digitoVerificadorRut(partes.rut) === partes.dv ? partes : null;
  } catch {
    return null;
  }
}

/**
 * Lo que falta en la ficha. Todo empleador cotiza el seguro de accidentes del trabajo
 * (Ley 16.744); sin mutual, lo administra el ISL. Por eso la mutual nunca es opcional.
 */
export function faltantesEmpresa(
  datos: Pick<
    EmpresaFormPayload,
    | 'comuna'
    | 'aplicaMutual'
    | 'idOrganismoMutual'
    | 'tasaAdicionalDiferenciada'
    | 'direccionLinea1'
    | 'giro'
    | 'representanteLegalNombre'
    | 'representanteLegalRut'
  >,
): FaltanteEmpresa[] {
  const faltan: FaltanteEmpresa[] = [];
  if (!comunaReconocida(datos.comuna)) faltan.push('comuna');
  if (!datos.aplicaMutual || !datos.idOrganismoMutual) faltan.push('mutual');
  if (!datos.aplicaMutual || datos.tasaAdicionalDiferenciada === null) faltan.push('tasa');
  if (!datos.direccionLinea1?.trim()) faltan.push('direccion');
  if (!datos.giro?.trim()) faltan.push('giro');
  if (!datos.representanteLegalNombre?.trim()) faltan.push('representante');
  if (!datos.representanteLegalRut?.trim()) faltan.push('rutRepresentante');
  return faltan;
}

export function validarEmpresaForm(
  payload: EmpresaFormPayload,
  rutCompleto: string,
  rutRepresentante = '',
): EmpresaFormValidation {
  const errores: string[] = [];
  const erroresCampo: EmpresaFormValidation['erroresCampo'] = {};
  const agregar = (campo: keyof EmpresaFormValidation['erroresCampo'], mensaje: string, corto: string) => {
    errores.push(mensaje);
    erroresCampo[campo] = corto;
  };

  if (!payload.razonSocial?.trim()) {
    agregar('razonSocial', 'Indique la razón social.', 'Indique la razón social.');
  }

  // El RUT de la empresa se fija al crearla (script) y en la ficha es de solo lectura: basta el formato.
  try {
    parseRut(rutCompleto);
  } catch {
    agregar('rutCompleto', 'Revise el RUT de la empresa.', 'RUT inválido.');
  }

  if (rutRepresentante.trim() && !leerRutValido(rutRepresentante)) {
    agregar('rutRepresentante', 'Revise el RUT del representante legal.', 'RUT inválido. Revise el dígito verificador.');
  }

  for (const campo of ['emailContacto', 'representanteLegalEmail'] as const) {
    const email = payload[campo]?.trim();
    if (email && !EMAIL_RE.test(email)) {
      agregar(
        campo,
        campo === 'emailContacto' ? 'Revise el correo de la empresa.' : 'Revise el correo del representante legal.',
        'Correo inválido.',
      );
    }
  }

  const comuna = payload.comuna?.trim();
  if (comuna && !comunaReconocida(comuna)) {
    agregar('comuna', `La comuna «${comuna}» no se reconoce.`, 'Elija la comuna de la lista.');
  }

  if (payload.aplicaMutual) {
    if (!payload.idOrganismoMutual) {
      agregar('idOrganismoMutual', 'Seleccione el organismo mutual.', 'Seleccione el organismo.');
    }
    if (payload.vigenciaInicio && payload.vigenciaFin && payload.vigenciaFin < payload.vigenciaInicio) {
      agregar('vigenciaFin', 'La vigencia de la mutual no puede terminar antes de iniciar.', 'Termina antes de iniciar.');
    }
    if (payload.tasaAdicionalDiferenciada != null && payload.tasaAdicionalDiferenciada < 0) {
      agregar('tasaAdicionalDiferenciada', 'La tasa adicional no puede ser negativa.', 'No puede ser negativa.');
    }
  }

  return {
    valido: errores.length === 0,
    errores,
    erroresCampo,
  };
}

export function mapDetalleToFormPayload(
  detalle: Omit<import('../models/empresa.model').EmpresaDetalle, 'idEmpresa'>,
): EmpresaFormPayload {
  return {
    rut: detalle.rut,
    dv: detalle.dv,
    razonSocial: detalle.razonSocial,
    nombreFantasia: detalle.nombreFantasia,
    giro: detalle.giro,
    actividadEconomica: detalle.actividadEconomica,
    representanteLegalNombre: detalle.representanteLegalNombre,
    representanteLegalRut: detalle.representanteLegalRut,
    representanteLegalDv: detalle.representanteLegalDv,
    representanteLegalEmail: detalle.representanteLegalEmail,
    representanteLegalTelefono: detalle.representanteLegalTelefono,
    emailContacto: detalle.emailContacto,
    telefonoContacto: detalle.telefonoContacto,
    direccionLinea1: detalle.direccionLinea1,
    direccionLinea2: detalle.direccionLinea2,
    comuna: detalle.comuna,
    ciudad: detalle.ciudad,
    region: detalle.region,
    codigoPostal: detalle.codigoPostal,
    aplicaMutual: detalle.aplicaMutual,
    idOrganismoMutual: detalle.idOrganismoMutual,
    tasaAdicionalDiferenciada: detalle.tasaAdicionalDiferenciada,
    fuenteResolucionOCertificado: detalle.fuenteResolucionOCertificado,
    vigenciaInicio: detalle.vigenciaInicio,
    vigenciaFin: detalle.vigenciaFin,
    metodoDescuentoAusencias: detalle.metodoDescuentoAusencias,
    plan: detalle.plan,
  };
}
