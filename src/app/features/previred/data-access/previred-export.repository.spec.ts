import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpresasRepository } from '../../empresas/data-access/empresas.repository';
import { PreviredExportRepository } from './previred-export.repository';

/** Cliente mínimo: cada tabla responde lo indicado, con o sin filtros. */
function cliente(tablas: Record<string, unknown>) {
  return {
    from: vi.fn((tabla: string) => {
      const respuesta = Promise.resolve({ data: tablas[tabla] ?? null, error: null });
      const cadena = {
        select: () => cadena,
        eq: () => cadena,
        in: () => cadena,
        maybeSingle: () => respuesta,
        then: respuesta.then.bind(respuesta),
      };
      return cadena;
    }),
  };
}

function crear(tablas: Record<string, unknown>, datosMutual: unknown = null) {
  TestBed.configureTestingModule({
    providers: [
      PreviredExportRepository,
      { provide: SUPABASE_CLIENT, useValue: cliente(tablas) },
      {
        provide: EmpresaActivaService,
        useValue: { asegurarCargada: () => Promise.resolve({ idEmpresa: 1 }) },
      },
      {
        provide: EmpresasRepository,
        useValue: { obtenerDatosLey16744: () => Promise.resolve(datosMutual) },
      },
    ],
  });
  return TestBed.inject(PreviredExportRepository);
}

const empresa = (cambios: Record<string, unknown> = {}) => ({
  id_empresa: 1,
  aplica_ley_16744: true,
  id_organismo_administrador_ley_16744: 5,
  tasa_adicional_diferenciada: 0,
  vigencia_inicio: null,
  vigencia_fin: null,
  ...cambios,
});

