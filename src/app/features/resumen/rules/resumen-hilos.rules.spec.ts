import { describe, expect, it } from 'vitest';

import {
  crearNominaResumen,
  type NominaPeriodoResumen,
} from '../../nomina-mensual/models/nomina-periodo.models';
import type { AvanceMes, EtapaMes, IdEtapaMes } from '../../proceso-mes/models/avance-mes.model';
import type { EntradaVencimientos } from '../../vencimientos/models/vencimiento.model';
import { plazosMensuales } from '../../vencimientos/rules/plazos-regla.rules';
import { construirVencimientos } from '../../vencimientos/rules/vencimientos.rules';
import {
  comoOrden,
  construirHilos,
  cuandoVence,
  hitosCalendario,
  queEsLaLinea,
  type EntradaHilos,
} from './resumen-hilos.rules';
import type { ResumenAtencionItem } from './resumen-operativo.rules';

const HOY = '2027-01-11';
const IDS: IdEtapaMes[] = [
  'parametros',
  'movimientos',
  'nomina',
  'liquidaciones',
  'pagos',
  'declaraciones',
];

function avance(datos: Partial<Record<IdEtapaMes, Partial<EtapaMes>>> = {}): AvanceMes {
  const etapas = IDS.map((id): EtapaMes => ({
    id,
    nombre: id,
    titulo: `Revisar ${id}`,
    estado: 'lista',
    nota: '',
    detalle: `Detalle ${id}`,
    pantalla: `/${id}`,
    ruta: `/${id}`,
    accion: 'Ver',
    ...datos[id],
  }));
  return { etapas, listas: 0, siguiente: null };
}

const nomina = (periodo: string, extra: Partial<NominaPeriodoResumen> = {}) =>
  crearNominaResumen({
    id: periodo,
    periodo,
    tipo: 'mensual',
    naturaleza: 'liquidacion_legal',
    estado: 'calculada',
    ...extra,
  });

const atencion = (id: string, cantidad: number): ResumenAtencionItem =>
  ({ id, cantidad, titulo: id, detalle: 'x', ruta: `/a-${id}?filtro=uno` }) as ResumenAtencionItem;

/** Diciembre sin cerrar y enero por pagar, como parte un mes normal. */
function entrada(
  datos: Partial<EntradaVencimientos> = {},
  extra: Partial<EntradaHilos> = {},
): EntradaHilos {
  const vencimientos = construirVencimientos({
    hoy: HOY,
    declaraciones: [
      {
        periodo: '2026-12',
        idNomina: '2026-12',
        sinLiquidaciones: true,
        previredEnviado: false,
        libroEnviado: false,
      },
    ],
    sueldos: [{ periodo: '2027-01', nomina: null, pagados: false }],
    contratos: [],
    vacaciones: [],
    licencias: [],
    ...datos,
  });
  return {
    hoy: HOY,
    vencimientos,
    plazos: plazosMensuales(vencimientos, HOY, true),
    avance: avance(),
    atencion: [],
    nominas: [nomina('2026-12')],
    ...extra,
  };
}

const resumen = (datos: EntradaHilos) =>
  construirHilos(datos).map(({ titulo, listas, espera }) => [
    titulo,
    listas.map((tarea) => tarea.titulo),
    espera?.titulo ?? null,
  ]);

