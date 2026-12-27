import type { PendienteFicha } from '../../empleados/rules/empleado-pendientes-ficha.rules';
import type {
  MotorCalculoIssue,
  TrabajadorPendienteRevisionPeriodo,
} from '../models/proceso-mensual.model';
import { bloqueosPorTrabajador, textoBloqueosTrabajador } from './nomina-bloqueos-trabajador.rules';

const enFicha = (seccion: string, mensaje: string) => ({ mensaje, seccion });
const issue = (codigo: string, severidad: MotorCalculoIssue['severidad'] = 'BLOQUEO') => ({
  codigo,
  severidad,
  mensaje: 'texto técnico del motor',
  origen: 'empleados',
});
const liquidacion = (idPersona: number, nombreCompleto: string, issues: MotorCalculoIssue[]) => ({
  idPersona,
  nombreCompleto,
  rut: `${idPersona}-0`,
  issues,
});
const pendiente = (
  parcial: Partial<TrabajadorPendienteRevisionPeriodo> = {},
): TrabajadorPendienteRevisionPeriodo => ({
  idPersona: 1,
  nombre: 'Rosa Prueba',
  rut: '1-9',
  motivo: 'Ficha incompleta',
  detalleCorreccion: 'Completar previsión y salud.',
  estadoFicha: 'INCOMPLETO',
  aptoParaRemuneraciones: false,
  aptoFicha: false,
  bloqueanteParaNomina: true,
  ...parcial,
});

describe('bloqueosPorTrabajador', () => {
  it('sin problemas devuelve una lista vacía', () => {
    expect(bloqueosPorTrabajador([], [liquidacion(1, 'Ana', [])])).toEqual([]);
  });

  it('traduce los bloqueos del motor y apunta a la sección de la ficha', () => {
    const [bloqueo] = bloqueosPorTrabajador(
      [],
      [liquidacion(2, 'Ana', [issue('FALTA_AFP_VIGENTE'), issue('FALTA_SUELDO_BASE')])],
    );
    expect(bloqueo.problemas).toEqual([
      enFicha('prevision', 'Falta la AFP vigente.'),
      enFicha('remuneracion', 'Falta el sueldo base.'),
    ]);
    expect(bloqueo.seCorrigeEnFicha).toBe(true);
  });

  it('no culpa al trabajador por parámetros del período ni por advertencias', () => {
    const issues = [issue('FALTA_PARAMETROS_GENERALES'), issue('FALTA_SALUD', 'ADVERTENCIA')];
    expect(bloqueosPorTrabajador([], [liquidacion(2, 'Ana', issues)])).toEqual([]);
  });

  it('junta fichas no aptas y bloqueos del motor, una vez por persona y por nombre', () => {
    const lista = bloqueosPorTrabajador(
      [pendiente()],
      [
        liquidacion(1, 'Rosa Prueba', [issue('FALTA_SALUD')]),
        liquidacion(3, 'Álvaro Prueba', [issue('FALTA_SALUD')]),
      ],
    );
    expect(lista.map((b) => b.nombre)).toEqual(['Álvaro Prueba', 'Rosa Prueba']);
    expect(lista[1].problemas).toEqual([
      { mensaje: 'Completar previsión y salud.', seccion: null },
    ]);
  });

  it('nombra los datos que faltan en la ficha y resume los que no caben', () => {
    const dato = (id: string, bloque: PendienteFicha['bloque']): PendienteFicha => ({
      id,
      bloque,
      mensaje: `Ingrese ${id}`,
      obligatorio: true,
    });
    const datos = [
      dato('a', 'prevision'),
      dato('b', 'pago'),
      dato('c', 'pago'),
      dato('d', 'pago'),
      dato('e', 'pago'),
    ];
    const problemas = (cantidad: number) =>
      bloqueosPorTrabajador([pendiente()], [], new Map([[1, datos.slice(0, cantidad)]]))[0]
        .problemas;

    expect(problemas(1)).toEqual([enFicha('prevision', 'Ingrese a')]);
    expect(problemas(3)).toHaveLength(3);
    expect(problemas(4).at(-1)?.mensaje).toBe('Falta 1 dato más.');
    expect(problemas(5).at(-1)?.mensaje).toBe('Faltan 2 datos más.');
  });

  it('un movimiento bloqueante no se corrige en la ficha', () => {
    const [bloqueo] = bloqueosPorTrabajador([pendiente({ aptoFicha: true })], []);
    expect(bloqueo.seCorrigeEnFicha).toBe(false);
  });

  it('omite a quien solo tiene una observación que no bloquea', () => {
    expect(bloqueosPorTrabajador([pendiente({ bloqueanteParaNomina: false })], [])).toEqual([]);
  });

  it('redacta el aviso en singular y plural', () => {
    expect(textoBloqueosTrabajador(1)).toBe('1 trabajador impide calcular la nómina.');
    expect(textoBloqueosTrabajador(3)).toBe('3 trabajadores impiden calcular la nómina.');
  });
});
