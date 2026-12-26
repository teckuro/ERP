/** Parámetros del mes en una lista corta: qué se revisa, con qué valores y cómo está. */

import { formatearClp, formatearClpDecimal } from '../../../../shared/dominio/moneda';
import type {
  ParametroGeneral,
  ParametrosGeneralesCatalogos,
} from '../../../parametros-generales/models/parametro-general.model';
import type { PestanaParametros } from '../../../parametros-generales/models/parametros-vista.model';
import type {
  ParametroResumenAreaId,
  ParametroResumenItem,
  ParametroResumenItemEstado,
  ParametrosResumenValores,
  NominaParametrosResumen,
} from '../models/nomina-parametros-resumen.models';

export interface FilaParametroNomina {
  id: string;
  titulo: string;
  detalle: string;
  estado: 'verificado' | 'revisar' | 'falta';
  estadoTexto: string;
  /** Pestaña de Parámetros donde se corrige. */
  pestana: PestanaParametros;
}

interface Definicion {
  id: string;
  titulo: string;
  pestana: PestanaParametros;
  /** Controles que deciden el estado: área y, si no son todos, sus nombres. */
  controles: readonly [ParametroResumenAreaId, ...string[]];
  detalle: (valores: ParametrosResumenValores) => string | null;
  sinValores: string;
}

const UF = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const enUf = (valor: number) => `${UF.format(valor)}\u00a0UF`;

const DEFINICIONES: readonly Definicion[] = [
  {
    id: 'empresa',
    titulo: 'Datos de la empresa',
    pestana: 'empresa',
    controles: ['configuracionCliente'],
    detalle: () => null,
    sinValores: 'Caja, mutual, gratificación y descuento por ausencias',
  },
  {
    id: 'indicadores',
    titulo: 'Indicadores del mes',
    pestana: 'indicadores',
    controles: ['datosOficiales', 'UF / UTM / IPC', 'UF / UTM / sueldo mínimo'],
    detalle: ({ uf, utm, sueldoMinimo }) =>
      uf && utm && sueldoMinimo
        ? `UF ${formatearClpDecimal(uf, 2)}, UTM ${formatearClp(utm)} y sueldo mínimo ${formatearClp(sueldoMinimo)}`
        : null,
    sinValores: 'UF, UTM y sueldo mínimo',
  },
  {
    id: 'topes',
    titulo: 'Topes imponibles',
    pestana: 'indicadores',
    controles: ['datosOficiales', 'Topes imponibles'],
    detalle: ({ topeAfpUf, topeCesantiaUf }) =>
      topeAfpUf && topeCesantiaUf
        ? `${enUf(topeAfpUf)} para AFP y salud, ${enUf(topeCesantiaUf)} para cesantía`
        : null,
    sinValores: 'AFP, salud y seguro de cesantía',
  },
  {
    id: 'afp',
    titulo: 'AFP',
    pestana: 'afp',
    controles: ['catalogosPrevisionales', 'AFP e impuesto único'],
    detalle: ({ administradoras }) =>
      administradoras > 0 ? `Comisión y tasa de ${administradoras} administradoras` : null,
    sinValores: 'Comisión y tasa de cada administradora',
  },
  {
    id: 'salud',
    titulo: 'Salud',
    pestana: 'salud',
    controles: ['catalogosPrevisionales', 'Salud'],
    detalle: () => null,
    sinValores: 'Fonasa e isapres vigentes',
  },
  {
    id: 'cesantia',
    titulo: 'Cesantía e invalidez',
    pestana: 'cesantia',
    controles: ['reglasCalculo'],
    detalle: () => null,
    sinValores: 'Seguro de cesantía y seguro de invalidez y sobrevivencia',
  },
  {
    id: 'impuesto',
    titulo: 'Impuesto único',
    pestana: 'impuesto',
    controles: ['catalogosPrevisionales', 'AFP e impuesto único'],
    detalle: () => null,
    sinValores: 'Tabla mensual del SII',
  },
  {
    id: 'familiar',
    titulo: 'Asignación familiar',
    pestana: 'familiar',
    controles: ['catalogosPrevisionales', 'AFP e impuesto único'],
    detalle: ({ tramosAsignacion }) =>
      tramosAsignacion > 0 ? `${tramosAsignacion} tramos vigentes` : null,
    sinValores: 'Tramos según la renta',
  },
  {
    id: 'mutual',
    titulo: 'Caja y mutual',
    pestana: 'empresa',
    controles: ['catalogosPrevisionales', 'CCAF / Mutual'],
    detalle: () => null,
    sinValores: 'Entidades y tasa básica de la ley de accidentes',
  },
  {
    id: 'reforma',
    titulo: 'Reforma previsional',
    pestana: 'afp',
    controles: ['observacionNormativa'],
    detalle: () => null,
    sinValores: 'Cotización del empleador que rige en el mes',
  },
];

export function construirFilasParametros(
  resumen: Pick<NominaParametrosResumen, 'areas' | 'valores'> | null,
): FilaParametroNomina[] {
  if (!resumen || resumen.areas.length === 0) return [];
  return DEFINICIONES.map((definicion) => {
    const items = controlesDe(resumen.areas, definicion.controles);
    const peor = peorControl(items);
    const estado = peor ? estadoVisible(peor) : 'verificado';
    const valores = resumen.valores ? definicion.detalle(resumen.valores) : null;
    return {
      id: definicion.id,
      titulo: definicion.titulo,
      detalle:
        estado === 'verificado'
          ? (valores ?? definicion.sinValores)
          : (peor?.detalle ?? definicion.sinValores),
      estado,
      estadoTexto: TEXTO_ESTADO[estado],
      pestana: definicion.pestana,
    };
  });
}

/** Los valores que se nombran en la lista. */
export function valoresParametros(
  oficial: ParametroGeneral | null,
  catalogos: ParametrosGeneralesCatalogos,
): ParametrosResumenValores {
  return {
    uf: oficial?.uf ?? null,
    utm: oficial?.utm ?? null,
    sueldoMinimo: oficial?.sueldoMinimo18a65 ?? oficial?.sueldoMinimo ?? null,
    topeAfpUf: oficial?.topeAfpUf ?? null,
    topeCesantiaUf: oficial?.topeCesantiaUf ?? null,
    administradoras: catalogos.afp.length,
    tramosAsignacion: catalogos.tramosCarga.length,
  };
}

const TEXTO_ESTADO: Readonly<Record<FilaParametroNomina['estado'], string>> = {
  verificado: 'Verificado',
  revisar: 'Por revisar',
  falta: 'Falta completar',
};

const GRAVEDAD: Readonly<Record<ParametroResumenItemEstado, number>> = {
  ok: 0,
  pendiente: 1,
  revisar: 2,
  bloqueo: 3,
};

function controlesDe(
  areas: NominaParametrosResumen['areas'],
  [areaId, ...nombres]: Definicion['controles'],
): ParametroResumenItem[] {
  const items = areas.find((area) => area.id === areaId)?.items ?? [];
  return nombres.length > 0 ? items.filter((item) => nombres.includes(item.label)) : items;
}

function peorControl(items: readonly ParametroResumenItem[]): ParametroResumenItem | null {
  return items.reduce<ParametroResumenItem | null>(
    (peor, item) => (GRAVEDAD[item.estado] > (peor ? GRAVEDAD[peor.estado] : 0) ? item : peor),
    null,
  );
}

function estadoVisible(item: ParametroResumenItem): FilaParametroNomina['estado'] {
  if (item.estado === 'ok') return 'verificado';
  return item.bloqueaPreparacion || item.estado === 'bloqueo' ? 'falta' : 'revisar';
}
