import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { mapFichaRawToPayload } from '../mappers/empleado-ficha-payload.mapper';
import { EMPTY_EMPLEADO_FORM_CATALOGOS } from '../models/empleado-catalogos.model';
import type { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import { EmpleadosRepository } from './empleados.repository';

const PERFIL_ADULTO = {
  id_persona: 10,
  periodo: '2026-11',
  edad_periodo: 19,
  tramo_edad_laboral: 'ADULTO_18_65',
  es_menor_18: false,
  es_adulto_18_65: true,
};

function crear(perfil: { data: unknown[] | null; error: { message: string } | null }) {
  const escrituras: Record<string, unknown>[] = [];
  const from = (tabla: string) => ({
    update: (datos: Record<string, unknown>) => ({
      eq: async () => {
        if (tabla === 'persona') escrituras.push(datos);
        return { error: null };
      },
    }),
  });
  const rpc = vi.fn().mockResolvedValue(perfil);
  TestBed.configureTestingModule({
    providers: [
      EmpleadosRepository,
      { provide: SUPABASE_CLIENT, useValue: { from, rpc } },
      { provide: EmpresaActivaService, useValue: {} },
    ],
  });
  const repository = TestBed.inject(EmpleadosRepository);
  // Aquí interesa lo que se escribe en `persona`; el contrato y la relectura quedan fuera.
  const interno = repository as unknown as Record<string, () => Promise<unknown>>;
  for (const metodo of [
    'actualizarContratoDesdePayload',
    'upsertContratoCentroCostoDesdePayload',
    'upsertRemuneracionDesdePayload',
    'upsertSemanaCorridaDesdePayload',
    'upsertZonaExtremaDesdePayload',
    'reemplazarCondicionesTrabajador',
    'upsertCuentaBancariaDesdePayload',
    'obtenerPorId',
  ]) {
    vi.spyOn(interno, metodo).mockResolvedValue(null);
  }
  vi.spyOn(interno, 'ensureContratoId').mockResolvedValue(20);
  vi.spyOn(interno, 'fetchPasosAltaAvanzada').mockResolvedValue(new Map());
  return { repository, escrituras, rpc };
}

function payload(cambios: Partial<CrearEmpleadoPayload> = {}): CrearEmpleadoPayload {
  const { formValue } = fichaDePrueba();
  return {
    ...mapFichaRawToPayload(formValue as unknown as Parameters<typeof mapFichaRawToPayload>[0], {
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      entidadesSalud: [{ value: 1, label: 'Fonasa', tipo: 'FONASA' }],
    }),
    ...cambios,
  };
}

const ingresoSiendoMenor = { fechaNacimiento: '2007-06-01', fechaIngreso: '2024-01-01' };

describe('EmpleadosRepository.guardarSeccionFicha', () => {
  it('la sección laboral guarda también las cargas y su tramo', async () => {
    const { repository, escrituras } = crear({ data: [], error: null });

    await repository.guardarSeccionFicha(
      10,
      'laboral',
      payload({ cargas: 2, cargasInvalidas: 1, idTramoCarga: 3 }),
    );

    expect(escrituras).toContainEqual({
      cargas: 2,
      cargas_maternales: 0,
      cargas_invalidas: 1,
      id_tramo_carga: 3,
    });
  });

  it('consulta el perfil del período solo de quien ingresó siendo menor', async () => {
    const { repository, rpc } = crear({ data: [PERFIL_ADULTO], error: null });

    await repository.guardarSeccionFicha(10, 'pago', payload(), '2026-11');
    expect(rpc).not.toHaveBeenCalled();

    await repository.guardarSeccionFicha(10, 'pago', payload(ingresoSiendoMenor), '2026-11');
    expect(rpc).toHaveBeenCalledWith('fn_obtener_perfil_laboral_persona', {
      p_id_persona: 10,
      p_periodo: '2026-11',
    });
  });

  it('quien ingresó siendo menor y ya es adulto conserva su aptitud al guardar', async () => {
    const { repository, escrituras } = crear({ data: [PERFIL_ADULTO], error: null });

    await repository.guardarSeccionFicha(10, 'pago', payload(ingresoSiendoMenor), '2026-11');

    expect(escrituras).toEqual([]);
  });

  it('si el perfil no se puede leer, guarda y queda no apto', async () => {
    const { repository, escrituras } = crear({ data: null, error: { message: 'sin red' } });

    await repository.guardarSeccionFicha(10, 'pago', payload(ingresoSiendoMenor), '2026-11');

    expect(escrituras).toEqual([{ estado_ficha: 'INCOMPLETO', apto_para_remuneraciones: false }]);
  });
});
