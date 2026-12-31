import type {
  LiquidacionConcepto,
  LiquidacionTrabajador,
} from '../../liquidaciones-oficiales/models/liquidacion-oficial.model';
import type { NovedadMensual } from '../../nomina-mensual/novedades/models/novedad-mensual.model';
import { construirArchivo105Previred } from './previred-export-105.rules';
import {
  mapearFilaPersonaFactores,
  mapearTipoTrabajadorPrevired,
  type PreviredParametrosEmpresa,
  type PreviredTrabajadorEnriquecido,
} from './previred-trabajador-datos.rules';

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

/** SIS, mutual, rentabilidad protegida y expectativa de vida. */
function aportesObligatorios(): LiquidacionConcepto[] {
  return ['4155', '4152', '4158', '4159'].map((codigoLre) => ({
    idLiquidacionConcepto: 1,
    idLiquidacionTrabajador: 1,
    idConcepto: null,
    codigo: null,
    codigoLre,
    nombre: `Aporte ${codigoLre}`,
    tipo: 'cotizacion',
    clasificacion: 'aporte_referencia',
    cantidad: null,
    base: null,
    tasa: null,
    // La mutual (4152) con al menos el 0,90 % de la base.
    monto: codigoLre === '4152' ? 14_000 : 10_000,
    orden: 2,
    metadata: {},
  }));
}