describe('construirHilos', () => {
  it('sin cerrar diciembre, Previred y el Libro esperan; el cierre se dice una vez', () => {
    const datos = entrada({}, { avance: avance({ pagos: { estado: 'espera' } }) });
    expect(resumen(datos)).toEqual([
      ['Previred de diciembre', ['Cerrar la nómina de diciembre'], 'Declarar Previred'],
      ['Libro de diciembre', [], 'Enviar el Libro'],
      ['Sueldos de enero', ['Pagar los sueldos'], null],
    ]);
    const libro = construirHilos(datos)[1].espera!.espera!;
    expect(libro.cuando).toBe('Cuando se cierre la nómina de diciembre');
    expect(libro.antes?.ruta).toBe('/remuneraciones/nominas/2026-12');
  });

  it('con diciembre liquidado se puede declarar, y cerrar queda para después', () => {
    const datos = entrada(
      {
        declaraciones: [
          {
            periodo: '2026-12',
            idNomina: '2026-12',
            sinLiquidaciones: false,
            previredEnviado: false,
            libroEnviado: true,
          },
        ],
      },
      { nominas: [nomina('2026-12', { estado: 'liquidada' })] },
    );
    const [previred, otro] = construirHilos(datos);
    expect(previred.listas.map((t) => t.titulo)).toEqual([
      'Declarar Previred',
      'Cerrar la nómina de diciembre',
    ]);
    expect(previred.listas[0]).toMatchObject({
      accion: 'Ir a Previred',
      queryParams: { pestana: 'previred', periodo: '2026-12' },
    });
    expect(otro).toBeUndefined();
  });

  it('lo del mes cuelga de los sueldos, en orden, con una sola tarea en espera', () => {
    const datos = entrada(
      {},
      {
        avance: avance({
          nomina: { estado: 'pendiente', titulo: 'Crear la nómina de enero 2027' },
          liquidaciones: { estado: 'espera' },
          pagos: { estado: 'espera' },
        }),
        atencion: [atencion('licencias', 2), atencion('movimientos', 6), atencion('fichas', 1)],
      },
    );
    const sueldos = construirHilos(datos)[2];
    expect(sueldos.listas.map((t) => t.titulo)).toEqual([
      'Completar 1 ficha',
      'Aprobar 6 movimientos',
      'Revisar 2 licencias médicas',
      'Crear la nómina de enero',
    ]);
    expect(sueldos.listas[0]).toMatchObject({ ruta: '/a-fichas', queryParams: { filtro: 'uno' } });
    expect(sueldos.espera?.titulo).toBe('Generar las liquidaciones');
    expect(sueldos.espera?.espera?.antes?.titulo).toBe('Completar 1 ficha');
  });

  it('al pagar muestra el líquido; si depende de autorizar, espera', () => {
    const nominas = [nomina('2027-01', { estado: 'liquidada', totalLiquido: 500 })];
    const pagar = construirHilos(
      entrada({}, { nominas, avance: avance({ pagos: { estado: 'pendiente' } }) }),
    ).find(({ titulo }) => titulo === 'Sueldos de enero');
    expect(pagar?.listas[0].monto).toBe(500);

    const frenado = construirHilos(
      entrada(
        {},
        {
          nominas,
          avance: avance({
            liquidaciones: { estado: 'pendiente' },
            pagos: { estado: 'pendiente', dependeDeOtra: true },
          }),
        },
      ),
    ).find(({ titulo }) => titulo === 'Sueldos de enero');
    expect(frenado?.listas.map((t) => t.id)).toEqual(['liquidaciones']);
    expect(frenado?.espera?.id).toBe('pagos');
  });

  it('lo vencido va primero, con los meses antiguos en una sola fila', () => {
    const datos = entrada(
      {
        recordatorios: [
          { id: 1, titulo: 'Llamar', fecha: '2026-03-02', detalle: null, listo: false },
        ],
      },
      { nominas: [nomina('2026-04'), nomina('2026-10'), nomina('2026-11'), nomina('2026-12')] },
    );
    const [atraso] = construirHilos(datos);
    expect(atraso).toMatchObject({
      tipo: 'atraso',
      titulo: '1 plazo vencido',
      cuando: 'Desde el 2 de marzo de 2026',
    });
    expect(atraso.listas.map((t) => t.titulo)).toEqual([
      'Cerrar la nómina de abril de 2026',
      'Revisar el plazo vencido',
      'Otras 2 nóminas de 2026 sin cerrar',
    ]);
    expect(atraso.listas[0].detalle).toBe('La más antigua de 3 sin cerrar.');
    expect(atraso.listas[2].partes?.map((p) => p.etiqueta)).toEqual(['Octubre', 'Noviembre']);
    expect(atraso.listas[2].partes?.map((p) => p.ruta)).toEqual([
      '/remuneraciones/nominas/2026-10',
      '/remuneraciones/nominas/2026-11',
    ]);
  });

  it('con los sueldos de este mes vencidos, lo que falta pasa al atraso', () => {
    const datos = entrada(
      {
        declaraciones: [],
        sueldos: [
          {
            periodo: '2027-01',
            nomina: { id: 'e', estado: 'liquidada', fechaPago: '2027-01-08' },
            pagados: false,
          },
        ],
      },
      {
        nominas: [],
        avance: avance({ pagos: { estado: 'pendiente', titulo: 'Pagar los sueldos' } }),
      },
    );
    const grupos = construirHilos(datos);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].listas.map((t) => t.titulo)).toEqual([
      'Pagar los sueldos',
      'Revisar el plazo vencido',
    ]);
  });

  it('sin calendario sigue mostrando lo pendiente, también las declaraciones', () => {
    const datos = entrada(
      {},
      {
        plazos: null,
        vencimientos: [],
        nominas: [],
        avance: avance({ declaraciones: { estado: 'pendiente' } }),
      },
    );
    expect(construirHilos(datos)).toMatchObject([
      { titulo: 'Pendiente hoy', cuando: 'Fecha no disponible', listas: [{ id: 'declaraciones' }] },
    ]);
  });

  it('lo que no se pudo leer se dice; lo que el perfil no ve, no', () => {
    const deNomina = (extra: Partial<EtapaMes>) =>
      construirHilos(
        entrada(
          { declaraciones: [] },
          { nominas: [], avance: avance({ nomina: { estado: 'sin-datos', ...extra } }) },
        ),
      );
    expect(deNomina({})[0].listas).toMatchObject([{ falla: true, titulo: 'Detalle nomina' }]);
    expect(deNomina({ sinAcceso: true })).toEqual([]);
  });

  it('cerrar la nómina espera a lo demás y queda como tarea cuando es lo único', () => {
    const cerrar = { estado: 'pendiente', alFinal: true, titulo: 'Cerrar la nómina' } as const;
    const con = (extra: Partial<EtapaMes>) =>
      construirHilos(
        entrada(
          { declaraciones: [] },
          { nominas: [], avance: avance({ nomina: cerrar, pagos: extra }) },
        ),
      )[0];
    expect(con({ estado: 'pendiente' }).espera?.espera?.cuando).toBe('Al terminar lo demás');
    expect(con({}).listas).toMatchObject([{ titulo: 'Cerrar la nómina' }]);
    expect(con({}).listas[0].espera).toBeUndefined();
  });

  it('sin nada pendiente no hay grupos', () => {
    expect(construirHilos(entrada({ declaraciones: [], sueldos: [] }, { nominas: [] }))).toEqual(
      [],
    );
  });
});

