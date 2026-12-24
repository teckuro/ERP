import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import { construirArchivo105Previred } from './previred-export-105.rules';

function trabajador(overrides: Partial<LiquidacionTrabajador> = {}): LiquidacionTrabajador {
  return {
    idLiquidacionTrabajador: 1,
    idPersona: 10,
    idContrato: 20,
    rut: '11.111.111-1',
    nombreTrabajador: 'Pérez López Ana',
    cargo: 'Analista',
    centroCosto: 'CC01',
    fechaIngreso: '2024-01-01',
    diasTrabajados: 30,
    baseImponible: 1_500_000,
    baseTributable: 1_200_000,
    totalHaberes: 1_600_000,
    totalDescuentos: 300_000,
    totalAportesEmpleadorReferencia: 50_000,
    liquidoPagar: 1_300_000,
    estado: 'generada',
    observaciones: [],
    metadata: {},
    ...overrides,
  };
}

describe('previred-export-105.rules', () => {
  it('genera archivo 861 chars por trabajador con campos reforma', () => {
    const archivo = construirArchivo105Previred({
      periodo: '2026-08',
      catalogoCampoArchivo: [],
      parametrosEmpresa: {
        codigoCcaf: '01',
        codigoMutual: '01',
        tasaExpectativaVida: 0.009,
      },
      trabajadores: [
        {
          trabajador: trabajador(),
          conceptos: [
            {
              idLiquidacionConcepto: 1,
              idLiquidacionTrabajador: 1,
              idConcepto: 1,
              codigo: 'AFP',
              codigoLre: '3141',
              nombre: 'AFP',
              tipo: 'descuento',
              clasificacion: 'descuento_legal',
              cantidad: null,
              base: null,
              tasa: null,
              monto: 165_000,
              orden: 1,
              metadata: {},
            },
          ],
          enriquecido: {
            idPersona: 10,
            idContrato: 20,
            rut: '11111111',
            dv: '1',
            apellidoPaterno: 'Pérez',
            apellidoMaterno: 'López',
            nombres: 'Ana',
            sexo: 'F',
            nacionalidad: 0,
            regimenPrevisional: 'AFP',
            tipoTrabajador: 0,
            tipoJornada: 1,
            codigoAfp: '33',
            saludTipo: 'FONASA',
            codigoSalud: '07',
            seguroCesantia: false,
            cargasSimples: 0,
            cargasMaternales: 0,
            cargasInvalidas: 0,
            tramoAsignacionFamiliar: 'D',
            centroCosto: 'CC01',
          },
          novedades: [],
          rentaImponibleMesAnterior: null,
        },
      ],
    });

    expect(archivo.totalLineas).toBe(1);
    expect(archivo.listoParaEnvio105).toBe(true);
    const linea = archivo.contenido.split('\r\n')[0];
    expect(linea.length).toBe(861);
    expect(linea.slice(748, 756)).toBe('00000001');
  });

  it('bloquea exportación cuando falta sexo registral en ficha', () => {
    const archivo = construirArchivo105Previred({
      periodo: '2026-08',
      catalogoCampoArchivo: [],
      parametrosEmpresa: {
        codigoCcaf: '01',
        codigoMutual: '01',
        tasaExpectativaVida: 0.009,
      },
      trabajadores: [
        {
          trabajador: trabajador(),
          conceptos: [],
          enriquecido: {
            idPersona: 10,
            idContrato: 20,
            rut: '11111111',
            dv: '1',
            apellidoPaterno: 'Pérez',
            apellidoMaterno: 'López',
            nombres: 'Ana',
            sexo: null,
            nacionalidad: 0,
            regimenPrevisional: 'AFP',
            tipoTrabajador: 0,
            tipoJornada: 1,
            codigoAfp: '33',
            saludTipo: 'FONASA',
            codigoSalud: '07',
            seguroCesantia: false,
            cargasSimples: 0,
            cargasMaternales: 0,
            cargasInvalidas: 0,
            tramoAsignacionFamiliar: 'D',
            centroCosto: 'CC01',
          },
          novedades: [],
          rentaImponibleMesAnterior: null,
        },
      ],
    });

    expect(archivo.totalLineas).toBe(0);
    expect(archivo.trabajadoresSinDatos).toBe(1);
    expect(archivo.listoParaEnvio105).toBe(false);
    expect(archivo.advertencias.some((a) => a.nivel === 'bloqueo')).toBe(true);
  });

  it('resume por persona lo que se paga, el movimiento y lo que hay que agregar a mano', () => {
    const concepto = (
      cambios: Partial<LiquidacionConcepto> & Pick<LiquidacionConcepto, 'nombre' | 'monto'>,
    ): LiquidacionConcepto => ({
      idLiquidacionConcepto: 1,
      idLiquidacionTrabajador: 1,
      idConcepto: 1,
      codigo: null,
      codigoLre: null,
      tipo: 'descuento',
      clasificacion: null,
      cantidad: null,
      base: null,
      tasa: null,
      orden: 1,
      metadata: {},
      ...cambios,
    });
    const { trabajadores } = construirArchivo105Previred({
      periodo: '2026-08',
      catalogoCampoArchivo: [],
      parametrosEmpresa: { codigoCcaf: '01', codigoMutual: '01', tasaExpectativaVida: 0 },
      trabajadores: [
        {
          trabajador: trabajador(),
          conceptos: [
            concepto({ nombre: 'Sueldo base', codigoLre: '2101', tipo: 'haber', monto: 1_500_000 }),
            concepto({ nombre: 'AFP', codigoLre: '3141', monto: 165_000 }),
            concepto({ nombre: 'Préstamo', codigoLre: '3185', monto: 50_000 }),
            concepto({ nombre: 'Mutual', codigoLre: '4152', tipo: 'cotizacion', monto: 14_000 }),
          ],
          enriquecido: null,
          novedades: [],
          rentaImponibleMesAnterior: null,
        },
      ],
    });
    // Ni haberes ni descuentos internos: solo lo que se entera en Previred.
    expect(trabajadores[0].cotizaciones).toEqual([
      { nombre: 'AFP', monto: 165_000, aporteEmpresa: false },
      { nombre: 'Mutual', monto: 14_000, aporteEmpresa: true },
    ]);
    expect(trabajadores[0].totalPlanilla).toBe(179_000);
    expect(trabajadores[0].exportable).toBe(false);
    expect(trabajadores[0].advertencias.every((a) => a.seccion)).toBe(true);
  });
});