describe('previred-export-105.rules', () => {
  it('genera archivo 861 chars por trabajador con campos reforma', () => {
    const archivo = construirArchivo105Previred({
      periodo: '2026-08',
      catalogoCampoArchivo: [],
      parametrosEmpresa: {
        codigoCcaf: '01',
        codigoMutual: '01',
        topeImponible: null,
        tasaSaludCcaf: 0.042,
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
            ...aportesObligatorios(),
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
        topeImponible: null,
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
      parametrosEmpresa: { codigoCcaf: '01', codigoMutual: '01', topeImponible: null },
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

describe('mapearTipoTrabajadorPrevired', () => {
  it('distingue al pensionado que no cotiza', () => {
    expect(mapearTipoTrabajadorPrevired('Pensionado no cotiza')).toBe(2);
    expect(mapearTipoTrabajadorPrevired('Pensionado cotiza')).toBe(1);
  });
});

describe('previred-export-105.rules: aportes del empleador y reforma', () => {
  const concepto = (
    nombre: string,
    codigoLre: string | null,
    monto: number,
    tipo: LiquidacionConcepto['tipo'] = 'cotizacion',
  ): LiquidacionConcepto => ({
    idLiquidacionConcepto: 1,
    idLiquidacionTrabajador: 1,
    idConcepto: null,
    codigo: null,
    codigoLre,
    nombre,
    tipo,
    clasificacion: tipo === 'cotizacion' ? 'aporte_referencia' : 'descuento',
    cantidad: null,
    base: null,
    tasa: null,
    monto,
    orden: 1,
    metadata: {},
  });

  const AFP = concepto('Cotización AFP', '3141', 111_000, 'descuento');
  const SALUD = concepto('Cotización salud', '3143', 70_000, 'descuento');
  const SIS = concepto('SIS empleador', '4155', 17_800);
  const MUTUAL = concepto('Mutual empleador', '4152', 9_300);
  const SANNA = concepto('SANNA empleador', '4152', 300);
  const CRP = concepto('Rentabilidad protegida', '4158', 9_000);
  const CEV = concepto('Expectativa de vida', '4159', 7_200);
  const INDIVIDUAL = concepto('Cuenta individual del empleador', '4160', 1_000);
  const COMPLETOS = [AFP, SALUD, SIS, MUTUAL, SANNA, CRP, CEV, INDIVIDUAL];

  const ficha = (
    cambios: Partial<PreviredTrabajadorEnriquecido> = {},
  ): PreviredTrabajadorEnriquecido => ({
    idPersona: 10,
    idContrato: 20,
    rut: '11111111',
    dv: '1',
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Ficticia',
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
    centroCosto: null,
    ...cambios,
  });

  function generar(
    opciones: {
      conceptos?: LiquidacionConcepto[];
      mutual?: string | null;
      novedades?: NovedadMensual[];
      rentaMesAnterior?: number;
      rentaCesantia?: number;
      tasaSis?: number;
      enriquecido?: Partial<PreviredTrabajadorEnriquecido>;
      baseImponible?: number;
      periodo?: string;
      catalogo?: { codigoLre: string; campoArchivo: number | null }[];
      caja?: string | null;
      empresa?: Partial<PreviredParametrosEmpresa>;
    } = {},
  ) {
    const archivo = construirArchivo105Previred({
      periodo: opciones.periodo ?? '2026-09',
      catalogoCampoArchivo: opciones.catalogo ?? [],
      parametrosEmpresa: {
        codigoCcaf: opciones.caja === undefined ? '00' : opciones.caja,
        codigoMutual: opciones.mutual === undefined ? '01' : opciones.mutual,
        topeImponible: null,
        tasaSis: opciones.tasaSis ?? null,
        ...opciones.empresa,
      },
      trabajadores: [
        {
          trabajador: trabajador({ baseImponible: opciones.baseImponible ?? 1_000_000 }),
          conceptos: opciones.conceptos ?? COMPLETOS,
          enriquecido: ficha(opciones.enriquecido),
          novedades: opciones.novedades ?? [],
          rentaImponibleMesAnterior: opciones.rentaMesAnterior ?? null,
          rentaCesantiaMesAnterior: opciones.rentaCesantia ?? null,
        },
      ],
    });
    const linea = archivo.contenido.split('\r\n')[0];
    const campo = (inicio: number, fin: number) => linea.slice(inicio - 1, fin);
    return { archivo, linea, campo, fila: archivo.trabajadores[0] };
  }

  it('lleva cada aporte a su campo con base $1.000.000 (con mutual)', () => {
    const { archivo, linea, campo, fila } = generar();
    expect(linea.length).toBe(861);
    expect(campo(183, 190)).toBe('00112000'); // 28: AFP + cuenta individual
    expect(campo(191, 198)).toBe('00017800'); // 29
    expect(campo(535, 542)).toBe('01000000'); // 64
    expect(campo(584, 591)).toBe('00000000'); // 71
    expect(campo(757, 764)).toBe('00007200'); // 94
    expect(campo(765, 784)).toBe('00000000000000009000'); // 95
    expect(campo(785, 786)).toBe('01'); // 96
    expect(campo(787, 794)).toBe('01000000'); // 97
    expect(campo(795, 802)).toBe('00009600'); // 98: mutual + SANNA
    expect(archivo.advertencias).toEqual([]);
    expect(archivo.listoParaEnvio105).toBe(true);
    expect(fila.totalPlanilla).toBe(111_000 + 70_000 + 17_800 + 9_600 + 9_000 + 7_200 + 1_000);
  });

  it('sin mutual informa accidentes y SANNA en el 71 (ISL), aunque el catálogo diga otra cosa', () => {
    const { campo } = generar({
      mutual: '00',
      catalogo: [{ codigoLre: '4152', campoArchivo: 98 }],
    });
    expect(campo(584, 591)).toBe('00009600');
    expect(campo(535, 542)).toBe('01000000');
    expect(campo(785, 786)).toBe('00');
    expect(campo(787, 794)).toBe('00000000');
    expect(campo(795, 802)).toBe('00000000');
  });

  it('llena el 64 con Fonasa en el 70 y no con Isapre y mutual', () => {
    expect(generar().campo(535, 542)).toBe('01000000');
    const isapre = generar({ enriquecido: { saludTipo: 'ISAPRE', codigoSalud: '01' } });
    expect(isapre.campo(535, 542)).toBe('00000000');
  });

  it('no inventa la expectativa de vida que la liquidación no trae', () => {
    const { campo, fila } = generar({ conceptos: COMPLETOS.filter((c) => c !== CEV) });
    expect(campo(757, 764)).toBe('00000000');
    expect(fila.cotizaciones.some((c) => c.nombre === 'Expectativa de vida')).toBe(false);
  });

  it('avisa con nombre y concepto lo que no llega a ningún campo', () => {
    const { archivo, fila } = generar({
      conceptos: [
        ...COMPLETOS,
        concepto('Aporte sin código', null, 5_000),
        concepto('Salud voluntaria', '3144', 3_000, 'descuento'),
        concepto('Préstamo', '3188', 4_000, 'descuento'),
        concepto('Impuesto único', '3161', 2_000, 'impuesto'),
      ],
    });
    expect(fila.advertencias).toHaveLength(2);
    expect(fila.advertencias.every((a) => a.nivel === 'revision')).toBe(true);
    expect(fila.advertencias[0].mensaje).toContain('Pérez López Ana: «Aporte sin código»');
    expect(fila.advertencias[1].mensaje).toContain('«Salud voluntaria»');
    expect(archivo.advertencias).toEqual(fila.advertencias);
  });

  it('bloquea con un solo aviso lo que le falta a una persona activa en AFP', () => {
    const { archivo, fila } = generar({ conceptos: [AFP, SALUD] });
    expect(fila.advertencias).toHaveLength(1);
    const [aviso] = fila.advertencias;
    expect(aviso.nivel).toBe('bloqueo');
    for (const texto of ['SIS', 'expectativa de vida', 'rentabilidad protegida', 'accidentes']) {
      expect(aviso.mensaje).toContain(texto);
    }
    expect(aviso.mensaje).toContain('calcular la nómina');
    expect(archivo.listoParaEnvio105).toBe(false);
  });

  it('exige expectativa de vida desde 2025-08 y rentabilidad protegida desde 2026-08', () => {
    const conceptos = [AFP, SALUD, SIS, MUTUAL];
    expect(generar({ conceptos, periodo: '2025-07' }).fila.advertencias).toEqual([]);
    const agosto2025 = generar({ conceptos, periodo: '2025-08' }).fila.advertencias[0].mensaje;
    expect(agosto2025).toContain('expectativa de vida');
    expect(agosto2025).not.toContain('rentabilidad');
    expect(generar({ conceptos, periodo: '2026-08' }).fila.advertencias[0].mensaje).toContain(
      'rentabilidad protegida',
    );
  });

  it('con licencia de mes completo (base 0) no exige nada y conserva SIS y expectativa', () => {
    const { campo, fila } = generar({ baseImponible: 0, conceptos: [SIS, CEV] });
    expect(fila.advertencias).toEqual([]);
    expect(campo(191, 198)).toBe('00017800');
    expect(campo(757, 764)).toBe('00007200');
  });

  it('bloquea SIS y aportes de la reforma en quien está pensionado', () => {
    const { fila } = generar({ enriquecido: { pensionado: true } });
    expect(fila.advertencias).toHaveLength(1);
    expect(fila.advertencias[0]).toMatchObject({ nivel: 'bloqueo', recalcular: true });
    expect(fila.advertencias[0].mensaje).toContain('SIS');
    expect(fila.advertencias[0].mensaje).toContain('rentabilidad protegida');
  });

  it('técnico extranjero exento (Ley 18.156): sin institución, tipo 8, sin salud y con cesantía', () => {
    const { archivo, linea, campo, fila } = generar({
      conceptos: [MUTUAL, SANNA, concepto('Seguro de cesantía empleador', '4151', 24_000)],
      catalogo: [{ codigoLre: '4151', campoArchivo: 102 }],
      enriquecido: { tecnicoExtranjeroExento: true, seguroCesantia: true, afpNombre: 'Modelo' },
    });

    expect(linea.length).toBe(861);
    expect(linea).toContain('SIP8');
    expect(campo(183, 190)).toBe('00000000'); // 28: AFP
    expect(campo(191, 198)).toBe('00000000'); // 29: SIS
    expect(campo(795, 802)).toBe('00009600'); // 98: mutual + SANNA
    expect(linea).toContain('24000');
    expect(fila.afp).toBe('Sin AFP');
    expect(fila.salud).toBeNull();
    expect(fila.exportable).toBe(true);
    expect(archivo.advertencias.map((a) => a.nivel)).toEqual(['revision']);
    expect(archivo.advertencias[0].mensaje).toContain('técnico extranjero exento');
  });

  it('técnico extranjero al que ese mes todavía se le descontó AFP: se informa como todos', () => {
    const { archivo, linea } = generar({ enriquecido: { tecnicoExtranjeroExento: true } });

    expect(linea).toContain('AFP0');
    expect(archivo.advertencias).toEqual([]);
  });

  /** Fila como la de la base: el tipo dice «DEPENDIENTE» y la condición va aparte. */
  const desdeBase = (fechaNacimiento: string, condiciones: string[] = []) =>
    mapearFilaPersonaFactores(
      {
        id_persona: 10,
        id_contrato: 20,
        rut: '11111111',
        dv: '1',
        apellido_paterno: 'Prueba',
        apellido_materno: 'Ficticia',
        nombres: 'Ana',
        sexo: 'F',
        fecha_nacimiento: fechaNacimiento,
        id_pais: 1,
        pais: 'Chile',
        tipo_prevision: 'AFP',
        regimen_previsional_nombre: 'AFP',
        afp_nombre: 'Modelo',
        tipo_jornada_nombre: 'Completa',
        tipo_trabajador_nombre: 'DEPENDIENTE',
        salud_tipo: 'FONASA',
        salud_nombre_full: 'Fonasa',
        seguro_cesantia: false,
        cargas: 0,
      },
      null,
      new Set(condiciones),
    )!;
  const sinAportes = [AFP, SALUD, MUTUAL, SANNA];
  const sinSis = [AFP, SALUD, MUTUAL, SANNA, CRP, CEV];

  it.each([
    ['activo', '1990-01-01', [], COMPLETOS, '0'],
    ['pensionado que cotiza', '1990-01-01', ['PENSIONADO'], sinAportes, '1'],
    ['invalidez total', '1990-01-01', ['PENSIONADO_INVALIDEZ_TOTAL'], sinAportes, '1'],
    ['pensionado sin cotizar', '1950-01-01', ['PENSIONADO'], [SALUD, MUTUAL, SANNA], '2'],
    [
      'mujer de 60 exenta',
      '1966-01-01',
      ['EXENTO_COTIZACION_PENSION'],
      [SALUD, MUTUAL, SANNA],
      '8',
    ],
    [
      'exenta sin aplicar: sigue cotizando',
      '1966-01-01',
      ['EXENTO_COTIZACION_PENSION'],
      COMPLETOS,
      '0',
    ],
    ['65 años cumplidos', '1961-09-01', [], sinAportes, '3'],
    ['invalidez parcial', '1990-01-01', ['PENSIONADO_INVALIDEZ_PARCIAL'], sinSis, '9'],
    ['invalidez parcial y 65', '1950-01-01', ['PENSIONADO_INVALIDEZ_PARCIAL'], sinAportes, '1'],
  ])('tipo de trabajador: %s', (_caso, nacimiento, condiciones, conceptos, tipo) => {
    const { campo, fila } = generar({
      conceptos,
      enriquecido: desdeBase(nacimiento, condiciones),
    });
    expect(campo(122, 122)).toBe(tipo);
    expect(fila.advertencias).toEqual([]);
  });

  it('a quien cumple 65 después del día 1 lo trata como activo', () => {
    const { fila } = generar({ conceptos: sinAportes, enriquecido: desdeBase('1961-09-02') });
    expect(fila.advertencias[0].mensaje).toContain('no trae SIS');
  });

  it('con invalidez parcial exige los aportes de la reforma y rechaza el SIS', () => {
    const enriquecido = desdeBase('1990-01-01', ['PENSIONADO_INVALIDEZ_PARCIAL']);
    const { fila } = generar({ conceptos: [AFP, SALUD, SIS, MUTUAL], enriquecido });
    expect(fila.advertencias.map((a) => a.mensaje)).toEqual([
      expect.stringContaining('no trae expectativa de vida y rentabilidad protegida'),
      expect.stringContaining('trae SIS y no corresponde'),
    ]);
  });

  it('el SANNA solo no cubre el seguro de accidentes, tampoco en un pensionado', () => {
    for (const enriquecido of [{}, { pensionado: true }]) {
      const { fila } = generar({ conceptos: [AFP, SALUD, SIS, SANNA, CRP, CEV], enriquecido });
      expect(fila.advertencias[0].mensaje).toContain('seguro de accidentes del trabajo');
    }
  });

  it('no pide agregar a mano el aporte que ya bloquea para recalcular', () => {
    const { fila } = generar({
      conceptos: [AFP, SALUD, SIS, MUTUAL, CRP, concepto('Expectativa de vida', null, 7_200)],
    });
    expect(fila.advertencias).toHaveLength(1);
    expect(fila.advertencias[0]).toMatchObject({ recalcular: true });
  });

  it('bloquea si no se conoce la mutual de la empresa', () => {
    const { archivo } = generar({ mutual: null });
    expect(archivo.listoParaEnvio105).toBe(false);
    expect(archivo.advertencias[0]).toMatchObject({
      nivel: 'bloqueo',
      mensaje: 'Indique la mutual de la empresa.',
      empresa: true,
    });
  });

  it.each([
    [120_000, '00070000', '00050000'],
    [50_000, '00050000', '00000000'],
  ])('con Isapre reparte el plan de %i entre 7 % y adicional', (plan, legal, adicional) => {
    const { campo, fila } = generar({
      conceptos: [
        ...COMPLETOS.filter((c) => c !== SALUD),
        concepto('Cotización salud', '3143', plan - 1_000, 'descuento'),
        concepto('Salud voluntaria', '3144', 1_000, 'descuento'),
      ],
      catalogo: [{ codigoLre: '3143', campoArchivo: 70 }],
      enriquecido: { saludTipo: 'ISAPRE', codigoSalud: '01' },
    });
    expect(campo(642, 642)).toBe('1'); // 78
    expect(campo(643, 650)).toBe(String(plan).padStart(8, '0')); // 79
    expect(campo(651, 658)).toBe(legal); // 80
    expect(campo(659, 666)).toBe(adicional); // 81
    expect(campo(608, 615)).toBe('00000000'); // 74 no se toca
    expect(fila.advertencias).toEqual([]);
  });

  const licencia = (cantidad: number): NovedadMensual =>
    ({
      periodo: '2026-09',
      categoria: 'licencia_permiso',
      codigoMotivoAusencia: 'LICENCIA_MEDICA',
      estado: 'aprobada',
      cantidad,
      unidad: 'dias',
      fechaEvento: '2026-09-01',
    }) as NovedadMensual;
  const conSis = (monto: number) => [
    ...COMPLETOS.filter((c) => c !== SIS),
    ...(monto ? [concepto('SIS empleador', '4155', monto)] : []),
  ];

  // Base 500.000 + RIMA 500.000 (1.000.000 / 30 × 15), SIS 1,78 % = 17.800.
  it.each([
    ['coincide', 17_800, 500_000, 15, false],
    ['está dentro de la tolerancia', 17_810, 500_000, 15, false],
    ['usó otra renta', 8_900, 500_000, 15, true],
    ['es de mes completo y no hay SIS', 0, 0, 30, true],
  ])('licencia: el SIS %s', (_caso, sis, base, dias, bloquea) => {
    const { fila } = generar({
      conceptos: conSis(sis),
      baseImponible: base,
      novedades: [licencia(dias)],
      rentaMesAnterior: 1_000_000,
      tasaSis: 0.0178,
    });
    expect(fila.advertencias.some((a) => a.mensaje.includes('otra renta'))).toBe(bloquea);
  });

  it('con licencia y sin renta del mes anterior pide completar el dato', () => {
    const { fila } = generar({ novedades: [licencia(15)], tasaSis: 0.0178 });
    expect(fila.advertencias).toEqual([
      expect.objectContaining({
        nivel: 'revision',
        mensaje: expect.stringContaining('Complete ese campo en Previred'),
      }),
    ]);
  });

  describe('seguro de cesantía (M15)', () => {
    const AFC = concepto('Seguro de cesantía', '3151', 30_000, 'descuento');
    const AFC_EMPRESA = concepto('AFC empleador', '4151', 120_000);
    const sueldo = (monto: number, clasificacion = 'haber_imponible_tributable') => ({
      ...concepto('Sueldo base', '2101', monto, 'haber'),
      clasificacion,
    });

    it.each([
      ['entre los dos topes informa todo el sueldo', 5_000_000, '05000000'],
      ['sobre el tope de cesantía informa ese tope', 7_000_000, '05500000'],
    ])('%s', (_caso, monto, esperado) => {
      const { campo } = generar({
        baseImponible: 3_700_000,
        conceptos: [
          ...COMPLETOS,
          AFC,
          AFC_EMPRESA,
          sueldo(monto),
          sueldo(200_000, 'haber_no_imponible'),
        ],
        empresa: { topeCesantia: 5_500_000 },
      });
      expect(campo(175, 182)).toBe('03700000'); // 27: tope AFP
      expect(campo(806, 813)).toBe(esperado); // 100
    });

    // AFC y formato 105 (campos 100 a 102): 102 = 100 × tasa, con tolerancia 0.
    // 600.000 del mes + 900.000 ÷ 30 × 10 de licencia = 900.000.
    it.each([
      ['al día', 'INDEFINIDO', '2020-01-01', 3_600, 21_600, false],
      ['calculada sin los días de licencia', 'INDEFINIDO', '2020-01-01', 3_600, 14_400, true],
      ['11 años', 'INDEFINIDO', '2010-01-01', 0, 7_200, false],
      ['plazo fijo', 'PLAZO_FIJO', '2026-01-01', 0, 27_000, false],
      ['plazo fijo sin los días de licencia', 'PLAZO_FIJO', '2026-01-01', 0, 18_000, true],
    ])('con licencia: %s', (_caso, tipoContrato, fechaIngreso, persona, empresa, bloquea) => {
      const base = 600_000;
      const { campo, fila } = generar({
        baseImponible: base,
        novedades: [licencia(10)],
        rentaMesAnterior: 900_000,
        rentaCesantia: 900_000,
        enriquecido: { tipoContrato, fechaIngreso, seguroCesantia: true },
        conceptos: [
          ...COMPLETOS,
          { ...AFC, monto: persona },
          { ...AFC_EMPRESA, monto: empresa },
          sueldo(base),
        ],
      });
      expect(campo(806, 813)).toBe('00900000'); // 100
      expect(fila.advertencias.some((a) => a.mensaje.includes('días de licencia'))).toBe(bloquea);
    });

    it.each([
      ['con mutual y sin caja', '01', null],
      ['sin mutual y con caja', null, '01'],
    ])('la empresa %s informa la misma renta de cesantía', (_caso, mutual, caja) => {
      const { campo } = generar({
        baseImponible: 600_000,
        novedades: [licencia(10)],
        rentaMesAnterior: 900_000,
        rentaCesantia: 900_000,
        conceptos: [...COMPLETOS, { ...AFC_EMPRESA, monto: 21_600 }, sueldo(600_000)],
        mutual,
        caja,
      });
      expect(campo(806, 813)).toBe('00900000');
    });

    it('la renta de cesantía con licencia no pasa su tope', () => {
      const { campo } = generar({
        baseImponible: 600_000,
        novedades: [licencia(10)],
        rentaMesAnterior: 900_000,
        rentaCesantia: 900_000,
        conceptos: [...COMPLETOS, { ...AFC_EMPRESA, monto: 19_200 }, sueldo(600_000)],
        empresa: { topeCesantia: 800_000 },
      });
      expect(campo(806, 813)).toBe('00800000');
    });

    // Renta del contrato, o rectificación que cambia los días de licencia: 21.600 ÷ 2,4 % = 900.000.
    it.each([
      ['trae los días de licencia', 21_600, '00900000'],
      ['calza con la renta del mes', 14_400, '00600000'],
    ])('sin renta anterior, si el aporte %s', (_caso, empresa, esperado) => {
      const { campo } = generar({
        baseImponible: 600_000,
        conceptos: [...COMPLETOS, { ...AFC_EMPRESA, monto: empresa }, sueldo(600_000)],
        enriquecido: { tipoContrato: 'INDEFINIDO', seguroCesantia: true },
      });
      expect(campo(806, 813)).toBe(esperado);
    });

    it('bloquea la licencia de mes completo que no trae el aporte de la empresa', () => {
      const { fila } = generar({
        baseImponible: 0,
        novedades: [licencia(30)],
        rentaMesAnterior: 900_000,
        rentaCesantia: 900_000,
        enriquecido: { tipoContrato: 'INDEFINIDO', seguroCesantia: true },
        conceptos: COMPLETOS,
      });
      expect(fila.advertencias.some((a) => a.mensaje.includes('días de licencia'))).toBe(true);
    });

    it('sin seguro no informa renta, aunque la ficha diga que lo tiene', () => {
      const { campo } = generar({ enriquecido: { seguroCesantia: true } });
      expect(campo(806, 813)).toBe('00000000');
    });
  });

  it('bloquea una diferencia a la baja en la salud de isapre', () => {
    const { fila } = generar({
      conceptos: [concepto('Salud', '3143', -5_000)],
      enriquecido: { saludTipo: 'ISAPRE' },
    });
    expect(fila.advertencias.some((a) => a.mensaje.includes('diferencias a la baja'))).toBe(true);
  });

  describe('trabajo pesado (campos 37 a 39)', () => {
    const pesado = (persona: number, empresa: number) => [
      ...COMPLETOS,
      concepto('Trabajo pesado', '3154', persona, 'descuento'),
      concepto('Trabajo pesado empleador', '4154', empresa),
    ];

    it.each([
      ['PESADO', 20_000, '04,00', '040000'],
      ['MENOS_PESADO', 10_000, '02,00', '020000'],
    ])('%s informa el puesto, la tasa y lo de ambos', (tipo, parte, tasa, total) => {
      const { campo, fila, linea } = generar({
        conceptos: pesado(parte, parte),
        enriquecido: { tipoTrabajoPesado: tipo, cargo: 'Operadora de martillo' },
      });
      expect(linea.length).toBe(861);
      expect(campo(251, 290).trimEnd()).toBe('Operadora de martillo');
      expect(campo(291, 295)).toBe(tasa);
      expect(campo(296, 301)).toBe(total);
      expect(fila.advertencias).toEqual([]);
    });

    it.each([
      ['con mutual y sin caja', '01', '00'],
      ['con ISL y sin caja', '00', '00'],
      ['con mutual y con caja', '01', '01'],
    ])('la empresa %s informa lo mismo', (_caso, mutual, caja) => {
      const { campo } = generar({
        conceptos: pesado(20_000, 20_000),
        enriquecido: { tipoTrabajoPesado: 'PESADO', cargo: 'Minera' },
        mutual,
        caja,
      });
      expect(campo(291, 301)).toBe('04,00040000');
    });

    it('informa renta por tasa aunque el redondeo de cada parte dé un peso distinto', () => {
      // 1.000.030 × 2 % = 20.000,6 → 20.001 cada parte; × 4 % = 40.001,2 → 40.001.
      const { campo, fila } = generar({
        baseImponible: 1_000_030,
        conceptos: pesado(20_001, 20_001),
        enriquecido: { tipoTrabajoPesado: 'PESADO', cargo: 'Minera' },
      });
      expect(campo(296, 301)).toBe('040001');
      expect(fila.advertencias).toEqual([]);
    });

    it('sin la calificación en la copia, la tasa sale del monto', () => {
      const { campo } = generar({
        conceptos: pesado(10_000, 10_000),
        enriquecido: { cargo: 'Minera' },
      });
      expect(campo(291, 295)).toBe('02,00');
    });

    it.each([
      ['falta la parte de la empresa', 1_000_000, pesado(20_000, 0), true],
      ['la liquidación no lo trae', 1_000_000, COMPLETOS, true],
      ['la rectificación no trae renta', 0, pesado(20_000, 20_000), undefined],
    ])('bloquea si %s', (_caso, baseImponible, conceptos, recalcular) => {
      const { fila } = generar({
        baseImponible,
        conceptos,
        enriquecido: { tipoTrabajoPesado: 'PESADO', cargo: 'Minera' },
      });
      const aviso = fila.advertencias.find((a) => a.mensaje.includes('trabajo pesado'));
      expect(aviso?.nivel).toBe('bloqueo');
      expect(aviso?.recalcular).toBe(recalcular);
    });

    it('no lo exige a un pensionado (SP, oficio 1.476 de 2016)', () => {
      const { fila } = generar({
        enriquecido: { tipoTrabajoPesado: 'PESADO', cargo: 'Minera', pensionado: true },
      });
      expect(fila.advertencias.some((a) => a.mensaje.includes('trabajo pesado'))).toBe(false);
    });

    it('usa el cargo de la liquidación si falta en la ficha', () => {
      const { campo } = generar({
        conceptos: pesado(20_000, 20_000),
        enriquecido: { tipoTrabajoPesado: 'PESADO' },
      });
      expect(campo(251, 290).trimEnd()).toBe('Analista');
    });

    it('sin trabajo pesado deja los campos vacíos', () => {
      const { campo } = generar();
      expect(campo(251, 301)).toBe(' '.repeat(40) + '0'.repeat(11));
    });
  });

  describe('APV individual (campos 40 a 44)', () => {
    const APV_FICHA = { codigoInstitucion: '237', codigoFormaPago: '1', depositoConvenido: 0 };
    const apv = (monto = 50_000, codigoLre: string | null = '3156', nombre = 'APV régimen B') => ({
      ...concepto(nombre, '', monto, 'descuento'),
      codigoLre,
    });

    it.each([
      ['régimen A', '3155', 'APV régimen A'],
      ['régimen B', '3156', 'APV régimen B'],
      ['sin régimen', null, 'APV'],
    ])('%s: institución, forma de pago y monto', (_caso, codigoLre, nombre) => {
      const { campo, fila } = generar({
        conceptos: [...COMPLETOS, apv(50_000, codigoLre, nombre)],
        enriquecido: { apv: APV_FICHA },
      });
      expect(campo(302, 304)).toBe('237');
      expect(campo(305, 324).trim()).toBe('');
      expect(campo(325, 325)).toBe('1');
      expect(campo(326, 333)).toBe('00050000');
      expect(campo(334, 341)).toBe('00000000');
      expect(fila.advertencias).toEqual([]);
      expect(fila.cotizaciones).toContainEqual({ nombre, monto: 50_000, aporteEmpresa: false });
    });

    it.each([
      ['no hay APV en la ficha', null, 'la institución y la forma de pago'],
      [
        'la institución es «No cotiza»',
        { ...APV_FICHA, codigoInstitucion: '000' },
        'la institución',
      ],
      ['falta la forma de pago', { ...APV_FICHA, codigoFormaPago: null }, 'la forma de pago'],
    ])('bloquea el monto si %s', (_caso, ficha, texto) => {
      const { archivo, fila } = generar({
        conceptos: [...COMPLETOS, apv()],
        enriquecido: { apv: ficha },
      });
      expect(archivo.listoParaEnvio105).toBe(false);
      expect(fila.advertencias).toEqual([
        expect.objectContaining({ nivel: 'bloqueo', seccion: 'prevision' }),
      ]);
      expect(fila.advertencias[0].mensaje).toContain(`falta ${texto}.`);
    });

    it.each([
      ['AFP', false],
      ['INP', true],
    ] as const)('forma indirecta con régimen %s: bloquea %s', (regimenPrevisional, bloquea) => {
      const { fila } = generar({
        conceptos: [...COMPLETOS, apv()],
        enriquecido: { regimenPrevisional, apv: { ...APV_FICHA, codigoFormaPago: '2' } },
      });
      expect(fila.advertencias.some((a) => a.mensaje.includes('forma directa'))).toBe(bloquea);
    });

    it('suma dos descuentos y avisa que pueden ser de instituciones distintas', () => {
      const { campo, fila } = generar({
        conceptos: [...COMPLETOS, apv(), apv(20_000, '3155')],
        enriquecido: { apv: APV_FICHA },
      });
      expect(campo(326, 333)).toBe('00070000');
      expect(fila.advertencias).toEqual([expect.objectContaining({ nivel: 'revision' })]);
    });

    it('avisa del depósito convenido y no lo informa: la nómina no lo calcula', () => {
      const { campo, fila } = generar({
        enriquecido: { apv: { ...APV_FICHA, depositoConvenido: 30_000 } },
      });
      expect(campo(302, 341)).toBe('000' + ' '.repeat(20) + '0'.repeat(17));
      expect(fila.advertencias).toEqual([expect.objectContaining({ nivel: 'revision' })]);
      expect(fila.advertencias[0].mensaje).toContain('depósito convenido');
    });

    it('bloquea una diferencia a la baja', () => {
      const { fila } = generar({
        conceptos: [...COMPLETOS, apv(-5_000)],
        enriquecido: { apv: APV_FICHA },
      });
      expect(fila.advertencias.some((a) => a.mensaje.includes('diferencias a la baja'))).toBe(true);
    });

    it('el APV colectivo sigue sin ir en el archivo y se avisa', () => {
      const { campo, fila } = generar({
        conceptos: [...COMPLETOS, apv(10_000, '3157', 'Ahorro previsional voluntario colectivo')],
        enriquecido: { apv: APV_FICHA },
      });
      expect(campo(326, 333)).toBe('00000000');
      expect(fila.advertencias[0].mensaje).toContain('no va en el archivo');
    });
  });

  describe('asignación familiar (M14)', () => {
    const ASIGNACION = concepto('Asignación familiar', '2311', 13_870, 'haber');

    it('informa la letra del tramo con que se pagó', () => {
      const { campo, fila } = generar({
        conceptos: [...COMPLETOS, ASIGNACION],
        enriquecido: { cargasSimples: 1, tramoAsignacionFamiliar: 'B' },
      });
      expect(campo(149, 149)).toBe('B'); // 18
      expect(campo(154, 159)).toBe('013870'); // 22
      expect(campo(600, 607)).toBe('00013870'); // 73, sin caja
      expect(fila.advertencias).toEqual([]);
    });

    it.each([null, '01'])('bloquea la retroactiva sin tramo (caja: %s)', (caja) => {
      const { fila } = generar({
        conceptos: [concepto('Asignación familiar retroactiva', '2311', 13_870, 'haber')],
        catalogo: [{ codigoLre: '2311', campoArchivo: 23 }],
        caja,
      });
      expect(fila.advertencias.some((a) => a.mensaje.includes('no se conoce su tramo'))).toBe(true);
    });

    it('bloquea el monto sin tramo: Previred lo rechaza con D', () => {
      const { fila } = generar({ conceptos: [...COMPLETOS, ASIGNACION] });
      expect(fila.advertencias).toEqual([
        expect.objectContaining({ nivel: 'bloqueo', seccion: 'laboral' }),
      ]);
    });

    it.each([
      [1, 'B', 'B'],
      [0, 'B', 'D'],
      [2, null, 'D'],
    ])('ficha con %i cargas y tramo %s', (cargas, tramo, letra) => {
      const base = {
        id_persona: 1,
        id_contrato: 1,
        rut: null,
        dv: null,
        apellido_paterno: null,
        apellido_materno: null,
        nombres: null,
        sexo: null,
        id_pais: null,
        pais: null,
        tipo_prevision: null,
        regimen_previsional_nombre: null,
        afp_nombre: null,
        tipo_jornada_nombre: null,
        tipo_trabajador_nombre: null,
        salud_tipo: null,
        salud_nombre_full: null,
        seguro_cesantia: null,
        cargas,
      };
      const ficha = { tramoAsignacionFamiliar: tramo };
      expect(mapearFilaPersonaFactores(base, null, new Set(), ficha)?.tramoAsignacionFamiliar).toBe(
        letra,
      );
    });

    it('separa simples, maternales e inválidas en los campos 19 a 21', () => {
      const { linea, archivo } = generar({
        enriquecido: {
          cargasSimples: 2,
          cargasMaternales: 1,
          cargasInvalidas: 1,
          tramoAsignacionFamiliar: 'A',
        },
      });
      expect(linea).toContain('A0211');
      expect(archivo.advertencias).toEqual([]);
    });

    it('avisa si hay más cargas de un tipo que las que acepta el archivo', () => {
      const { linea, archivo } = generar({
        enriquecido: { cargasSimples: 0, cargasInvalidas: 2, tramoAsignacionFamiliar: 'A' },
      });
      expect(linea).toContain('A0001');
      expect(archivo.listoParaEnvio105).toBe(true);
      expect(archivo.advertencias).toEqual([
        expect.objectContaining({
          nivel: 'revision',
          mensaje: expect.stringContaining('tiene 2 cargas inválidas'),
        }),
      ]);
    });
  });

  describe('caja de compensación (M17)', () => {
    const CREDITO = concepto('Crédito social', '3110', 25_000, 'descuento');

    it('reparte la salud, informa el crédito y lo suma a lo que se paga', () => {
      const { campo, fila } = generar({
        caja: '01',
        empresa: { tasaSaludCcaf: 0.042 },
        conceptos: [...COMPLETOS, CREDITO],
      });
      expect(campo(576, 583)).toBe('00028000'); // 70
      expect(campo(675, 676)).toBe('01'); // 83
      expect(campo(677, 684)).toBe('01000000'); // 84
      expect(campo(685, 692)).toBe('00025000'); // 85
      expect(campo(725, 732)).toBe('00042000'); // 90
      expect(fila.advertencias).toEqual([]);
      expect(fila.cotizaciones).toContainEqual(
        expect.objectContaining({ nombre: 'Crédito social', monto: 25_000 }),
      );
    });

    it('bloquea si falta la parte de la caja o si la caja no se reconoce', () => {
      expect(generar({ caja: '01' }).fila.advertencias[0]).toMatchObject({ nivel: 'bloqueo' });
      const { archivo } = generar({ caja: null });
      expect(archivo.listoParaEnvio105).toBe(false);
      expect(archivo.advertencias[0].mensaje).toContain('caja de compensación');
    });

    it('sin caja avisa que el crédito no va en el archivo', () => {
      const { campo, fila } = generar({ conceptos: [...COMPLETOS, CREDITO] });
      expect(campo(685, 692)).toBe('00000000');
      expect(fila.advertencias).toEqual([expect.objectContaining({ nivel: 'revision' })]);
    });
  });

  it('agrega una línea 01 por cada otro movimiento, sin repetir días ni montos (M12)', () => {
    const { archivo, fila, linea } = generar({
      novedades: [licencia(10)],
      rentaMesAnterior: 1_000_000,
      enriquecido: {
        tipoContrato: 'PLAZO_FIJO',
        fechaIngreso: '2026-09-01',
        fechaRetiro: '2026-09-25',
      },
    });
    const lineas = archivo.contenido.split('\r\n').filter(Boolean);
    expect(lineas.map((l) => l.length)).toEqual([861, 861, 861]);
    const campos = lineas.map((l) => [l.slice(124, 126), l.slice(126, 128), l.slice(128, 148)]);
    expect(campos).toEqual([
      ['00', '03', '01-09-202610-09-2026'],
      ['01', '07', '01-09-2026          '],
      ['01', '02', '          25-09-2026'],
    ]);
    expect(lineas[1].slice(0, 122)).toBe(linea.slice(0, 122));
    expect(lineas[1].slice(122, 124)).toBe('00'); // 13
    expect(lineas[1].slice(172, 174)).toBe('33'); // 26
    // 27 a 74, 84 a 92 y 97 a 102: ninguna renta ni monto.
    for (const [inicio, fin] of [
      [174, 214],
      [534, 562],
      [567, 615],
      [676, 748],
      [756, 784],
      [786, 829],
    ]) {
      expect(lineas[1].slice(inicio, fin)).toMatch(/^0*$/);
    }
    expect(archivo).toMatchObject({ totalLineas: 3, totalTrabajadores: 1 });
    expect(archivo.listoParaEnvio105).toBe(true);
    expect(fila.otrosMovimientos).toEqual([
      { codigo: 7, desde: '01-09-2026', hasta: '' },
      { codigo: 2, desde: '', hasta: '25-09-2026' },
    ]);
  });

  it('bloquea las diferencias a la baja en vez de informarlas en 0', () => {
    const { archivo, fila } = generar({
      conceptos: [
        ...COMPLETOS.filter((c) => c !== AFP),
        concepto('AFP', '3141', -5_000, 'descuento'),
      ],
    });
    expect(fila.advertencias[0]).toMatchObject({
      nivel: 'bloqueo',
      mensaje: expect.stringContaining('montos negativos'),
    });
    expect(archivo.listoParaEnvio105).toBe(false);
  });

  it.each([
    ['AFP', 'AFP'],
    ['IPS', 'INP'],
    ['SIP', 'SIP'],
    ['NINGUNA', 'SIP'],
  ] as const)('campo 11: régimen %s se informa como %s', (regimenPrevisional, codigo) => {
    expect(generar({ enriquecido: { regimenPrevisional } }).campo(119, 121)).toBe(codigo);
  });
});
