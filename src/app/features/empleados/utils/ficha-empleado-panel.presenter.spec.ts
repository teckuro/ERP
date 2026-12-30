import { describe, expect, it } from 'vitest';

import {
  EMPTY_EMPLEADO_FORM_CATALOGOS,
  type EmpleadoFormCatalogos,
} from '../models/empleado-catalogos.model';
import { fichaDePrueba } from '../testing/ficha-empleado.fixture';
import type { FaltanteFichaEmpleado } from '../rules/ficha-empleado-presentacion.rules';
import { pendientesVisibles } from '../rules/pendiente-ficha-lugar.rules';
import {
  bloquesFicha,
  cabeceraFicha,
  pestanaDeBloque,
  pestanaDePendiente,
  type PestanaFicha,
} from './ficha-empleado-panel.presenter';

const catalogos = {
  ...EMPTY_EMPLEADO_FORM_CATALOGOS,
  monedas: [
    { value: 1, label: 'Peso', codigo: 'CLP' },
    { value: 2, label: 'UF', codigo: 'UF' },
  ],
  bancos: [{ value: 1, label: 'Banco Estado' }],
  tiposCuentaBancaria: [{ value: 1, label: 'Cuenta vista' }],
  comunas: [{ value: 1, label: 'Ñuñoa' }],
  afps: [{ value: 1, label: 'AFP Modelo' }],
  entidadesSalud: [{ value: 1, label: 'Colmena' }],
} as unknown as EmpleadoFormCatalogos;

function datos(
  pestana: PestanaFicha,
  cambiar: (ficha: ReturnType<typeof fichaDePrueba>) => void = () => undefined,
) {
  const ficha = fichaDePrueba();
  cambiar(ficha);
  return Object.fromEntries(
    bloquesFicha(pestana, ficha, catalogos).flatMap((bloque) =>
      bloque.datos.map((d) => [d.etiqueta, d]),
    ),
  );
}

