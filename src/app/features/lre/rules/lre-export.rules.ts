import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import { formatearClp } from '../../../shared/dominio/moneda';
import type {
  LreBorradorExport,
  LreConceptoSinCodigo,
  LreDatoPendienteExport,
  LreLineaExport,
  LreTrabajadorLibro,
} from '../models/lre-export.model';
import { LRE_CODIGOS_REFORMA, informaReformaLre } from './lre-columnas-oficiales';
import { columnasNegativasLre } from './lre-formato-oficial.rules';
import type { LreIdentificacionTrabajador } from './lre-identificacion.rules';

export function mapearTrabajadorALre(input: {
  trabajador: LiquidacionTrabajador;
  conceptos: readonly LiquidacionConcepto[];
  periodo?: string;
}): { lineas: LreLineaExport[]; sinCodigo: number; conceptosSinCodigo: LreConceptoSinCodigo[] } {
  const lineas: LreLineaExport[] = [];
  const conceptosSinCodigo: LreConceptoSinCodigo[] = [];
  const rut = input.trabajador.rut?.trim() || '—';

  const conReforma = informaReformaLre(input.periodo ?? '');

  // Los aportes del empleador también van al Libro: suman en el 5410, no en los descuentos.
  for (const concepto of input.conceptos) {
    if (concepto.monto === 0) continue;
    const codigo = concepto.codigoLre?.trim();
    if (codigo && !conReforma && LRE_CODIGOS_REFORMA.includes(codigo)) continue;
    if (!codigo) {
      conceptosSinCodigo.push({
        idLiquidacionTrabajador: input.trabajador.idLiquidacionTrabajador,
        idConcepto: concepto.idConcepto,
        tipo: concepto.tipo,
        nombreConcepto: concepto.nombre,
        nombreTrabajador: input.trabajador.nombreTrabajador,
        rut,
        monto: Math.round(concepto.monto),
      });
      continue;
    }
    lineas.push({
      rut,
      nombreTrabajador: input.trabajador.nombreTrabajador,
      codigoLre: codigo,
      nombreConcepto: concepto.nombre,
      monto: Math.round(concepto.monto),
      tipo: concepto.tipo,
    });
  }
  return { lineas, sinCodigo: conceptosSinCodigo.length, conceptosSinCodigo };
}

function sumarCodigos(lineas: readonly LreLineaExport[], codigos: readonly string[]): number {
  return lineas
    .filter((l) => codigos.includes(l.codigoLre))
    .reduce((acc, l) => acc + l.monto, 0);
}

function diasInformados(identificacion: LreIdentificacionTrabajador | null): number | null {
  const valor = identificacion?.valores.get('1115');
  return valor ? Number(valor) : null;
}

function pendientesNegativos(
  lineas: readonly LreLineaExport[],
  periodo: string,
): LreDatoPendienteExport[] {
  return columnasNegativasLre(lineas, periodo).map(({ codigo, monto }) => {
    const campo =
      codigo === '5501'
        ? 'Líquido'
        : (lineas.find((l) => l.codigoLre === codigo)?.nombreConcepto ?? `Código ${codigo}`);
    return { codigo, campo, motivo: `«${campo}» queda en negativo (${formatearClp(monto)})` };
  });
}

function construirFilaLibro(
  periodo: string,
  trabajador: LiquidacionTrabajador,
  lineas: LreLineaExport[],
  identificacion: LreIdentificacionTrabajador | null,
  rectificado: boolean,
): LreTrabajadorLibro {
  return {
    idLiquidacionTrabajador: trabajador.idLiquidacionTrabajador,
    idPersona: trabajador.idPersona,
    rut: trabajador.rut?.trim() || '—',
    nombreTrabajador: trabajador.nombreTrabajador,
    cargo: trabajador.cargo ?? null,
    // Mismo valor que va en la columna 1115 del archivo DT.
    diasTrabajados: diasInformados(identificacion) ?? trabajador.diasTrabajados ?? null,
    sueldoBase: sumarCodigos(lineas, ['2101']),
    baseImponible: Math.round(Number(trabajador.baseImponible ?? 0)),
    totalHaberes: Math.round(Number(trabajador.totalHaberes ?? 0)),
    cotizacionAfp: sumarCodigos(lineas, ['3141']),
    cotizacionSalud: sumarCodigos(lineas, ['3143', '3144']),
    seguroCesantia: sumarCodigos(lineas, ['3151']),
    impuesto: sumarCodigos(lineas, ['3161', '3162', '3163', '3164', '3165', '3166', '3167']),
    totalDescuentos: Math.round(Number(trabajador.totalDescuentos ?? 0)),
    liquido: Math.round(Number(trabajador.liquidoPagar ?? 0)),
    lineas,
    identificacion: identificacion ? Object.fromEntries(identificacion.valores) : {},
    pendientes: [...(identificacion?.pendientes ?? []), ...pendientesNegativos(lineas, periodo)],
    avisos: identificacion ? [...identificacion.avisos] : [],
    rectificado,
  };
}

