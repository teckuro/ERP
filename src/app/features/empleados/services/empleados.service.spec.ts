import { TestBed } from '@angular/core/testing';

import { EmpleadosListadoRepository } from '../data-access/empleados-listado.repository';
import { EmpleadosRepository } from '../data-access/empleados.repository';
import { PAGINA_VACIA } from '../models/empleado-listado-pagina.model';
import { CrearEmpleadoPayload } from '../models/empleado-payload.model';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpleadosService } from './empleados.service';

describe('EmpleadosService', () => {
  let service: EmpleadosService;
  let repository: {
    validarFichaParaRemuneraciones: ReturnType<typeof vi.fn>;
    listar: ReturnType<typeof vi.fn>;
    obtenerFichasDetalle: ReturnType<typeof vi.fn>;
    obtenerCatalogosCompletitud: ReturnType<typeof vi.fn>;
    obtenerPerfilLaboralPersona: ReturnType<typeof vi.fn>;
    marcarFichasNoAptas: ReturnType<typeof vi.fn>;
    activarPersonas: ReturnType<typeof vi.fn>;
  };

  const listarPagina = vi.fn();

  beforeEach(() => {
    listarPagina.mockReset();
    repository = {
      validarFichaParaRemuneraciones: vi.fn(),
      listar: vi.fn(),
      obtenerFichasDetalle: vi.fn(),
      obtenerCatalogosCompletitud: vi.fn().mockResolvedValue({
        entidadesSalud: [{ value: 1, label: 'Fonasa', tipo: 'FONASA' }],
        monedas: [{ value: 5, label: 'Peso chileno', codigo: 'CLP' }],
        regimenesPrevisionales: [],
      }),
      obtenerPerfilLaboralPersona: vi.fn().mockResolvedValue(null),
      marcarFichasNoAptas: vi.fn().mockImplementation((ids: number[]) => Promise.resolve(ids)),
      activarPersonas: vi
        .fn()
        .mockImplementation((aptas: number[], sinNomina: number[]) =>
          Promise.resolve({ aptas, sinNomina }),
        ),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: SUPABASE_CLIENT, useValue: {} },
        { provide: EmpleadosRepository, useValue: repository },
        { provide: EmpleadosListadoRepository, useValue: { listar: listarPagina } },
      ],
    });
    service = TestBed.inject(EmpleadosService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('evaluación de las fichas (REQ-020)', () => {
    const resumen = {
      id: 1,
      estado: 'activo',
      estadoFicha: 'VALIDO',
      aptoParaRemuneraciones: true,
      pasoAltaAvanzada: null,
    };
    const ficha = (
      contacto: Record<string, unknown> = {},
      personales: Record<string, unknown> = {},
      contrato: Record<string, unknown> = {},
    ) => ({
      ...resumen,
      historial: [],
      formValue: {} as never,
      valoresGuardados: {
        datosPersonales: {
          rut: '11.111.111-1',
          nombres: 'Ana',
          apellidoPaterno: 'Rojas',
          apellidoMaterno: '',
          fechaNacimiento: '1990-03-02',
          sexo: 'F',
          pasaporte: '',
          idPais: 1,
          estadoCivil: 'SOLTERO',
          ...personales,
        },
        contacto: {
          email: 'ana@example.test',
          telefono: '912345678',
          direccion: 'Calle 1',
          numeroDireccion: '',
          departamentoDireccion: '',
          observacionesDireccion: '',
          idComuna: 1,
          ...contacto,
        },
        contrato: {
          relacionLaboral: 'CONTRATO',
          idSucursal: 1,
          cargo: 'Analista',
          fechaContrato: '2024-01-15',
          fechaIngreso: '2024-01-15',
          fechaTermino: '',
          tipoContrato: 'INDEFINIDO',
          idTipoTrabajador: 1,
          idTipoJornada: 1,
          sueldoBase: 900000,
          idMoneda: 5,
          horasSemanales: 42,
          diasSemanales: 5,
          distribucionJornada: '',
          ...contrato,
        },
        perfilLaboral: { vigenciaInicio: '2024-01-15', vigenciaFin: '', observacion: '' },
        previsionSalud: {
          tipoRegimenPrevisional: 'AFP',
          idAfp: 1,
          idMonedaCuenta2: null,
          valorCuenta2: null,
          idSalud: 1,
          idMonedaPlan: null,
        },
        bancario: { idBanco: 1, idTipoCuentaBancaria: 1, numeroCuenta: '123456' },
      },
    });

    const pendientes = async () => (await service.pendientesDeFichas([1], '2026-11')).get(1);
    const bloques = async () => [...new Set((await pendientes())?.map(({ bloque }) => bloque))];

    it('evalúa cada ficha con los datos guardados (Fonasa sin moneda de plan es en pesos)', async () => {
      repository.listar.mockResolvedValue([resumen]);
      repository.obtenerFichasDetalle.mockResolvedValue([ficha()]);

      expect(await pendientes()).toEqual([]);
      expect(repository.obtenerPerfilLaboralPersona).not.toHaveBeenCalled();
    });

    it('sin comuna falta General', async () => {
      repository.listar.mockResolvedValue([resumen]);
      repository.obtenerFichasDetalle.mockResolvedValue([ficha({ idComuna: null })]);

      expect(await bloques()).toEqual(['general']);
    });

    it.each([
      ['sexo', {}, { sexo: null }, {}, 'general'],
      ['estado civil', {}, { estadoCivil: null }, {}, 'general'],
      ['tipo de contrato', {}, {}, { tipoContrato: null }, 'laboral'],
      ['fecha de contrato', {}, {}, { fechaContrato: '' }, 'laboral'],
      ['fecha de ingreso', {}, {}, { fechaIngreso: '' }, 'laboral'],
    ])('sin %s no se da por completa', async (_dato, contacto, personales, contrato, bloque) => {
      repository.listar.mockResolvedValue([resumen]);
      repository.obtenerFichasDetalle.mockResolvedValue([ficha(contacto, personales, contrato)]);

      expect(await bloques()).toEqual([bloque]);
    });

    it('consulta el perfil del período solo si ingresó siendo menor', async () => {
      repository.listar.mockResolvedValue([resumen]);
      repository.obtenerFichasDetalle.mockResolvedValue([
        ficha({}, { fechaNacimiento: '2008-03-02' }),
      ]);

      expect(await bloques()).toEqual(['laboral']);
      expect(repository.obtenerPerfilLaboralPersona).toHaveBeenCalledWith(1, '2026-11');
    });

    describe('si el perfil de quien ingresó siendo menor no se puede leer', () => {
      beforeEach(() => {
        repository.listar.mockResolvedValue([resumen]);
        repository.obtenerFichasDetalle.mockResolvedValue([
          ficha({}, { fechaNacimiento: '2008-03-02' }),
        ]);
        repository.obtenerPerfilLaboralPersona.mockRejectedValue(new Error('sin red'));
      });

      it('no se evalúa ni cambia su registro', async () => {
        expect(await pendientes()).toBeUndefined();
        expect(repository.marcarFichasNoAptas).not.toHaveBeenCalled();
      });

      it('la nómina no sigue ni cambia su registro', async () => {
        await expect(service.listarParaNomina('2026-11')).rejects.toThrow('sin red');
        expect(repository.marcarFichasNoAptas).not.toHaveBeenCalled();
      });
    });

    describe('listarPagina (EMP-03)', () => {
      const consulta = {
        vista: 'activos',
        filtros: {},
        orden: { columnId: 'nombre', direction: 'asc' },
        pagina: 1,
        porPagina: 25,
      } as const;
      const conDesactualizadas = (...desactualizadas: number[]) =>
        listarPagina.mockResolvedValue({ ...PAGINA_VACIA, filas: [resumen], desactualizadas });
      const terminar = () => new Promise((listo) => setTimeout(listo));

      it('sin nada que corregir hace una sola consulta', async () => {
        conDesactualizadas();
        const pagina = await service.listarPagina(consulta, '2026-11');
        await terminar();

        expect(pagina.filas).toEqual([resumen]);
        expect(listarPagina).toHaveBeenCalledExactlyOnceWith(consulta, '2026-11');
        expect(repository.obtenerFichasDetalle).not.toHaveBeenCalled();
      });

      it('baja el registro de quien ya no cumple y no lo repite en cada página', async () => {
        conDesactualizadas(1);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha({}, {}, { horasSemanales: 44 })]);
        await service.listarPagina(consulta, '2026-11');
        await terminar();
        await service.listarPagina(consulta, '2026-11');
        await terminar();

        expect(repository.marcarFichasNoAptas).toHaveBeenCalledExactlyOnceWith([1]);
      });

      it('no escribe si la regla de la aplicación dice que está al día', async () => {
        conDesactualizadas(1);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha()]);
        await service.listarPagina(consulta, '2026-11');
        await terminar();

        expect(repository.obtenerFichasDetalle).toHaveBeenCalledOnce();
        expect(repository.marcarFichasNoAptas).not.toHaveBeenCalled();
      });

      it('si la corrección falla, la lista se muestra igual', async () => {
        conDesactualizadas(1);
        repository.obtenerFichasDetalle.mockRejectedValue(new Error('sin red'));

        await expect(service.listarPagina(consulta, '2026-11')).resolves.toBeDefined();
        await terminar();
      });

      it('listarConCompletitud trae a todas, de la más nueva a la más antigua', async () => {
        listarPagina.mockResolvedValue({
          ...PAGINA_VACIA,
          filas: [resumen, { ...resumen, id: 3 }, { ...resumen, id: 2 }],
        });
        const empleados = await service.listarConCompletitud('2026-11');

        expect(empleados.map(({ id }) => id)).toEqual([3, 2, 1]);
        expect(listarPagina.mock.calls[0][0]).toMatchObject({ vista: 'todos', porPagina: null });
      });
    });

    describe('sincronizarAptitudRegistrada (E1)', () => {
      it('revisa solo las fichas registradas como aptas y baja las que la regla rechaza', async () => {
        repository.listar.mockResolvedValue([
          resumen,
          { ...resumen, id: 2, aptoParaRemuneraciones: false, estadoFicha: 'INCOMPLETO' },
          { ...resumen, id: 3, estado: 'inactivo' },
        ]);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha({}, {}, { horasSemanales: 44 })]);

        const revision = await service.sincronizarAptitudRegistrada('2026-11');

        expect(repository.obtenerFichasDetalle).toHaveBeenCalledWith([resumen]);
        expect(repository.marcarFichasNoAptas).toHaveBeenCalledWith([1]);
        expect(revision).toEqual({ desactualizadas: [1], corregidas: [1] });
      });

      it('no escribe si las fichas registradas cumplen la regla', async () => {
        repository.listar.mockResolvedValue([resumen]);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha()]);

        await expect(service.sincronizarAptitudRegistrada('2026-11')).resolves.toEqual({
          desactualizadas: [],
          corregidas: [],
        });
        expect(repository.marcarFichasNoAptas).not.toHaveBeenCalled();
      });

      it('las llamadas simultáneas comparten la revisión; terminada, se vuelve a revisar', async () => {
        repository.listar.mockResolvedValue([resumen]);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha()]);

        await Promise.all([
          service.sincronizarAptitudRegistrada('2026-11'),
          service.sincronizarAptitudRegistrada('2026-11'),
        ]);
        expect(repository.obtenerFichasDetalle).toHaveBeenCalledTimes(1);

        await service.sincronizarAptitudRegistrada('2026-11');
        expect(repository.obtenerFichasDetalle).toHaveBeenCalledTimes(2);
      });

      describe('cuando RLS no deja actualizar la ficha', () => {
        beforeEach(() => {
          repository.listar.mockResolvedValue([resumen]);
          repository.obtenerFichasDetalle.mockResolvedValue([
            ficha({}, {}, { horasSemanales: 44 }),
          ]);
          // Supabase no da error: simplemente no actualiza ninguna fila.
          repository.marcarFichasNoAptas.mockResolvedValue([]);
        });

        it('listarParaNomina igual la entrega como no apta', async () => {
          const [empleado] = await service.listarParaNomina('2026-11');

          expect(empleado).toMatchObject({ aptoParaRemuneraciones: false, estadoFicha: 'INCOMPLETO' });
        });

        it('crear la nómina se detiene', async () => {
          await expect(service.exigirAptitudRegistradaVigente('2026-11')).rejects.toThrow(
            /1 ficha\(s\) figuran como aptas/,
          );
        });
      });

      it('si la escritura falla con error, la nómina igual la ve como no apta', async () => {
        repository.listar.mockResolvedValue([resumen]);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha({}, {}, { horasSemanales: 44 })]);
        repository.marcarFichasNoAptas.mockRejectedValue(new Error('permiso denegado'));

        const [empleado] = await service.listarParaNomina('2026-11');

        expect(empleado.aptoParaRemuneraciones).toBe(false);
      });

      it('listarParaNomina no sigue si la revisión no se pudo hacer', async () => {
        repository.listar.mockResolvedValue([resumen]);
        repository.obtenerFichasDetalle.mockRejectedValue(new Error('sin red'));

        await expect(service.listarParaNomina('2026-11')).rejects.toThrow('sin red');
      });

      it('exigirAptitudRegistradaVigente pasa cuando todo quedó corregido', async () => {
        repository.listar.mockResolvedValue([resumen]);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha({}, {}, { horasSemanales: 44 })]);

        await expect(service.exigirAptitudRegistradaVigente('2026-11')).resolves.toBeUndefined();
      });
    });

    describe('pendientesDeFichas', () => {
      it('devuelve los datos obligatorios de las personas pedidas, sin escribir', async () => {
        repository.listar.mockResolvedValue([resumen, { ...resumen, id: 2 }]);
        repository.obtenerFichasDetalle.mockResolvedValue([ficha({}, {}, { horasSemanales: 44 })]);

        const pendientes = await service.pendientesDeFichas([1], '2026-11');

        expect(repository.obtenerFichasDetalle).toHaveBeenCalledWith([resumen]);
        expect(pendientes.get(1)?.[0]).toMatchObject({ obligatorio: true });
        expect(pendientes.get(1)?.every((pendiente) => pendiente.obligatorio)).toBe(true);
        expect(repository.marcarFichasNoAptas).not.toHaveBeenCalled();
      });

      it('sin personas no consulta la base', async () => {
        await expect(service.pendientesDeFichas([], '2026-11')).resolves.toEqual(new Map());
        expect(repository.listar).not.toHaveBeenCalled();
      });
    });

    describe('sinDatosDeTermino (E3)', () => {
      it('lista a quien no tiene fecha de término o causal en el contrato', async () => {
        repository.obtenerFichasDetalle.mockResolvedValue([
          { ...ficha({}, {}, { fechaTermino: '2026-11-30', causalTerminoLre: 1 }), id: 1 },
          { ...ficha({}, {}, { fechaTermino: '2026-11-30', causalTerminoLre: null }), id: 2 },
          { ...ficha(), id: 3 },
        ]);

        const ids = await service.sinDatosDeTermino([1, 2, 3, 4].map((id) => ({ ...resumen, id }) as never));

        expect(ids).toEqual([2, 3, 4]);
      });
    });

    describe('activarPersonas (E3)', () => {
      const inactivo = (id: number) =>
        ({ ...resumen, id, estado: 'inactivo', estadoFicha: 'INCOMPLETO', aptoParaRemuneraciones: false }) as never;

      it('activa y deja aptas solo las fichas completas', async () => {
        repository.obtenerFichasDetalle.mockResolvedValue([
          { ...ficha(), id: 1 },
          { ...ficha({ idComuna: null }), id: 2 },
        ]);

        const resultado = await service.activarPersonas([inactivo(1), inactivo(2)], '2026-11');

        expect(repository.activarPersonas).toHaveBeenCalledWith([1], []);
        expect(resultado).toEqual({ aptas: [1], sinNomina: [], fichasIncompletas: [2] });
      });

      it('honorarios queda activo sin entrar a la nómina', async () => {
        repository.obtenerFichasDetalle.mockResolvedValue([
          { ...ficha({}, {}, { relacionLaboral: 'HONORARIOS' }), id: 3 },
        ]);

        await service.activarPersonas([inactivo(3)], '2026-11');

        expect(repository.activarPersonas).toHaveBeenCalledWith([], [3]);
      });

      it('sin ficha legible no activa', async () => {
        repository.obtenerFichasDetalle.mockResolvedValue([]);

        const resultado = await service.activarPersonas([inactivo(4)], '2026-11');

        expect(resultado.fichasIncompletas).toEqual([4]);
        expect(repository.activarPersonas).toHaveBeenCalledWith([], []);
      });
    });
  });

  it('delegates validarFichaParaRemuneraciones to repository', async () => {
    const payload = { estado: 'activo' } as CrearEmpleadoPayload;
    repository.validarFichaParaRemuneraciones.mockResolvedValue(null);

    await service.validarFichaParaRemuneraciones(7, payload, '2026-11');

    expect(repository.validarFichaParaRemuneraciones).toHaveBeenCalledWith(7, payload, '2026-11');
  });
});
