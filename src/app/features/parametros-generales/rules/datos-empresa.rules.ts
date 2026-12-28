import type { ReglasCalculoEmpresa } from '../../empresas/models/empresa.model';
import type {
  ParametroGeneral,
  ParametrosGeneralesClienteConfig,
  ParametrosGeneralesClienteConfigUpsert,
} from '../models/parametro-general.model';
import {
  SIN_CAJA,
  type DatosEmpresaMes,
  type ParametrosVista,
} from '../models/parametros-vista.model';
import {
  crearClienteConfigDesdeOficiales,
  OBSERVACION_SIN_CAJA,
  sinCajaConfirmada,
} from './parametros-completitud.rules';

/**
 * Cotización adicional de la Ley 16.744 según la siniestralidad de la empresa (D.S. 67):
 * 0 % o entre 0,34 % y 6,80 %. Se suma a la básica de 0,90 %.
 */
export const TASA_ADICIONAL_MINIMA = 0.34;
export const TASA_ADICIONAL_MAXIMA = 6.8;

/** «1,27» o «1.27» → 1.27. `null` si no es un porcentaje con hasta dos decimales. */
export function leerTasa(texto: string): number | null {
  const limpio = texto.trim().replace('%', '').trim();
  return /^\d{1,2}([.,]\d{1,2})?$/.test(limpio) ? Number(limpio.replace(',', '.')) : null;
}

export interface ErroresDatosEmpresa {
  caja?: string;
  mutual?: string;
  tasa?: string;
}

export function validarDatosEmpresa(
  datos: Pick<DatosEmpresaMes, 'caja' | 'idMutual'> & { tasa: string },
): ErroresDatosEmpresa {
  const tasa = leerTasa(datos.tasa);
  const fueraDeRango =
    tasa !== null && tasa !== 0 && (tasa < TASA_ADICIONAL_MINIMA || tasa > TASA_ADICIONAL_MAXIMA);
  return {
    ...(datos.caja === null ? { caja: 'Elija la caja o «No está afiliada».' } : {}),
    ...(datos.idMutual === null ? { mutual: 'Elija la mutual.' } : {}),
    ...(tasa === null
      ? { tasa: 'Escriba una tasa como 1,02. Si no tiene, escriba 0.' }
      : fueraDeRango
        ? { tasa: 'La tasa adicional es 0 o va de 0,34 a 6,80.' }
        : {}),
  };
}

const cajaDe = (config: ParametrosGeneralesClienteConfig | null): DatosEmpresaMes['caja'] =>
  config?.idCcafEntidad ?? (sinCajaConfirmada(config) ? SIN_CAJA : null);

/**
 * Con qué parte el panel: lo confirmado en el mes y, si no hay, lo último que confirmó la empresa.
 * La tasa y las ausencias salen de la empresa, que es de donde las lee el cálculo.
 */
export function datosEmpresaIniciales(vista: ParametrosVista): DatosEmpresaMes {
  const { empresa, ultimaConfig } = vista;
  const { config } = vista.actual;
  return {
    caja: cajaDe(config) ?? cajaDe(ultimaConfig),
    idMutual:
      config?.idOrganismoAdministradorLey16744 ??
      empresa?.idOrganismoMutual ??
      ultimaConfig?.idOrganismoAdministradorLey16744 ??
      null,
    tasaAdicional: (empresa?.aplicaMutual && empresa.tasaAdicionalDiferenciada) || 0,
    ausencias: empresa?.metodoDescuentoAusencias ?? 'BASE_30',
    gratificacion: config?.gratificacion ?? ultimaConfig?.gratificacion ?? true,
  };
}

/** Qué cambia en la empresa, que es donde el cálculo lee estos datos. `null`: nada. */
export function cambiosEnEmpresa(
  empresa: ParametrosVista['empresa'],
  datos: DatosEmpresaMes,
): ReglasCalculoEmpresa | null {
  if (!empresa || datos.idMutual === null) return null;
  const igual =
    empresa.aplicaMutual &&
    empresa.idOrganismoMutual === datos.idMutual &&
    (empresa.tasaAdicionalDiferenciada ?? 0) === datos.tasaAdicional &&
    empresa.metodoDescuentoAusencias === datos.ausencias;
  return igual
    ? null
    : { idMutual: datos.idMutual, tasaAdicional: datos.tasaAdicional, ausencias: datos.ausencias };
}

export interface DatosHeredables {
  datos: DatosEmpresaMes;
  /** Mes en que la empresa los confirmó por última vez. */
  periodo: string;
}

/**
 * Lo último que confirmó la empresa, si alcanza para confirmar el mes sin abrir el panel.
 * `null` si el mes ya está confirmado, si falta algún dato o si habría que cambiar la empresa
 * sin permiso para hacerlo.
 */
export function datosHeredables(
  vista: ParametrosVista,
  puedeEditarEmpresa: boolean,
): DatosHeredables | null {
  const { ultimaConfig } = vista;
  if (vista.actual.config || !vista.actual.oficial || !ultimaConfig) return null;
  const datos = datosEmpresaIniciales(vista);
  const errores = validarDatosEmpresa({ ...datos, tasa: String(datos.tasaAdicional) });
  if (Object.keys(errores).length > 0) return null;
  if (!puedeEditarEmpresa && cambiosEnEmpresa(vista.empresa, datos)) return null;
  return { datos, periodo: ultimaConfig.periodo };
}

/** Registro del mes: valores oficiales vigentes y lo que eligió la empresa. */
export function armarConfirmacion(
  oficial: ParametroGeneral,
  datos: DatosEmpresaMes,
  ahora: Date,
): ParametrosGeneralesClienteConfigUpsert {
  return {
    ...crearClienteConfigDesdeOficiales(oficial, null, oficial.periodo),
    gratificacion: datos.gratificacion,
    descuentosBasePorDia: datos.ausencias === 'DIAS_MES',
    idCcafEntidad: typeof datos.caja === 'number' ? datos.caja : null,
    idOrganismoAdministradorLey16744: datos.idMutual,
    estadoReconciliacionOficial: 'actualizado_con_oficiales',
    fechaReconciliacionOficial: ahora.toISOString(),
    origenReconciliacion: 'actualizar_con_oficiales',
    observacionReconciliacion: datos.caja === SIN_CAJA ? OBSERVACION_SIN_CAJA : null,
  };
}
