import {
  crearLiquidacion,
  crearConcepto,
} from '../../liquidaciones-oficiales/testing/liquidaciones.fixtures';
import type { LreBorradorExport } from '../../lre/models/lre-export.model';
import { construirBorradorLre } from '../../lre/rules/lre-export.rules';
import type { LreDatoPendiente } from '../../lre/rules/lre-identificacion.rules';
import type { PreviredTrabajadorFila } from '../../previred/models/previred-export.model';
import type { PreviredBorradorCargaResult } from '../../previred/services/previred-export.service';

export const ID_LIQUIDACION = 22;
const PERSONAS = ['Ana Prueba', 'Beto Prueba'] as const;

/** Persona lista para declarar en Previred. */
export function crearFilaPrevired(
  datos: Partial<PreviredTrabajadorFila> = {},
): PreviredTrabajadorFila {
  return {
    idLiquidacionTrabajador: 1,
    idPersona: 1,
    rut: '11.111.111-1',
    nombreTrabajador: PERSONAS[0],
    afp: 'Modelo',
    salud: 'Fonasa',
    seguroCesantia: true,
    diasTrabajados: 30,
    baseImponible: 900_000,
    cotizacionAfp: 95_000,
    cotizacionSalud: 63_000,
    cotizacionCesantia: 5_400,
    totalPlanilla: 170_000,
    cotizaciones: [
      { nombre: 'AFP Modelo', monto: 158_000, aporteEmpresa: false },
      { nombre: 'Seguro de invalidez', monto: 12_000, aporteEmpresa: true },
    ],
    movimiento: { codigo: 0, desde: '', hasta: '' },
    otrosMovimientos: [],
    exportable: true,
    advertencias: [],
    ...datos,
  };
}

export function crearCargaPrevired(
  trabajadores: PreviredTrabajadorFila[] = [
    crearFilaPrevired(),
    crearFilaPrevired({
      idLiquidacionTrabajador: 2,
      idPersona: 2,
      nombreTrabajador: PERSONAS[1],
    }),
  ],
): PreviredBorradorCargaResult {
  const listo = trabajadores.every((t) => t.exportable);
  return {
    fasePreviredDesplegada: true,
    borrador: {
      periodo: '2026-11',
      empresaNombre: 'Empresa Prueba',
      idNominaPeriodo: 'nov',
      idLiquidacionPeriodo: ID_LIQUIDACION,
      versionLiquidacion: 1,
      totalTrabajadores: trabajadores.length,
      lineas: [],
      advertencias: [],
      conceptosObservacion: [],
      lineasOmitidas: 0,
      conceptosSinCodigo: 0,
      conceptosSinMapeoCatalogo: 0,
      listoParaEnvio: listo,
    },
    archivo105: {
      formato: '105',
      periodo: '2026-11',
      contenido: 'x',
      totalTrabajadores: trabajadores.length,
      totalLineas: trabajadores.length,
      listoParaEnvio105: listo,
      conceptosSinCampoArchivo: 0,
      trabajadoresSinDatos: 0,
      advertencias: [],
      trabajadores,
    },
  };
}

/** Libro con dos personas; `sinCodigo` deja un bono de la primera sin código. */
export function crearLibro(
  opciones: { pendientes?: LreDatoPendiente[]; avisos?: string[]; sinCodigo?: boolean } = {},
): LreBorradorExport {
  return construirBorradorLre({
    periodo: '2026-11',
    empresaNombre: 'Empresa Prueba',
    idNominaPeriodo: 'nov',
    idLiquidacionPeriodo: ID_LIQUIDACION,
    versionLiquidacion: 1,
    trabajadores: PERSONAS.map((nombreTrabajador, i) => ({
      trabajador: crearLiquidacion({
        idLiquidacionTrabajador: i + 1,
        idPersona: i + 1,
        nombreTrabajador,
      }),
      conceptos: [
        crearConcepto({ codigo: 'SUELDO_BASE', codigoLre: '2101', nombre: 'Sueldo base' }),
        ...(opciones.sinCodigo && i === 0
          ? [
              crearConcepto({
                idConcepto: 20,
                codigo: 'BONO_X',
                codigoLre: null,
                nombre: 'Bono de temporada',
                tipo: 'haber',
                monto: 85_000,
              }),
            ]
          : []),
      ],
      identificacion: {
        valores: new Map([['1106', '13101']]),
        pendientes: opciones.pendientes ?? [],
        avisos: opciones.avisos ?? [],
      },
    })),
  });
}
