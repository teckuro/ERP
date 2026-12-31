import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
  type ParamMap,
  type Params,
} from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { VacacionesService } from '../../../vacaciones/services/vacaciones.service';
import { EMPTY_EMPLEADO_FORM_CATALOGOS } from '../../models/empleado-catalogos.model';
import type { EmpleadoFichaDetalle } from '../../models/empleado-listado.model';
import { EmpleadosCatalogosService } from '../../services/empleados-catalogos.service';
import { ContratosDocumentoService } from '../../services/contratos-documento.service';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import { EmpleadosService } from '../../services/empleados.service';
import { contratoEmitidoDePrueba } from '../../testing/contrato-documento.fixture';
import { fichaDePrueba } from '../../testing/ficha-empleado.fixture';
import { FichaEmpleadoContainer } from './ficha-empleado-container';

const PERIODO = expect.stringMatching(/^\d{4}-\d{2}$/);

describe('FichaEmpleadoContainer', () => {
  const servicio = {
    obtenerPorId: vi.fn(),
    guardarSeccionFicha: vi.fn(),
    validarFichaParaRemuneraciones: vi.fn(),
    obtenerPerfilLaboralPersona: vi.fn(),
  };
  const vacaciones = { cargarPersona: vi.fn() };
  const contratos = vi.fn();
  const catalogos = vi.fn();
  /** Lo que cambia al ir de una persona a otra: la ruta reutiliza el panel. */
  let ruta: BehaviorSubject<ParamMap>;
  let fixture: ComponentFixture<FichaEmpleadoContainer>;
  let ficha: FichaEmpleadoContainer;

  const host = () => fixture.nativeElement as HTMLElement;
  const texto = () => host().textContent ?? '';
  const boton = (nombre: string) =>
    [...host().querySelectorAll('button')].find((b) => b.textContent?.trim() === nombre);
  const recuadros = () => [
    ...host().querySelectorAll<HTMLElement>('[data-testid="ficha-pendiente"]'),
  ];
  const enOtras = () => host().querySelector<HTMLElement>('[data-testid="ficha-falta-en-otras"]');
  const limpio = (e: Element | null | undefined) =>
    (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const ver = async () => {
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
  };

  async function abrir(
    persona: EmpleadoFichaDetalle | null,
    { params = {}, soloConsulta = false }: { params?: Params; soloConsulta?: boolean } = {},
  ): Promise<void> {
    servicio.obtenerPorId.mockResolvedValue(persona);
    ruta = new BehaviorSubject(convertToParamMap({ id: '1' }));
    await TestBed.configureTestingModule({
      imports: [FichaEmpleadoContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: EmpleadosService, useValue: servicio },
        { provide: VacacionesService, useValue: vacaciones },
        { provide: DocumentosTrabajadorService, useValue: { listar: async () => [] } },
        { provide: ContratosDocumentoService, useValue: { listar: contratos } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: ruta,
            snapshot: {
              paramMap: convertToParamMap({ id: '1' }),
              queryParamMap: convertToParamMap(params),
            },
          },
        },
        {
          provide: EmpleadosCatalogosService,
          useValue: {
            obtenerFormulario: catalogos,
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
    contratos.mockReset().mockResolvedValue([]);
    catalogos.mockReset().mockResolvedValue({
      ...EMPTY_EMPLEADO_FORM_CATALOGOS,
      tiposRegimenPrevisional: [
        { value: 'AFP', label: 'AFP' },
        { value: 'IPS', label: 'IPS' },
      ],
      regimenesPrevisionales: [{ value: 1, label: 'AFP' }],
    });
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
        'Documentos',
        'Historial',
      ]);
      expect(texto()).toContain('42 horas en 5 días');
      expect(texto()).toContain('Indefinido');
    });

    it('sueldo y contrato se ven una vez y salen de la cabecera al editar', async () => {
      await abrir(fichaDePrueba());
      expect(texto().split('$900.000')).toHaveLength(2);
      expect(texto().split('Indefinido')).toHaveLength(2);
      expect(limpio(host().querySelector('[data-testid="ficha-estado"]'))).toBe('Por validar');

      ficha.editar();
      await ver();
      expect(host().querySelector('[data-testid="ficha-resumen"]')).toBeNull();
    });

    it('un contrato emitido con la firma vencida se avisa en la cabecera', async () => {
      const persona = fichaDePrueba({
        estado: 'activo',
        estadoFicha: 'VALIDO',
        aptoParaRemuneraciones: true,
      });
      const estado = () => limpio(host().querySelector('[data-testid="ficha-estado"]'));
      contratos.mockResolvedValue([
        contratoEmitidoDePrueba({ idContrato: persona.idContrato ?? 0, firmarHasta: '2020-01-01' }),
      ]);
      await abrir(persona);
      expect(contratos).toHaveBeenCalledWith(persona.id);
      expect(estado()).toBe('Contrato sin firmar');

      contratos.mockRejectedValue(new Error('sin red'));
      ficha.alCambiarDocumentos();
      await ver();
      expect(estado()).toBe('Al día');
    });

    it('deja las acciones en el pie fijo del panel, al leer y al editar', async () => {
      await abrir(fichaDePrueba());
      const pie = () => limpio(host().querySelector('.panel-lateral__pie'));
      expect(pie()).toContain('Editar');

      ficha.editar();
      await ver();
      expect(pie()).toContain('Guardar');
      expect(pie()).toContain('Cancelar');
    });

    it('ofrece terminar el contrato y lleva a Finiquitos', async () => {
      await abrir(fichaDePrueba());

      const acceso = host().querySelector<HTMLAnchorElement>('[data-testid="ficha-finiquito"]');
      expect(acceso?.textContent).toContain('Terminar contrato');
      expect(acceso?.getAttribute('href')).toMatch(/^\/empleados\/\d+\/finiquito\?contrato=\d+$/);
    });

    it('ofrece emitir un certificado solo a quien puede escribir', async () => {
      await abrir(fichaDePrueba());
      const enlace = () => host().querySelector('[data-testid="ficha-certificado"]');
      expect(enlace()?.getAttribute('href')).toMatch(
        /^\/empleados\/\d+\/certificado\?emitir=\d+$/,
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

    it('si el historial no se pudo leer lo dice y permite reintentar', async () => {
      await abrir(fichaDePrueba({ historialConError: true }));
      ficha.elegirPestana('historial');
      await ver();

      expect(texto()).toContain('No se pudo cargar el historial');
      expect(texto()).not.toContain('Sin cambios registrados');
      servicio.obtenerPorId.mockResolvedValue(
        fichaDePrueba({
          historial: [
            {
              id: 1,
              idPersona: 1,
              idContrato: null,
              seccion: 'laboral',
              evento: 'Cargo',
              tablaOrigen: 'contrato',
              idRegistro: 1,
              operacion: 'UPDATE',
              camposModificados: [],
              usuario: 'Usuario de prueba',
              fecha: '01-02-2026',
              detalle: 'De Asistente a Analista',
            },
          ],
        }),
      );
      boton('Reintentar')?.click();
      await ver();

      expect(ficha.pestana()).toBe('historial');
      expect(texto()).toContain('De Asistente a Analista');
      expect(texto()).not.toContain('No se pudo cargar el historial');
    });

    it('con permiso de solo consulta no ofrece acciones de escritura', async () => {
      const persona = fichaDePrueba();
      persona.valoresGuardados.contacto['idComuna'] = null;
      await abrir(persona, { soloConsulta: true });
      ficha.elegirPestana('pago-contacto');
      await ver();

      expect(recuadros().map((r) => limpio(r.querySelector('dt')))).toEqual([
        'Falta la comuna del domicilio',
      ]);
      expect(
        host().querySelectorAll('.ficha__pie, [data-testid="ficha-pendiente"] button'),
      ).toHaveLength(0);
      ficha.corregir(ficha.pendientes()[0]);
      expect(ficha.arreglo()).toBeNull();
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
      expect(texto()).toContain('42 horas en 5 días');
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

  describe('documentos', () => {
    it('no aparece en un alta sin terminar', async () => {
      await abrir(fichaDePrueba({ pasoAltaAvanzada: 3 }));
      expect(ficha.pestanas().map(({ id }) => id)).not.toContain('documentos');
    });

    it('con uno a medio agregar pregunta antes de cambiar de pestaña', async () => {
      await abrir(fichaDePrueba());
      ficha.elegirPestana('documentos');
      ficha.documentoSinGuardar.set(true);
      ficha.elegirPestana('trabajo');
      expect(ficha.pestana()).toBe('documentos');
      TestBed.inject(CambiosSinGuardarService).descartar();
      expect(ficha.pestana()).toBe('trabajo');
    });

    it('después de un cambio, el historial se vuelve a leer una vez', async () => {
      await abrir(fichaDePrueba());
      ficha.elegirPestana('documentos');
      ficha.historialAtrasado.set(true);
      ficha.elegirPestana('historial');
      await ver();
      expect(servicio.obtenerPorId).toHaveBeenCalledTimes(2);
      ficha.elegirPestana('trabajo');
      ficha.elegirPestana('historial');
      expect(servicio.obtenerPorId).toHaveBeenCalledTimes(2);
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
        ['documentos', undefined],
        ['historial', undefined],
      ]);
      // Abre en el primero, y cada uno se lee una sola vez.
      expect(ficha.pestana()).toBe('pago-contacto');
      expect(recuadros().map((r) => limpio(r.querySelector('dt')))).toEqual([
        'Falta la comuna del domicilio',
      ]);
      expect(limpio(enOtras())).toBe('También falta ajustar la jornada y el régimen previsional');
      expect(texto().split('comuna del domicilio')).toHaveLength(2);

      enOtras()?.querySelector('button')?.click();
      await ver();
      expect(ficha.pestana()).toBe('trabajo');
      expect(recuadros().map(limpio)[0]).toContain(
        'La jornada supera el máximo Hoy: 45 horas en 5 días. El máximo es 42 horas a la semana desde el 26-04-2026.',
      );
      expect(document.activeElement).toBe(recuadros()[0].querySelector('button'));
    });

    it('sin nada en la pestaña abierta, la línea dice «Falta»', async () => {
      const persona = fichaDePrueba();
      persona.formValue.contacto['idComuna'] = null;
      await abrir(persona);
      ficha.elegirPestana('historial');
      await ver();

      expect(limpio(enOtras())).toBe('Falta la comuna del domicilio');
      expect(recuadros()).toHaveLength(0);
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
      expect(texto()).toContain('Fuera de la nómina');
    });

    it('elegir un dato abre su pestaña en edición', async () => {
      const persona = fichaDePrueba({ estado: 'en_proceso' });
      persona.formValue.contrato['cargo'] = 'Sin cargo';
      await abrir(persona);

      recuadros()[0].querySelector('button')?.click();
      await ver();

      expect(ficha.editando()).toBe(true);
      expect(ficha.pestana()).toBe('trabajo');
      expect(boton('Guardar')).toBeDefined();
      expect(document.activeElement?.id).toBe('empleado-cargo');
    });

    it('un alta sin terminar ofrece continuarla en vez de la lista', async () => {
      const persona = fichaDePrueba({ estado: 'borrador', pasoAltaAvanzada: 3 });
      persona.formValue.contrato['cargo'] = 'Sin cargo';
      await abrir(persona);

      expect(recuadros()).toHaveLength(0);
      expect(enOtras()).toBeNull();
      expect(limpio(host().querySelector('[data-testid="ficha-estado"]'))).toBe('En alta');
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
      expect(ficha.pestana()).toBe('pago-contacto');
    });

    it('un aviso que no bloquea no cambia la pestaña inicial', async () => {
      const persona = fichaDePrueba();
      persona.formValue.contacto['telefono'] = '';
      await abrir(persona);
      expect(ficha.pestana()).toBe('trabajo');
      expect(limpio(enOtras())).toBe('Falta el teléfono');
    });
  });

  describe('arreglo rápido', () => {
    const conJornada = (horas: number) => {
      const persona = fichaDePrueba();
      persona.formValue.contrato['horasSemanales'] = horas;
      return persona;
    };
    const horas = () => host().querySelector<HTMLInputElement>('#arreglo-horas')!;
    const enviar = async () => {
      host()
        .querySelector('[data-testid="ficha-arreglo"]')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      await ver();
    };
    const escribirHoras = async (valor: string) => {
      horas().value = valor;
      horas().dispatchEvent(new Event('input'));
      await ver();
    };
    async function abrirArreglo(): Promise<void> {
      await abrir(conJornada(45));
      recuadros()[0].querySelector('button')?.click();
      await ver();
    }

    it('se abre en el lugar, guarda por el mismo camino y pasa a lo que sigue', async () => {
      await abrirArreglo();
      expect(ficha.editando()).toBe(false);
      expect(document.activeElement).toBe(horas());

      await escribirHoras('42');
      servicio.guardarSeccionFicha.mockResolvedValue(fichaDePrueba());
      await enviar();

      expect(servicio.guardarSeccionFicha.mock.calls).toEqual([
        [
          1,
          'laboral',
          expect.objectContaining({ horasSemanales: 42, sueldoBase: 900000 }),
          PERIODO,
        ],
      ]);
      expect(ficha.arreglo()).toBeNull();
      expect(recuadros()).toHaveLength(0);
      expect(texto()).toContain('Ficha actualizada.');
      expect(document.activeElement?.getAttribute('data-testid')).toBe('ficha-validar');
    });

    it('si el guardado falla, avisa en el recuadro y conserva lo escrito', async () => {
      await abrirArreglo();
      await escribirHoras('40');
      servicio.guardarSeccionFicha.mockRejectedValue({
        message: 'permission denied',
        code: '42501',
      });
      await enviar();

      expect(horas().value).toBe('40');
      expect(recuadros()[0].querySelector('[role="alert"]')?.textContent).toBeTruthy();
      expect(texto()).not.toContain('permission denied');
      expect(host().querySelectorAll('[role="alert"]')).toHaveLength(1);
      expect(ficha.guardando()).toBe(false);
    });

    it('no guarda un valor que deja el mismo pendiente', async () => {
      await abrirArreglo();
      await escribirHoras('44');
      await enviar();

      expect(servicio.guardarSeccionFicha).not.toHaveBeenCalled();
      expect(recuadros()[0].textContent).toContain('supera 42 horas semanales');
      await escribirHoras('');
      await enviar();
      expect(recuadros()[0].textContent).toContain('Ingrese al menos 1 hora.');
      expect(servicio.guardarSeccionFicha).not.toHaveBeenCalled();
    });

    it('a medias, cancelar o cambiar de pestaña pregunta antes', async () => {
      await abrirArreglo();
      await escribirHoras('40');

      const cambios = TestBed.inject(CambiosSinGuardarService);
      ficha.cancelarArreglo();
      expect(cambios.pregunta()).not.toBeNull();
      cambios.seguirEditando();
      ficha.elegirPestana('prevision');
      expect(ficha.pestana()).toBe('trabajo');
      cambios.descartar();
      await ver();

      expect(ficha.pestana()).toBe('prevision');
      expect(ficha.arreglo()).toBeNull();
      expect(ficha.form.controls.contrato.controls.horasSemanales.value).toBe(45);
    });

    it('si guardar escribiría un dato que no se ve, abre la edición completa', async () => {
      const persona = conJornada(45);
      persona.valoresGuardados = {
        ...persona.formValue,
        contrato: { ...persona.formValue.contrato, fechaContrato: '' },
      };
      await abrir(persona);
      ficha.corregir(ficha.pendientes().find(({ arreglo }) => arreglo === 'jornada')!);
      await ver();

      expect(ficha.arreglo()).toBeNull();
      expect(ficha.editando()).toBe(true);
    });

    it.each([
      ['afp', 'previsionSalud', 'idAfp', '#arreglo-afp'],
      ['salud', 'previsionSalud', 'idSalud', '#empleado-salud'],
      ['cuenta', 'bancario', 'idBanco', '#empleado-banco'],
    ] as const)('%s muestra sus campos', async (arreglo, grupo, campo, selector) => {
      const persona = fichaDePrueba();
      persona.formValue[grupo][campo] = null;
      await abrir(persona);
      ficha.corregir(ficha.pendientes().find((p) => p.arreglo === arreglo)!);
      await ver();

      expect(host().querySelector(selector)).not.toBeNull();
      await enviar();
      expect(ficha.aviso()?.error).toBe(true);
      expect(servicio.guardarSeccionFicha).not.toHaveBeenCalled();
    });
  });

  describe('cuenta temporal del alta', () => {
    it('no queda en el formulario como si fuera una cuenta verdadera', async () => {
      const persona = fichaDePrueba();
      persona.formValue.bancario['numeroCuenta'] = 'DRAFT-98765';
      persona.valoresGuardados.bancario['numeroCuenta'] = 'DRAFT-98765';
      await abrir(persona);

      ficha.editar();

      expect(ficha.form.controls.bancario.controls.numeroCuenta.value).toBe('');
      expect(ficha.form.dirty).toBe(false);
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
        PERIODO,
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

    it('cuenta los cambios sin guardar', async () => {
      await abrir(fichaDePrueba());
      const cambios = () => limpio(host().querySelector('[data-testid="ficha-cambios"]'));
      ficha.editar();
      await ver();
      expect(cambios()).toBe('');
      escribir(contrato().cargo, 'Jefa');
      await ver();
      expect(cambios()).toBe('1 cambio sin guardar');
      escribir(contrato().horasSemanales, 40);
      await ver();
      expect(cambios()).toBe('2 cambios sin guardar');
    });

    it('ir a otra pantalla con cambios pregunta antes (F-13)', async () => {
      await abrir(fichaDePrueba());
      const cambios = TestBed.inject(CambiosSinGuardarService);
      expect(cambios.puedeSalir()).toBe(true);
      ficha.editar();
      escribir(contrato().cargo, 'Jefa');

      const seguir = cambios.puedeSalir();
      cambios.seguirEditando();
      await expect(seguir).resolves.toBe(false);
      expect(contrato().cargo.value).toBe('Jefa');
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

      expect(servicio.guardarSeccionFicha).toHaveBeenCalledWith(
        1,
        'general',
        expect.anything(),
        PERIODO,
      );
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
      const cambios = TestBed.inject(CambiosSinGuardarService);
      expect(cambios.pregunta()).not.toBeNull();
      cambios.seguirEditando();

      ficha.cerrar();
      expect(navegar).not.toHaveBeenCalled();
      expect(contrato().cargo.value).toBe('Jefa');

      cambios.descartar();
      expect(navegar).toHaveBeenCalledWith(['/empleados']);
      expect(contrato().cargo.value).toBe('Analista');
    });
  });

  describe('persona anterior y siguiente', () => {
    const boton = (cual: 'anterior' | 'siguiente') =>
      host().querySelector<HTMLButtonElement>(`[data-testid="ficha-${cual}"]`);
    const irA = async (id: number) => {
      ruta.next(convertToParamMap({ id: String(id) }));
      await ver();
      await ver();
    };

    it('con un enlace directo no aparecen; desde el listado dicen el lugar y llevan a la otra', async () => {
      await abrir(fichaDePrueba());
      expect(boton('siguiente')).toBeNull();
      expect(host().querySelector('[data-testid="ficha-posicion"]')).toBeNull();

      ficha.vecinos.set({ posicion: 1, total: 2787, anterior: null, siguiente: 7 });
      await ver();
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      expect(limpio(host().querySelector('[data-testid="ficha-posicion"]'))).toContain(
        '1 de 2.787',
      );
      expect(boton('anterior')!.getAttribute('aria-disabled')).toBe('true');
      boton('anterior')!.click();
      expect(navegar).not.toHaveBeenCalled();
      boton('siguiente')!.click();
      expect(navegar).toHaveBeenCalledWith(['/empleados', 7]);
    });

    it('también las usa quien solo puede consultar', async () => {
      await abrir(fichaDePrueba(), { soloConsulta: true });
      ficha.vecinos.set({ posicion: 2, total: 3, anterior: 5, siguiente: 7 });
      await ver();
      expect(boton('anterior')).not.toBeNull();
      expect(host().querySelector('[data-testid="ficha-editar"]')).toBeNull();
    });

    it('al cambiar muestra a la otra persona desde el principio y no repite los catálogos', async () => {
      await abrir(fichaDePrueba());
      ficha.elegirPestana('historial');
      servicio.obtenerPorId.mockResolvedValue(fichaDePrueba({ id: 7, nombre: 'Luis Soto' }));
      await irA(7);

      expect(servicio.obtenerPorId).toHaveBeenLastCalledWith(7);
      expect(ficha.empleado()?.id).toBe(7);
      expect(ficha.pestana()).toBe('trabajo');
      expect(ficha.editando()).toBe(false);
      expect(catalogos).toHaveBeenCalledOnce();
    });

    it('la respuesta atrasada de una persona no tapa a la que se está viendo', async () => {
      await abrir(fichaDePrueba());
      let responder!: (persona: EmpleadoFichaDetalle) => void;
      servicio.obtenerPorId.mockReturnValueOnce(new Promise((listo) => (responder = listo)));
      ruta.next(convertToParamMap({ id: '7' }));
      servicio.obtenerPorId.mockResolvedValue(fichaDePrueba({ id: 8 }));
      await irA(8);
      responder(fichaDePrueba({ id: 7 }));
      await ver();

      expect(ficha.empleado()?.id).toBe(8);
      expect(ficha.cargando()).toBe(false);
    });

    it('si la otra ficha no se puede leer lo dice, sin dejar los datos de la anterior', async () => {
      await abrir(fichaDePrueba());
      servicio.obtenerPorId.mockRejectedValue(new Error('Failed to fetch'));
      await irA(7);

      expect(ficha.empleado()).toBeNull();
      expect(ficha.mensajeError()).not.toBe('');
      expect(texto()).not.toContain('Ana Pérez');
    });

    it('no se mueve mientras guarda', async () => {
      await abrir(fichaDePrueba());
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      ficha.guardando.set(true);
      ficha.irA(7);
      expect(navegar).not.toHaveBeenCalled();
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
        PERIODO,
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