describe('PreviredExportRepository: parámetros de la empresa', () => {
  it.each([
    ['mutual de la empresa', empresa(), 'ACHS', '01'],
    ['ISL', empresa(), 'ISL', '00'],
    ['sin mutual asociada, como el motor', empresa({ aplica_ley_16744: false }), 'ACHS', '00'],
    ['mutual que no se reconoce', empresa(), 'OTRA', null],
    ['sin organismo', empresa({ id_organismo_administrador_ley_16744: null }), 'ACHS', null],
    ['sin datos de la empresa', null, 'ACHS', null],
  ])('código de mutual: %s', async (_caso, datos, codigo, esperado) => {
    const repo = crear({ organismo_administrador_ley_16744: { codigo } }, datos);
    expect((await repo.obtenerParametrosEmpresaPrevired('2026-09')).codigoMutual).toBe(esperado);
  });

  it('lee las condiciones activas del contrato de cada trabajador', async () => {
    const repo = crear({
      vw_persona_factores: [{ id_persona: 10, id_contrato: 20, fecha_nacimiento: '1990-01-01' }],
      tipo_condicion_trabajador: [{ id_tipo_condicion_trabajador: 3, codigo: 'PENSIONADO' }],
      persona_condicion_trabajador: [{ id_contrato: 20, id_tipo_condicion_trabajador: 3 }],
    });
    const { porPersona } = await repo.obtenerTrabajadoresEnriquecidos([10], new Map());
    expect(porPersona.get(10)).toMatchObject({
      fechaNacimiento: '1990-01-01',
      pensionado: true,
      pensionadoInvalidezParcial: false,
    });
  });

  it('declara la AFP, las cargas y el tramo con que se calculó, no los de la ficha de hoy (M22)', async () => {
    const repo = crear({
      vw_persona_factores: [
        {
          id_persona: 10,
          id_contrato: 20,
          nombres: 'Ana María',
          tipo_prevision: 'AFP',
          afp_nombre: 'Modelo',
          cargas: 0,
        },
      ],
      tipo_condicion_trabajador: [{ id_tipo_condicion_trabajador: 3, codigo: 'PENSIONADO' }],
      persona_condicion_trabajador: [{ id_contrato: 20, id_tipo_condicion_trabajador: 3 }],
    });
    const { porPersona } = await repo.obtenerTrabajadoresEnriquecidos(
      [10],
      new Map(),
      new Map([
        [
          10,
          {
            idPersona: 10,
            idContrato: 20,
            resumen: { nombres: 'Ana', tipo_prevision: 'AFP', afp_nombre: 'Habitat', cargas: 1 },
            tramoAsignacionFamiliar: 'B',
            condiciones: new Set<string>(),
          },
        ],
      ]),
    );
    expect(porPersona.get(10)).toMatchObject({
      nombres: 'Ana María',
      codigoAfp: '05',
      cargasSimples: 1,
      tramoAsignacionFamiliar: 'B',
      pensionado: false,
    });
  });

  describe('trabajo pesado y APV', () => {
    const catalogos = {
      institucion_apv: [
        { id_institucion_apv: 2, codigo: '003' },
        { id_institucion_apv: 31, codigo: '237' },
      ],
      forma_pago_apv: [
        { id_forma_pago_apv: 1, codigo: '1' },
        { id_forma_pago_apv: 2, codigo: '2' },
      ],
    };
    const apv = (id_apv: number, id_institucion_apv: number, id_forma_pago_apv: number) => ({
      id_apv,
      id_contrato: 20,
      id_institucion_apv,
      id_forma_pago_apv,
      deposito_convenido_apvi: 50_000,
    });
    const hoy = {
      ...catalogos,
      vw_persona_factores: [{ id_persona: 10, id_contrato: 20 }],
      contrato: [{ id_contrato: 20, cargo: 'Minera', tipo_trabajo_pesado: 'PESADO' }],
      apv: [apv(9, 31, 1), apv(3, 2, 2)],
    };

    it('sin copia usa la ficha de hoy y el último APV del contrato, como el motor', async () => {
      const { porPersona } = await crear(hoy).obtenerTrabajadoresEnriquecidos([10], new Map());
      expect(porPersona.get(10)).toMatchObject({
        cargo: 'Minera',
        tipoTrabajoPesado: 'PESADO',
        apv: { codigoInstitucion: '237', codigoFormaPago: '1', depositoConvenido: 50_000 },
      });
    });

    it('con copia usa lo guardado al calcular', async () => {
      const { porPersona } = await crear(hoy).obtenerTrabajadoresEnriquecidos(
        [10],
        new Map(),
        new Map([
          [
            10,
            {
              idPersona: 10,
              idContrato: 20,
              resumen: {},
              tramoAsignacionFamiliar: null,
              condiciones: new Set<string>(),
              cotizacionesExtra: {
                cargo: 'Soldadora',
                tipoTrabajoPesado: 'MENOS_PESADO',
                apv: apv(3, 2, 2),
              },
            },
          ],
        ]),
      );
      expect(porPersona.get(10)).toMatchObject({
        cargo: 'Soldadora',
        tipoTrabajoPesado: 'MENOS_PESADO',
        apv: { codigoInstitucion: '003', codigoFormaPago: '2' },
      });
    });
  });

  it.each([
    ['LOS_ANDES', '01'],
    ['OTRA', null],
  ])('caja %s', async (codigo, esperado) => {
    const repo = crear({
      parametros_generales_cliente: { id_ccaf_entidad: 1 },
      ccaf_entidad: { codigo },
    });
    expect((await repo.obtenerParametrosEmpresaPrevired('2026-09')).codigoCcaf).toBe(esperado);
  });

  it.each([
    ['confirmó que no tiene', { observacion_reconciliacion: 'Sin caja de compensación' }, '00'],
    ['confirmó el mes sin elegir caja', { observacion_reconciliacion: null }, null],
    ['no confirmó el mes', null, null],
  ])('sin caja solo si la empresa %s', async (_caso, fila, esperado) => {
    const repo = crear({
      parametros_generales_cliente: fila && { id_ccaf_entidad: null, ...fila },
    });
    expect((await repo.obtenerParametrosEmpresaPrevired('2026-09')).codigoCcaf).toBe(esperado);
  });
});
