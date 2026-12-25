import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
  type Params,
} from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { VacacionesService } from '../../../vacaciones/services/vacaciones.service';
import { EMPTY_EMPLEADO_FORM_CATALOGOS } from '../../models/empleado-catalogos.model';
import type { EmpleadoFichaDetalle } from '../../models/empleado-listado.model';
import { EmpleadosCatalogosService } from '../../services/empleados-catalogos.service';
import { EmpleadosService } from '../../services/empleados.service';
import { fichaDePrueba } from '../../testing/ficha-empleado.fixture';
import { FichaEmpleadoContainer } from './ficha-empleado-container';

describe('FichaEmpleadoContainer', () => {
  const servicio = {
    obtenerPorId: vi.fn(),
    guardarSeccionFicha: vi.fn(),
    validarFichaParaRemuneraciones: vi.fn(),
    obtenerPerfilLaboralPersona: vi.fn(),
  };
  const vacaciones = { cargarPersona: vi.fn() };
  let fixture: ComponentFixture<FichaEmpleadoContainer>;
  let ficha: FichaEmpleadoContainer;

  const host = () => fixture.nativeElement as HTMLElement;
  const texto = () => host().textContent ?? '';
  const boton = (nombre: string) =>
    [...host().querySelectorAll('button')].find((b) => b.textContent?.trim() === nombre);
  const ver = async () => {
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
  };

  async function abrir(
    persona: EmpleadoFichaDetalle | null,
    { params = {}, soloConsulta = false }: { params?: Params; soloConsulta?: boolean } = {},
  ): Promise<void> {
    servicio.obtenerPorId.mockResolvedValue(persona);
    await TestBed.configureTestingModule({
      imports: [FichaEmpleadoContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: EmpleadosService, useValue: servicio },
        { provide: VacacionesService, useValue: vacaciones },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: '1' }),
              queryParamMap: convertToParamMap(params),
            },
          },
        },
        {
          provide: EmpleadosCatalogosService,
          useValue: {
            obtenerFormulario: async () => ({
              ...EMPTY_EMPLEADO_FORM_CATALOGOS,
              tiposRegimenPrevisional: [
                { value: 'AFP', label: 'AFP' },
                { value: 'IPS', label: 'IPS' },
              ],
              regimenesPrevisionales: [{ value: 1, label: 'AFP' }],
            }),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(FichaEmpleadoContainer);
    ficha = fixture.componentInstance;
    await fixture.whenStable();
    await ver();
  }

  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    Object.values(servicio).forEach((fn) => fn.mockReset());
    vacaciones.cargarPersona.mockReset();
    servicio.obtenerPerfilLaboralPersona.mockResolvedValue(null);
  });

  describe('lectura', () => {
    it('muestra a la persona, sus pestañas y los datos de trabajo', async () => {
      await abrir(fichaDePrueba());

      expect(host().querySelector('[role="dialog"]')?.textContent).toContain('Ana Pérez');
      expect([...host().querySelectorAll('.pestana')].map((p) => p.textContent?.trim())).toEqual([
        'Trabajo',
        'Previsión',
        'Pago y contacto',
        'Vacaciones',
        'Historial',
      ]);
      expect(texto()).toContain('42 horas a la semana');
      expect(texto()).toContain('Indefinido');
    });

    it('ofrece terminar el contrato y lleva a Finiquitos', async () => {
      await abrir(fichaDePrueba());

      const acceso = host().querySelector<HTMLAnchorElement>('[data-testid="ficha-finiquito"]');
      expect(acceso?.textContent).toContain('Terminar contrato');
      expect(acceso?.getAttribute('href')).toMatch(/^\/finiquitos\?contrato=\d+$/);
    });

    it('ofrece emitir un certificado solo a quien puede escribir', async () => {
      await abrir(fichaDePrueba());
      const enlace = () => host().querySelector('[data-testid="ficha-certificado"]');
      expect(enlace()?.getAttribute('href')).toMatch(
        /^\/reportes\?pestana=certificados&emitir=\d+$/,
      );
      TestBed.resetTestingModule();
      await abrir(fichaDePrueba(), { soloConsulta: true });
      expect(enlace()).toBeNull();
    });

    it('sin permiso de edición no ofrece terminar un contrato vigente', async () => {
      await abrir(fichaDePrueba(), { soloConsulta: true });

      expect(host().querySelector('[data-testid="ficha-finiquito"]')).toBeNull();
    });

    it('si no existe lo dice y permite reintentar', async () => {
      await abrir(null);

      expect(host().querySelector('[role="alert"]')?.textContent).toContain(
        'No se encontró la ficha',
      );
      expect(boton('Reintentar')).toBeDefined();
      expect(boton('Editar')).toBeUndefined();
    });

    it('un error de carga se traduce y no muestra el detalle técnico', async () => {
      servicio.obtenerPorId.mockRejectedValueOnce({
        message: 'permission denied for table persona',
        code: '42501',
      });
      await abrir(null);
      servicio.obtenerPorId.mockRejectedValueOnce({
        message: 'permission denied for table persona',
        code: '42501',
      });
      await ficha.cargar();
      await ver();

      expect(ficha.mensajeError()).not.toBe('');
      expect(texto()).not.toContain('permission denied');
    });

    it('sin cambios en el historial lo explica', async () => {
      await abrir(fichaDePrueba());
      ficha.elegirPestana('historial');
      await ver();

      expect(texto()).toContain('Sin cambios registrados');
      expect(boton('Editar')).toBeUndefined();
    });

    it('con permiso de solo consulta no ofrece acciones de escritura', async () => {
      const persona = fichaDePrueba();
      persona.valoresGuardados.contacto['idComuna'] = null;
      await abrir(persona, { soloConsulta: true });
      ficha.elegirPestana('pago-contacto');
      await ver();

      expect(texto()).toContain('Seleccione la comuna del domicilio.');
      expect(
        host().querySelectorAll('.ficha__pie button, .ficha__pie a, .ficha__faltan button'),
      ).toHaveLength(0);
      ficha.editar();
      expect(ficha.editando()).toBe(false);
    });
  });

  describe('vacaciones', () => {
    it('se cargan solo al abrir la pestaña, sin edición, y su error no bloquea la ficha', async () => {
      vacaciones.cargarPersona.mockRejectedValue(new Error('No se pudo cargar los trabajadores.'));
      await abrir(fichaDePrueba());
      expect(vacaciones.cargarPersona).not.toHaveBeenCalled();

      ficha.elegirPestana('vacaciones');
      await ver();
      await vi.waitFor(() => expect(vacaciones.cargarPersona).toHaveBeenCalledTimes(1));
      await ver();

      expect(texto()).toContain('No se pudo cargar los trabajadores.');
      expect(boton('Editar')).toBeUndefined();
      ficha.editar();
      expect(ficha.editando()).toBe(false);

      ficha.elegirPestana('trabajo');
      await ver();
      expect(texto()).toContain('42 horas a la semana');
    });

    it('no aparece en contratos de honorarios', async () => {
      const persona = fichaDePrueba();
      persona.valoresGuardados = {
        ...persona.formValue,
        contrato: { ...persona.formValue.contrato, relacionLaboral: 'HONORARIOS' },
      };
      await abrir(persona);

      expect(ficha.pestanas().map(({ id }) => id)).not.toContain('vacaciones');
    });
  });

  describe('lo que falta para la nómina', () => {
    it('cada pestaña cuenta lo suyo y muestra solo sus datos (REQ-020)', async () => {
      const persona = fichaDePrueba({ estado: 'en_proceso' });
      persona.formValue.contacto['idComuna'] = null;
      persona.formValue.contrato['horasSemanales'] = 45;
      persona.formValue.previsionSalud['tipoRegimenPrevisional'] = null;
      await abrir(persona);

      expect(ficha.pestanas().map(({ id, count }) => [id, count])).toEqual([
        ['trabajo', 1],
        ['prevision', 1],
        ['pago-contacto', 1],
        ['vacaciones', undefined],
        ['historial', undefined],
      ]);
      const lista = host().querySelector('[data-testid="ficha-pendientes"]')?.textContent;
      expect(lista).toContain(
        'La jornada supera 42 horas semanales, el máximo desde el 26-04-2026.',
      );
      expect(lista).not.toContain('comuna');
    });

    it('un dato vacío no se da por completo aunque el formulario lo rellene (REQ-020)', async () => {
      const persona = fichaDePrueba({
        estado: 'activo',
        estadoFicha: 'VALIDO',
        aptoParaRemuneraciones: true,
      });
      persona.valoresGuardados = {
        ...persona.formValue,
        datosPersonales: { ...persona.formValue.datosPersonales, sexo: null },
        contrato: { ...persona.formValue.contrato, fechaContrato: '', tipoContrato: null },
      };
      await abrir(persona);

      expect(ficha.faltantes().map((f) => f.mensaje)).toEqual([
        'Seleccione el sexo registral.',
        'Seleccione el tipo de contrato.',
        'Ingrese la fecha del contrato.',
      ]);
    });

    it('honorarios completo no figura con pendientes ni pide validarse (REQ-020)', async () => {
      const persona = fichaDePrueba({ estado: 'activo', estadoFicha: 'VALIDO' });
      persona.formValue.contrato['relacionLaboral'] = 'HONORARIOS';
      await abrir(persona);

      expect(ficha.faltantes()).toEqual([]);
      expect(ficha.puedeValidar()).toBe(false);
      expect(texto()).toContain('Monto bruto');
    });

    it('elegir un dato abre su pestaña en edición', async () => {
      const persona = fichaDePrueba({ estado: 'en_proceso' });
      persona.formValue.contrato['cargo'] = 'Sin cargo';
      await abrir(persona);

      host().querySelector<HTMLButtonElement>('[data-testid="ficha-pendientes"] button')?.click();
      await ver();

      expect(ficha.editando()).toBe(true);
      expect(ficha.pestana()).toBe('trabajo');
      expect(boton('Guardar')).toBeDefined();
    });

    it('un alta sin terminar ofrece continuarla en vez de la lista', async () => {
      const persona = fichaDePrueba({ estado: 'borrador', pasoAltaAvanzada: 3 });
      persona.formValue.contrato['cargo'] = 'Sin cargo';
      await abrir(persona);

      expect(host().querySelector('[data-testid="ficha-pendientes"]')).toBeNull();
      expect(host().querySelector('.ficha__pie a')?.textContent?.trim()).toBe('Continuar alta');
      expect(boton('Desactivar')).toBeUndefined();
      expect(ficha.puedeValidar()).toBe(false);
    });
  });

  describe('abierta desde una nómina', () => {
    const nominaId = '3f2b8c1e-0000-4000-8000-0123456789ab';
    const conPendiente = () => {
      const persona = fichaDePrueba({ estado: 'en_proceso' });
      persona.formValue.contacto['idComuna'] = null;
      return persona;
    };
    const volver = () => host().querySelector<HTMLAnchorElement>('.ficha__nota a');

    it('abre la sección pedida y ofrece volver al paso Cálculo', async () => {
      await abrir(conPendiente(), { params: { desdeNomina: nominaId, seccion: 'prevision' } });

      expect(ficha.pestana()).toBe('prevision');
      expect(volver()?.getAttribute('href')).toBe(
        `/remuneraciones/nominas/${nominaId}?paso=calculation`,
      );
    });

    it('sin sección abre el primer dato pendiente', async () => {
      await abrir(conPendiente(), { params: { desdeNomina: nominaId } });
      expect(ficha.pestana()).toBe('pago-contacto');
    });

    it('en una visita normal no muestra el enlace', async () => {
      await abrir(conPendiente(), { params: { seccion: 'pago' } });
      expect(volver()).toBeNull();
      expect(ficha.pestana()).toBe('trabajo');
    });
  });

  describe('edición', () => {
    const contrato = () => ficha.form.controls.contrato.controls;
    const personales = () => ficha.form.controls.datosPersonales.controls;
    const escribir = (
      control: { setValue(v: unknown): void; markAsDirty(): void },
      valor: unknown,
    ) => {
      control.setValue(valor);
      control.markAsDirty();
    };

    it('guarda solo la sección modificada y vuelve a la lectura', async () => {
      await abrir(fichaDePrueba());
      servicio.guardarSeccionFicha.mockResolvedValue(fichaDePrueba({ cargo: 'Jefa' }));
      ficha.editar();
      escribir(contrato().cargo, 'Jefa');

      ficha.guardar();
      await ver();

      expect(servicio.guardarSeccionFicha).toHaveBeenCalledTimes(1);
      expect(servicio.guardarSeccionFicha).toHaveBeenCalledWith(
        1,
        'laboral',
        expect.objectContaining({ cargo: 'Jefa' }),
      );
      expect(ficha.editando()).toBe(false);
      expect(ficha.huboCambios()).toBe(true);
      expect(ficha.aviso()).toEqual({ texto: 'Ficha actualizada.', error: false });
    });

    it('el panel es más ancho solo mientras se edita', async () => {
      await abrir(fichaDePrueba());
      const amplio = () => host().querySelector('.panel-lateral--amplio') !== null;
      expect(amplio()).toBe(false);
      ficha.editar();
      await ver();
      expect(amplio()).toBe(true);
      ficha.cancelar();
      await ver();
      expect(amplio()).toBe(false);
    });

    it('sin cambios no llama al servicio', async () => {
      await abrir(fichaDePrueba());
      ficha.editar();
      ficha.guardar();

      expect(servicio.guardarSeccionFicha).not.toHaveBeenCalled();
      expect(ficha.editando()).toBe(false);
    });

    it('un dato que se dejó inválido impide guardar y conserva lo escrito', async () => {
      await abrir(fichaDePrueba());
      ficha.elegirPestana('pago-contacto');
      ficha.editar();
      escribir(personales().nombres, '');

      ficha.guardar();

      expect(servicio.guardarSeccionFicha).not.toHaveBeenCalled();
      expect(ficha.aviso()).toEqual({
        texto: 'Revise los datos marcados para guardar.',
        error: true,
      });
      expect(ficha.editando()).toBe(true);
    });

    it('un dato que ya venía mal no impide guardar los demás', async () => {
      const persona = fichaDePrueba();
      persona.formValue.datosPersonales['nombres'] = '';
      await abrir(persona);
      servicio.guardarSeccionFicha.mockResolvedValue(persona);
      ficha.elegirPestana('pago-contacto');
      ficha.editar();
      escribir(ficha.form.controls.contacto.controls.direccion, 'Calle Dos');

      ficha.guardar();
      await ver();

      expect(servicio.guardarSeccionFicha).toHaveBeenCalledWith(1, 'general', expect.anything());
    });

    it('si falla la segunda sección dice que se guardó una parte y no pierde lo escrito', async () => {
      await abrir(fichaDePrueba());
      servicio.guardarSeccionFicha
        .mockResolvedValueOnce(fichaDePrueba())
        .mockRejectedValueOnce({ message: 'permission denied', code: '42501' });
      ficha.elegirPestana('pago-contacto');
      ficha.editar();
      escribir(ficha.form.controls.contacto.controls.direccion, 'Calle Dos');
      escribir(ficha.form.controls.bancario.controls.numeroCuenta, '99887766');

      ficha.guardar();
      await ver();

      expect(servicio.guardarSeccionFicha.mock.calls.map(([, seccion]) => seccion)).toEqual([
        'general',
        'pago',
      ]);
      expect(ficha.aviso()?.error).toBe(true);
      expect(ficha.aviso()?.texto).toMatch(/^Se guardó solo una parte de la ficha\./);
      expect(ficha.aviso()?.texto).not.toContain('permission denied');
      expect(ficha.editando()).toBe(true);
      expect(ficha.form.controls.bancario.controls.numeroCuenta.value).toBe('99887766');
    });

    it('pasar a honorarios pide confirmación antes de guardar', async () => {
      await abrir(fichaDePrueba());
      servicio.guardarSeccionFicha.mockResolvedValue(fichaDePrueba());
      ficha.editar();
      escribir(contrato().relacionLaboral, 'HONORARIOS');

      ficha.guardar();

      expect(servicio.guardarSeccionFicha).not.toHaveBeenCalled();
      expect(ficha.confirmacion()?.titulo).toBe('Cambiar a boleta de honorarios');
      ficha.confirmar();
      await ver();
      expect(servicio.guardarSeccionFicha).toHaveBeenCalled();
    });

    it('cambiar de pestaña o cerrar con cambios sin guardar pregunta antes (I-3)', async () => {
      await abrir(fichaDePrueba());
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      ficha.editar();
      escribir(contrato().cargo, 'Jefa');

      ficha.elegirPestana('prevision');
      expect(ficha.pestana()).toBe('trabajo');
      expect(ficha.confirmacion()?.titulo).toBe('Hay cambios sin guardar');
      ficha.confirmacion.set(null);

      ficha.cerrar();
      expect(navegar).not.toHaveBeenCalled();
      expect(contrato().cargo.value).toBe('Jefa');

      ficha.confirmar();
      expect(navegar).toHaveBeenCalledWith(['/empleados']);
      expect(contrato().cargo.value).toBe('Analista');
    });
  });

  describe('validar para la nómina', () => {
    it('una ficha completa se valida tras confirmar', async () => {
      await abrir(fichaDePrueba({ estado: 'en_proceso' }));
      servicio.validarFichaParaRemuneraciones.mockResolvedValue(
        fichaDePrueba({ estado: 'activo', estadoFicha: 'VALIDO', aptoParaRemuneraciones: true }),
      );

      host().querySelector<HTMLButtonElement>('[data-testid="ficha-validar"]')?.click();
      expect(servicio.validarFichaParaRemuneraciones).not.toHaveBeenCalled();
      ficha.confirmar();
      await ver();

      expect(servicio.validarFichaParaRemuneraciones).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ cargo: 'Analista', sueldoBase: 900000, numeroCuenta: '123456' }),
      );
      expect(ficha.empleado()?.aptoParaRemuneraciones).toBe(true);
      expect(host().querySelector('[data-testid="ficha-validar"]')).toBeNull();
    });

    it.each([
      [
        'cuenta temporal',
        'bancario',
        'numeroCuenta',
        'DRAFT-XYZ',
        'Reemplace la cuenta bancaria temporal.',
      ],
      ['Sin cargo', 'contrato', 'cargo', 'Sin cargo', 'Defina un cargo real.'],
      ['sueldo 0', 'contrato', 'sueldoBase', 0, 'Ingrese un sueldo base válido.'],
    ] as const)('con %s no se puede validar', async (_caso, grupo, campo, valor, mensaje) => {
      const persona = fichaDePrueba({ estado: 'en_proceso' });
      persona.formValue[grupo][campo] = valor;
      await abrir(persona);

      expect(ficha.puedeValidar()).toBe(false);
      expect(ficha.faltantes().map((f) => f.mensaje)).toContain(mensaje);
    });

    it('si el servicio falla avisa y la ficha sigue sin validar', async () => {
      await abrir(fichaDePrueba({ estado: 'en_proceso' }));
      servicio.validarFichaParaRemuneraciones.mockRejectedValue(new Error('Failed to fetch'));

      ficha.pedirValidacion();
      ficha.confirmar();
      await ver();

      expect(ficha.aviso()?.error).toBe(true);
      expect(ficha.empleado()?.aptoParaRemuneraciones).toBe(false);
      expect(ficha.validando()).toBe(false);
    });
  });
});