describe('textos', () => {
  it('pone la orden en usted y deja igual lo que no es un verbo conocido', () => {
    expect(comoOrden('Cerrar la nómina')).toBe('Cierre la nómina');
    expect(comoOrden('Falta confirmar')).toBe('Falta confirmar');
  });

  it('dice el día, y el mes solo si es otro', () => {
    expect(cuandoVence('2027-01-11', HOY)).toBe('Vence hoy');
    expect(cuandoVence('2027-01-12', HOY)).toBe('Vence mañana');
    expect(cuandoVence('2027-01-13', HOY)).toBe('Miércoles 13, en 2 días');
    expect(cuandoVence('2027-02-15', HOY)).toBe('Lunes 15 de febrero, en 35 días');
  });
});

describe('queEsLaLinea', () => {
  const grupo = {
    id: 'x',
    pronto: false,
    fecha: null,
    listas: [],
    espera: null,
  };

  it('dice a qué plazo corresponde y cuándo vence', () => {
    expect(
      queEsLaLinea({
        ...grupo,
        tipo: 'plazo',
        titulo: 'Previred de diciembre',
        cuando: 'Miércoles 13, en 2 días',
      }),
    ).toBe('Previred de diciembre: miércoles 13, en 2 días');
  });

  it('explica que lo rojo viene de antes de hoy', () => {
    expect(
      queEsLaLinea({
        ...grupo,
        tipo: 'atraso',
        titulo: '29 plazos vencidos',
        cuando: 'Desde el 31 de marzo de 2026',
      }),
    ).toBe('Atrasado de antes de hoy. 29 plazos vencidos: desde el 31 de marzo de 2026');
  });
});

describe('hitosCalendario', () => {
  it('marca lo pendiente y lo cumplido, un hito por día', () => {
    const datos = entrada({
      declaraciones: [
        {
          periodo: '2026-12',
          idNomina: '2026-12',
          sinLiquidaciones: false,
          previredEnviado: true,
          libroEnviado: false,
        },
      ],
    });
    const hitos = hitosCalendario(
      HOY,
      datos.plazos!,
      datos.vencimientos,
      construirHilos({ ...datos, avance: avance({ pagos: { estado: 'espera' } }) }),
    );
    expect(
      hitos.map(({ etiqueta, columna, cumplido, grupo }) => [etiqueta, columna, cumplido, grupo]),
    ).toEqual([
      ['Previred', 2, true, null],
      ['Libro', expect.any(Number), false, 'libro-2026-12'],
      ['Sueldos', 18, false, 'sueldos-2027-01'],
    ]);
  });
});
