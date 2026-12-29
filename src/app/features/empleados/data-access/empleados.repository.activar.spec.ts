import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { mapFichaRawToPayload } from '../mappers/empleado-ficha-payload.mapper';
import { EMPTY_EMPLEADO_FORM_CATALOGOS } from '../models/empleado-catalogos.model';
import type { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import { EmpleadosRepository } from './empleados.repository';

interface Escritura {
  tabla: string;
  datos: Record<string, unknown>;
  filtros: Record<string, unknown>;
}

function crear(errorContrato: { message: string } | null = null) {
  const escrituras: Escritura[] = [];
  const from = (tabla: string) => ({
    update: (datos: Record<string, unknown>) => {
      const filtros: Record<string, unknown> = {};
      escrituras.push({ tabla, datos, filtros });
      const consulta = {
        eq: (columna: string, valor: unknown) => {
          filtros[columna] = valor;
          return consulta;
        },
        then: (listo: (r: { error: { message: string } | null }) => unknown) =>
          Promise.resolve({ error: tabla === 'contrato' ? errorContrato : null }).then(listo),
      };
      return consulta;
    },
  });
  TestBed.configureTestingModule({
    providers: [
      EmpleadosRepository,
      { provide: SUPABASE_CLIENT, useValue: { from } },
      { provide: EmpresaActivaService, useValue: {} },
    ],
  });
  const repository = TestBed.inject(EmpleadosRepository);
  const interno = repository as unknown as Record<string, () => Promise<unknown>>;
  for (const metodo of [
    'actualizarPersonaDesdePayload',
    'actualizarContratoDesdePayload',
    'upsertContratoCentroCostoDesdePayload',
    'upsertRemuneracionDesdePayload',
    'upsertSemanaCorridaDesdePayload',
    'upsertZonaExtremaDesdePayload',
    'reemplazarCondicionesTrabajador',
    'upsertPrevisionDesdePayload',
    'upsertSaludDesdePayload',
    'upsertCuenta2DesdePayload',
    'upsertApvDesdePayload',
    'upsertCuentaBancariaDesdePayload',
    'limpiarBloquesDependientesHonorarios',
    'obtenerPorId',
  ]) {
    vi.spyOn(interno, metodo).mockResolvedValue(null);
  }
  vi.spyOn(interno, 'ensureContratoId').mockResolvedValue(20);
  vi.spyOn(interno, 'fetchPersonaEstadoValidacion').mockResolvedValue({
    estado: 'EN_PROCESO',
    paso_alta_avanzada: null,
    fecha_activacion: null,
  });
  return { repository, escrituras };
}

function payload(): CrearEmpleadoPayload {
  const { formValue } = fichaDePrueba();
  return {
    ...mapFichaRawToPayload(formValue as unknown as Parameters<typeof mapFichaRawToPayload>[0], {
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      entidadesSalud: [{ value: 1, label: 'Fonasa', tipo: 'FONASA' }],
    }),
    estado: 'activo',
  };
}

const CONTRATO_ACTIVADO: Escritura = {
  tabla: 'contrato',
  datos: { estado: 'ACTIVO' },
  // Solo el contrato pendiente: uno terminado o suspendido no se reactiva.
  filtros: { id_persona: 10, estado: 'PENDIENTE' },
};

describe('EmpleadosRepository: activar una ficha activa su contrato', () => {
  it('finalizar un alta guardada como borrador deja el contrato activo antes que la persona', async () => {
    const { repository, escrituras } = crear();

    await repository.finalizarAltaAvanzadaExistente(10, payload());

    expect(escrituras[0]).toEqual(CONTRATO_ACTIVADO);
    expect(escrituras[1]).toMatchObject({ tabla: 'persona', datos: { estado: 'ACTIVO' } });
  });

  it('validar la ficha de alguien en alta también activa el contrato', async () => {
    const { repository, escrituras } = crear();

    await repository.validarFichaParaRemuneraciones(10, payload());

    expect(escrituras[0]).toEqual(CONTRATO_ACTIVADO);
    expect(escrituras[1]).toMatchObject({ tabla: 'persona', datos: { estado: 'ACTIVO' } });
  });

  it('si el contrato no se puede activar, la persona sigue en alta', async () => {
    const { repository, escrituras } = crear({ message: 'permission denied' });

    await expect(repository.finalizarAltaAvanzadaExistente(10, payload())).rejects.toThrow(
      'No fue posible activar el contrato de la ficha.',
    );
    expect(escrituras.some((e) => e.tabla === 'persona')).toBe(false);
  });
});