describe('ficha-empleado-panel.presenter', () => {
  it('cada bloque de la completitud tiene su pestaña', () => {
    expect(
      (['general', 'laboral', 'remuneracion', 'prevision', 'pago', 'historial'] as const).map(
        pestanaDeBloque,
      ),
    ).toEqual(['pago-contacto', 'trabajo', 'trabajo', 'prevision', 'pago-contacto', 'historial']);
  });

  it('la cabecera dice nombre, cargo, sueldo y contrato, y las pestañas no lo repiten', () => {
    expect(cabeceraFicha(fichaDePrueba(), catalogos, 'por_validar')).toEqual({
      estado: { texto: 'Por validar', tono: 'neutro' },
      apellidos: 'Pérez',
      nombres: 'Ana',
      cargo: 'Analista',
      rut: '11.111.111-1',
      sueldo: '$900.000',
      etiquetaSueldo: 'Sueldo base',
      contrato: 'Indefinido',
      ingreso: 'Desde el 01-01-2026',
    });
    const d = datos('trabajo');
    for (const repetido of ['Cargo', 'Contrato', 'Ingreso', 'Sueldo base']) {
      expect(d[repetido]).toBeUndefined();
    }
    expect(d['Horas'].valor).toBe('42 horas en 5 días');
    expect(d['Término']).toBeUndefined();
  });

  it.each([
    [{ estado: 'activo' }, 'apta', 'Al día'],
    [{ estado: 'activo' }, 'no_apta', undefined],
    [{ estado: 'en_proceso' }, 'no_apta', 'En proceso'],
    [{ estado: 'borrador', pasoAltaAvanzada: 3 }, 'no_apta', 'En alta'],
    [{ estado: 'inactivo' }, 'no_apta', 'Inactivo'],
    [{ estado: 'suspendido' }, 'no_apta', 'Suspendido'],
    [{ estado: 'activo' }, 'no_aplica', 'Fuera de la nómina'],
  ] as const)('estado de la cabecera con %o y aptitud %s: %s', (cambio, aptitud, texto) => {
    expect(cabeceraFicha(fichaDePrueba(cambio), catalogos, aptitud).estado?.texto).toBe(texto);
  });

  it('con el contrato atrasado no dice «Al día»', () => {
    const activo = fichaDePrueba({ estado: 'activo' });
    expect(cabeceraFicha(activo, catalogos, 'apta', 'Contrato sin firmar').estado).toEqual({
      texto: 'Contrato sin firmar',
      tono: 'curso',
    });
  });

  it('la cabecera sin datos lo dice', () => {
    const ficha = fichaDePrueba();
    ficha.valoresGuardados.contrato['cargo'] = 'Sin cargo';
    ficha.valoresGuardados.contrato['sueldoBase'] = 0;
    ficha.valoresGuardados.contrato['tipoContrato'] = null;
    ficha.valoresGuardados.contrato['fechaIngreso'] = '';
    expect(cabeceraFicha(ficha, catalogos, 'no_apta')).toMatchObject({
      cargo: 'Sin cargo',
      sueldo: 'Sin dato',
      contrato: 'Sin tipo de contrato',
      ingreso: 'Sin fecha de ingreso',
    });
  });

  it('un dato esencial que falta y no bloquea dice «Sin dato»', () => {
    const d = datos('trabajo', (f) => {
      f.valoresGuardados.contrato['idDepartamentoEmpresa'] = null;
      f.valoresGuardados.contrato['horasSemanales'] = null;
    });
    for (const dato of ['Departamento', 'Horas']) {
      expect(d[dato]).toMatchObject({ valor: 'Sin dato', vacio: true });
    }
  });

  it('sin departamento no lo reemplaza por el centro de costo', () => {
    const d = datos('trabajo', (f) => {
      f.departamento = 'Operaciones';
      f.valoresGuardados.contrato['idDepartamentoEmpresa'] = null;
    });
    expect(d['Departamento'].vacio).toBe(true);
  });

  it('excluido de la jornada no muestra horas (art. 22 CT)', () => {
    const d = datos(
      'trabajo',
      (f) => (f.valoresGuardados.contrato['excluidoLimiteJornada'] = true),
    );
    expect(d['Horas'].valor).toBe('Sin límite de horas (art. 22)');
  });

  it('honorarios: monto bruto, sin jornada ni previsión', () => {
    const cambiar = (f: ReturnType<typeof fichaDePrueba>) => {
      f.valoresGuardados.contrato['relacionLaboral'] = 'HONORARIOS';
    };
    const trabajo = datos('trabajo', cambiar);
    expect(trabajo['Horas']).toBeUndefined();
    const ficha = fichaDePrueba();
    cambiar(ficha);
    expect(cabeceraFicha(ficha, catalogos, 'no_aplica')).toMatchObject({
      contrato: 'Honorarios',
      etiquetaSueldo: 'Monto bruto',
      sueldo: '$900.000',
    });
    expect(Object.keys(datos('prevision', cambiar))).toEqual(['Previsión y salud']);
  });

  it('previsión: AFP sin la sigla repetida y el plan de salud en su moneda', () => {
    const d = datos('prevision', (f) => (f.valoresGuardados.previsionSalud['idMonedaPlan'] = 2));
    expect(d['AFP'].valor).toBe('Modelo');
    expect(d['Salud']).toMatchObject({ valor: 'Colmena', detalle: 'Plan de 4,2 UF' });
    expect(d['Institución']).toBeUndefined();
  });

  it.each([
    [{ value: 7, label: 'Fonasa' }, undefined, undefined],
    [{ value: 7, label: 'Fondo Nacional de Salud', tipo: 'FONASA' }, undefined, undefined],
    [{ value: 7, label: 'Colmena', tipo: 'ISAPRE' }, 'Plan de $4', '0,5 UF'],
  ])('salud %o: el plan y el adicional GES son solo de Isapre', (entidad, detalle, ges) => {
    const ficha = fichaDePrueba();
    Object.assign(ficha.valoresGuardados.previsionSalud, {
      idSalud: 7,
      idMonedaPlan: 1,
      valorPlan: 4,
      adicionalAugeGes: 0.5,
    });
    const conEntidad = { ...catalogos, entidadesSalud: [entidad] } as EmpleadoFormCatalogos;
    const filas = bloquesFicha('prevision', ficha, conEntidad).flatMap((bloque) => bloque.datos);
    const salud = filas.find((d) => d.etiqueta === 'Salud');
    expect(salud?.valor).toBe(entidad.label);
    expect(salud?.detalle).toBe(detalle);
    expect(filas.find((d) => d.etiqueta === 'Adicional GES')?.valor).toBe(ges);
  });

  it('la cuenta muestra solo los últimos cuatro dígitos', () => {
    expect(datos('pago-contacto')['Cuenta'].valor).toBe('Cuenta vista terminada en 3456');
  });

  it('la cuenta temporal del alta no cuenta como cuenta', () => {
    const d = datos(
      'pago-contacto',
      (f) => (f.valoresGuardados.bancario['numeroCuenta'] = 'DRAFT-XYZ'),
    );
    expect(d['Cuenta']).toMatchObject({ valor: 'Sin dato', vacio: true });
  });

  it('dirección en una línea con su comuna', () => {
    expect(datos('pago-contacto')['Dirección'].valor).toBe('Calle Uno 123, Ñuñoa');
  });

  describe('pendientes en el lugar del dato', () => {
    const faltante = (
      id: string,
      campo: string,
      claveBloque: FaltanteFichaEmpleado['claveBloque'],
    ): FaltanteFichaEmpleado => ({
      id,
      campo,
      claveBloque,
      etiquetaBloque: '',
      mensaje: id,
      severidad: 'critico',
      obligatorio: true,
    });
    const ubicar = (
      pestana: PestanaFicha,
      faltantes: FaltanteFichaEmpleado[],
      cambiar: (ficha: ReturnType<typeof fichaDePrueba>) => void = () => undefined,
    ) => {
      const ficha = fichaDePrueba();
      cambiar(ficha);
      return bloquesFicha(pestana, ficha, catalogos, pendientesVisibles(faltantes));
    };

    it('reemplaza al dato vacío y no deja «Sin dato» al lado', () => {
      const [cotizaciones] = ubicar(
        'prevision',
        [faltante('prevision.afp', 'previsionSalud.idAfp', 'prevision')],
        (f) => (f.valoresGuardados.previsionSalud['idAfp'] = null),
      );
      expect(cotizaciones.datos.map((d) => [d.etiqueta, d.pendiente?.id])).toEqual([
        ['Falta la AFP', 'prevision.afp'],
        ['Salud', undefined],
      ]);
    });

    it('si el dato existe pero está mal, conserva lo que dice hoy', () => {
      const bloques = ubicar(
        'trabajo',
        [faltante('contract.weekly-hours-current-limit', 'contrato.horasSemanales', 'laboral')],
        (f) => (f.valoresGuardados.contrato['horasSemanales'] = 45),
      );
      const jornada = bloques.find(({ titulo }) => titulo === 'Jornada');
      expect(jornada?.datos[0]).toMatchObject({
        valor: '45 horas en 5 días',
        pendiente: { accion: 'Ajustar', arreglo: 'jornada' },
      });
    });

    it('banco, tipo y número van en un solo recuadro', () => {
      const [pago] = ubicar(
        'pago-contacto',
        [
          faltante('bank.bank', 'bancario.idBanco', 'pago'),
          faltante('bank.account-type', 'bancario.idTipoCuentaBancaria', 'pago'),
          faltante('bank.account-number', 'bancario.numeroCuenta', 'pago'),
        ],
        (f) =>
          (f.valoresGuardados.bancario = {
            idBanco: null,
            idTipoCuentaBancaria: null,
            numeroCuenta: '',
          }),
      );
      expect(pago.datos).toHaveLength(1);
      expect(pago.datos[0].pendiente).toMatchObject({
        titulo: 'Falta la cuenta bancaria',
        motivo: 'Falta el banco, el tipo de cuenta y el número de cuenta.',
      });
    });

    it('sin dato equivalente va al inicio de su grupo, y uno desconocido no se pierde', () => {
      const bloques = ubicar('trabajo', [
        faltante('contract.position', 'contrato.cargo', 'laboral'),
        faltante('contract.salary', 'contrato.sueldoBase', 'remuneracion'),
        faltante(
          'profile-laboral.minor-review',
          'perfilLaboral.trabajadorAdolescenteProtegido',
          'laboral',
        ),
        faltante('regla.nueva', 'contrato.otro', 'laboral'),
      ]);
      const donde = Object.fromEntries(
        bloques.map((b) => [b.titulo, b.datos.flatMap((d) => d.pendiente?.id ?? [])]),
      );
      expect(donde).toMatchObject({
        Puesto: ['contract.position', 'regla.nueva'],
        Sueldo: ['contract.salary'],
        'Condiciones especiales': ['profile-laboral.minor-review'],
      });
      expect(bloques[0].datos[0].pendiente?.id).toBe('contract.position');
    });

    it('el tramo de cargas se pide en Previsión, donde se edita', () => {
      const [pendiente] = pendientesVisibles([
        faltante('contract.family-allowance', 'contrato.idTramoCarga', 'remuneracion'),
      ]);
      expect(pestanaDePendiente(pendiente)).toBe('prevision');
    });
  });
});
