import { describe, expect, it } from 'vitest';

import { personaFicticia, solicitudFicticia } from '../testing/vacaciones.fixtures';
import {
  AVISO_INGRESO_POSTERIOR,
  avisoVacaciones,
  calendario,
  comprobanteVacaciones,
  detallePersona,
  estadoSolicitud,
  filasSaldo,
  filasSolicitud,
  hoyEnSantiago,
  revisarPara,
  saldoDe,
} from './vacaciones-vista.presenter';

const HOY = '2026-12-25';
const persona = personaFicticia();

describe('vacaciones-vista.presenter', () => {
  it('«hoy» es el día de Santiago, no el de UTC', () => {
    expect(hoyEnSantiago(new Date('2026-12-26T01:00:00Z'))).toBe('2026-12-25');
  });

  it.each([
    ['pendiente', '2027-01-04', '2027-01-08', 'sol'],
    ['aprobada', '2027-01-04', '2027-01-08', 'apr'],
    ['aprobada', '2026-12-21', '2026-12-31', 'cur'],
    ['aprobada', '2026-11-02', '2026-11-06', 'tom'],
    ['rechazada', '2027-01-04', '2027-01-08', 'rec'],
    ['anulada', '2027-01-04', '2027-01-08', 'anu'],
  ] as const)('%s del %s al %s se ve como %s', (estado, desde, hasta, esperado) => {
    expect(estadoSolicitud(solicitudFicticia({ estado, desde, hasta }), HOY)).toBe(esperado);
  });

  it('el saldo ignora lo aprobado antes de la fecha desde la que se cuenta', () => {
    const nueva = personaFicticia({
      datos: { ...persona.datos, cuentaDesde: '2025-01-01' },
    });
    const anterior = solicitudFicticia({
      estado: 'aprobada',
      desde: '2024-03-04',
      hasta: '2024-03-15',
    });
    expect(saldoDe(nueva, [anterior], HOY).tomados).toBe(0);
    expect(saldoDe(persona, [anterior], HOY).tomados).toBe(10);
  });

  it('las columnas suman el saldo y muestran las próximas vacaciones', () => {
    const [fila] = filasSaldo(
      [persona],
      [solicitudFicticia({ estado: 'aprobada', diasEfectivos: 8 })],
      HOY,
    );
    expect(fila.tomados).toBe(8);
    expect(fila.ganados + fila.progresivos - fila.tomados).toBeCloseTo(fila.saldo, 2);
    expect(fila.proxima).toBe('18-01 al 29-01');
    expect(fila.situacionTexto).toBe('Falta saldo de partida');
  });

  it('solo dice que supera el máximo si conoce el saldo de partida', () => {
    const conSaldo = {
      ...persona,
      datos: { ...persona.datos, saldoInicialFecha: '2026-06-01', saldoInicialDias: 60 },
    };
    const [fila] = filasSaldo([conSaldo], [], HOY);
    expect(fila.situacionTexto).toBe('Sobre el máximo');
    expect(detallePersona(conSaldo, [], HOY).faltaSaldo).toBe(false);
    expect(detallePersona(persona, [], HOY)).toMatchObject({
      faltaSaldo: true,
      sobreMaximo: false,
    });
  });

  it('lista primero lo que está por responder y marca el comprobante', () => {
    const filas = filasSolicitud(
      [persona],
      [
        solicitudFicticia({ id: 2, estado: 'aprobada' }),
        solicitudFicticia({ id: 1 }),
        solicitudFicticia({ id: 3, idContrato: 99 }),
      ],
      HOY,
    );
    expect(filas.map((f) => [f.id, f.estadoTexto, f.comprobante])).toEqual([
      [1, 'Por responder', '—'],
      [2, 'Aprobadas', 'Por firmar'],
    ]);
  });

  it('el calendario parte el lunes y deja fuera las rechazadas', () => {
    const filas = filasSolicitud(
      [persona],
      [solicitudFicticia(), solicitudFicticia({ id: 2, estado: 'rechazada' })],
      HOY,
    );
    const { semanas, tiras } = calendario(filas, HOY);
    expect(semanas).toHaveLength(10);
    expect(semanas[0]).toEqual({ texto: '21-12', columna: 2 });
    // El 18-01 está 28 días después del lunes 21-12.
    expect(tiras).toEqual([
      expect.objectContaining({ id: 1, inicio: 30, fin: 42, porResponder: true }),
    ]);
  });

  it('el detalle avisa un ingreso posterior a la fecha desde la que se cuentan', () => {
    const conCuenta = personaFicticia({
      datos: { ...persona.datos, cuentaDesde: '2020-01-01' },
    });
    expect(detallePersona(conCuenta, [], HOY).avisoIngreso).toBe(AVISO_INGRESO_POSTERIOR);
    expect(detallePersona(persona, [], HOY).avisoIngreso).toBe('');
  });

  it('otra ausencia bloquea sin decir cuál es', () => {
    const revision = revisarPara(
      persona,
      { desde: '2027-03-01', hasta: '2027-03-12', conAusencia: new Set([10]) },
      { personas: [persona], solicitudes: [], feriados: [] },
    );
    expect(revision.bloqueos).toEqual(['Tiene otra ausencia registrada en esas fechas.']);
    expect(JSON.stringify(revision)).not.toMatch(/licencia/i);
  });

  it('cuenta los feriados de su sucursal y no los de otra', () => {
    const contexto = {
      personas: [persona],
      solicitudes: [],
      feriados: [
        { id: 1, fecha: '2027-03-02', nombre: 'Aniversario', idSucursal: 1 },
        { id: 2, fecha: '2027-03-03', nombre: 'Otra', idSucursal: 2 },
      ],
    };
    const pedido = { desde: '2027-03-01', hasta: '2027-03-05', conAusencia: new Set<number>() };
    expect(revisarPara(persona, pedido, contexto).dias).toBe(4);
  });

  it('arma el aviso de la campana y el comprobante', () => {
    const solicitudes = [solicitudFicticia({ estado: 'aprobada' })];
    expect(
      avisoVacaciones([], filasSolicitud([persona], [solicitudFicticia()], HOY)),
    ).toMatchObject({ titulo: '1 solicitud por responder', cantidad: 1 });
    const hoja = comprobanteVacaciones(persona, solicitudes[0], solicitudes, {
      razonSocial: 'Empresa Prueba',
    });
    expect(hoja.texto).toContain('10 días hábiles de feriado legal, desde el 18-01-2027');
    expect(hoja.firmaEmpleador).toBe('—');
  });

  it('el comprobante conserva el saldo al primer día, sin lo tomado después', () => {
    const primera = solicitudFicticia({ estado: 'aprobada' });
    const despues = solicitudFicticia({
      id: 2,
      estado: 'aprobada',
      desde: '2027-06-07',
      hasta: '2027-06-18',
    });
    const empresa = { razonSocial: 'Empresa Prueba' };
    const sola = comprobanteVacaciones(persona, primera, [primera], empresa).saldo;
    expect(comprobanteVacaciones(persona, primera, [primera, despues], empresa).saldo).toBe(sola);
    expect(sola).toMatch(/^[\d,]+ días hábiles$/);
  });

  it('el comprobante dice cuánto anticipa en vez de cero', () => {
    const nueva = personaFicticia({ fechaInicio: '2026-11-02' });
    const solicitud = solicitudFicticia({ estado: 'aprobada' });
    const hoja = comprobanteVacaciones(nueva, solicitud, [solicitud], { razonSocial: 'Prueba' });
    expect(hoja.saldo).toMatch(/^Anticipa [\d,]+ días hábiles$/);
  });

  it('no compara entre sí a quienes no tienen centro de costo', () => {
    const revisar = (area: string) => {
      const personas = [
        personaFicticia({ area }),
        personaFicticia({ idContrato: 11, nombre: 'Luis Ensayo', area }),
      ];
      return revisarPara(
        personas[0],
        { desde: '2027-01-18', hasta: '2027-01-29', conAusencia: new Set() },
        {
          personas,
          solicitudes: [solicitudFicticia({ idContrato: 11, estado: 'aprobada' })],
          feriados: [],
        },
      ).avisos.join(' ');
    };
    expect(revisar('Bodega')).toContain('Luis Ensayo');
    expect(revisar('Sin centro de costo')).not.toContain('Luis Ensayo');
  });

  it('art. 68: el detalle del progresivo calza con el cálculo', () => {
    const antigua = personaFicticia({
      datos: {
        ...persona.datos,
        mesesMismaEmpresa: 120,
        mesesOtrosEmpleadores: 180,
        acreditadoEl: '2022-03-01',
      },
    });
    const linea = detallePersona(antigua, [], HOY).lineas.find(
      (l) => l.nombre === 'Feriado progresivo',
    );
    expect(linea?.detalle).toBe(
      'Por 14 años en esta empresa, incluidos los contratos anteriores' +
        ' y 10 años con otros empleadores (valen hasta 10)',
    );
  });
});