export function construirBorradorLre(input: {
  periodo: string;
  empresaNombre: string;
  idNominaPeriodo?: string | null;
  idLiquidacionPeriodo: number;
  versionLiquidacion: number;
  trabajadores: readonly {
    trabajador: LiquidacionTrabajador;
    conceptos: readonly LiquidacionConcepto[];
    /** Columnas 11xx ya resueltas; si falta, el libro se arma sin identificación. */
    identificacion?: LreIdentificacionTrabajador | null;
    /** Suma la diferencia de una rectificación. */
    rectificado?: boolean;
  }[];
}): LreBorradorExport {
  const lineas: LreLineaExport[] = [];
  const conceptosSinCodigo: LreConceptoSinCodigo[] = [];
  const trabajadores: LreTrabajadorLibro[] = [];
  let identificacionCargada = input.trabajadores.length > 0;
  for (const fila of input.trabajadores) {
    const r = mapearTrabajadorALre({ ...fila, periodo: input.periodo });
    lineas.push(...r.lineas);
    conceptosSinCodigo.push(...r.conceptosSinCodigo);
    if (!fila.identificacion) identificacionCargada = false;
    trabajadores.push(
      construirFilaLibro(
        input.periodo,
        fila.trabajador,
        r.lineas,
        fila.identificacion ?? null,
        fila.rectificado ?? false,
      ),
    );
  }
  return {
    periodo: input.periodo,
    empresaNombre: input.empresaNombre,
    idNominaPeriodo: input.idNominaPeriodo ?? null,
    idLiquidacionPeriodo: input.idLiquidacionPeriodo,
    versionLiquidacion: input.versionLiquidacion,
    totalTrabajadores: input.trabajadores.length,
    lineas,
    conceptosSinCodigoLre: conceptosSinCodigo.length,
    listoParaEnvio: lineas.length > 0 && conceptosSinCodigo.length === 0,
    trabajadores,
    conceptosSinCodigo,
    trabajadoresConPendientes: trabajadores.filter((t) => t.pendientes.length > 0).length,
    identificacionCargada,
  };
}

/** El archivo para la DT exige conceptos con código y la identificación completa de cada trabajador. */
export function listoParaEnvioDt(borrador: LreBorradorExport | null): boolean {
  return (
    !!borrador
    && borrador.listoParaEnvio
    && borrador.identificacionCargada === true
    && (borrador.trabajadoresConPendientes ?? 0) === 0
  );
}

export function puedeDescargarLre(borrador: LreBorradorExport | null): boolean {
  return (borrador?.lineas.length ?? 0) > 0;
}

export function generarCsvLre(borrador: LreBorradorExport): string {
  const headers = ['RUT', 'Trabajador', 'Código LRE', 'Concepto', 'Tipo', 'Monto'];
  const filas = borrador.lineas.map((l) =>
    [l.rut, l.nombreTrabajador, l.codigoLre, l.nombreConcepto, l.tipo, String(Math.round(l.monto))]
      .map(celdaCsv)
      .join(','),
  );
  return [headers.join(','), ...filas].join('\r\n');
}

export function descargarCsvLre(borrador: LreBorradorExport): void {
  const csv = generarCsvLre(borrador);
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lre-borrador-${borrador.periodo.replace(/[^0-9-]/g, '')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Escapa comas y comillas en el CSV de revisión (los nombres pueden traer comas). */
function celdaCsv(valor: string): string {
  return /[",\r\n]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
}
