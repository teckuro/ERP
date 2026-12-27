import { describe, expect, it } from 'vitest';

import { mapFichaGuardadaToPayload } from '../mappers/empleado-ficha-payload.mapper';
import { EMPTY_EMPLEADO_FORM_CATALOGOS } from '../models/empleado-catalogos.model';
import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import {
  evaluarDiagnosticoFichaEmpleado,
  snapshotValidacionDesdePayload,
} from './empleado-diagnostico.rules';
import type { FaltanteFichaEmpleado } from './ficha-empleado-presentacion.rules';
import { enumerar, pendientesVisibles, verboFalta } from './pendiente-ficha-lugar.rules';

const faltante = (id: string, obligatorio = true): FaltanteFichaEmpleado => ({
  id,
  campo: `grupo.${id}`,
  claveBloque: 'pago',
  etiquetaBloque: 'Pago',
  mensaje: `Mensaje de ${id}`,
  severidad: 'critico',
  obligatorio,
});

describe('pendiente-ficha-lugar.rules', () => {
  it('todos los ítems de la regla de completitud tienen su texto', () => {
    const base = snapshotValidacionDesdePayload(
      mapFichaGuardadaToPayload(fichaDePrueba(), EMPTY_EMPLEADO_FORM_CATALOGOS),
    );
    const casos = [
      { tipoPrevision: 'IPS' as const },
      { relacionLaboral: 'HONORARIOS' as const },
      {
        tieneApv: true,
        valorCuenta2: 1,
        cargas: 1,
        semanaCorridaActiva: true,
        zonaExtremaActiva: true,
        tieneCondicionesEspeciales: true,
        perfilLaboralMenorEdad: true,
        observacionCondiciones: 'x',
        excluidoLimiteJornada: true,
        horasSemanales: 50,
      },
      { horasSemanales: 45, tipoContrato: 'PLAZO_FIJO' as const, fechaTermino: '2030-01-01' },
      {
        tipoContrato: 'CASA_PARTICULAR' as const,
        casaParticularModalidad: 'PUERTAS_ADENTRO' as const,
        casaParticularRegistroDtEstado: 'REGISTRADO' as const,
      },
    ];
    const ids = new Set(
      casos.flatMap((caso) =>
        evaluarDiagnosticoFichaEmpleado({ ...base, ...caso }).items.map(({ id }) => id),
      ),
    );
    expect(ids.size).toBeGreaterThan(50);
    const sinTexto = [...ids].filter((id) =>
      pendientesVisibles([faltante(id)]).some(({ titulo }) => titulo.startsWith('Mensaje de')),
    );
    expect(sinTexto).toEqual([]);
  });

  it('reúne los que se resuelven juntos y deja aparte los demás', () => {
    const visibles = pendientesVisibles([
      faltante('contract.weekly-hours'),
      faltante('personal.sex'),
      faltante('contract.weekly-days'),
    ]);
    expect(visibles.map(({ id, motivo }) => [id, motivo])).toEqual([
      ['jornada', 'Faltan las horas a la semana y los días a la semana.'],
      ['personal.sex', 'Sin este dato la ficha no se puede validar para la nómina.'],
    ]);
    expect(visibles[0].campos).toHaveLength(2);
  });

  it('un aviso no dice que bloquea, y el estado de la persona lo muestra la cabecera', () => {
    expect(pendientesVisibles([faltante('personal.phone-empty', false)])[0].motivo).toBe(
      'No impide entrar a la nómina.',
    );
    expect(pendientesVisibles([faltante('employee.status')])).toEqual([]);
  });

  it('un ítem sin texto propio usa el mensaje de la regla', () => {
    expect(pendientesVisibles([faltante('nuevo')])[0].titulo).toBe('Mensaje de nuevo');
  });

  it('enumera y concuerda el verbo', () => {
    expect(enumerar(['a'])).toBe('a');
    expect(enumerar(['a', 'b', 'c'])).toBe('a, b y c');
    expect([verboFalta('la AFP'), verboFalta('los nombres')]).toEqual(['Falta', 'Faltan']);
  });
});
