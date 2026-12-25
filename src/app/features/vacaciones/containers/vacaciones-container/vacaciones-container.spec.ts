import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { DocumentoLiquidacionService } from '../../../../core/services/documento-liquidacion.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PanelSolicitudComponent } from '../../components/panel-solicitud/panel-solicitud.component';
import { VacacionesService } from '../../services/vacaciones.service';
import {
  datosFicticios,
  personaFicticia,
  solicitudFicticia,
} from '../../testing/vacaciones.fixtures';
import { VacacionesContainer } from './vacaciones-container';

describe('VacacionesContainer', () => {
  let fixture: ComponentFixture<VacacionesContainer>;
  const servicio = {
    cargar: vi.fn(),
    revisar: vi.fn(),
    registrar: vi.fn(),
    responder: vi.fn(),
    anular: vi.fn(),
    firmarComprobante: vi.fn(),
    guardarDatos: vi.fn(),
    guardarFeriado: vi.fn(),
    eliminarFeriado: vi.fn(),
  };

  const navigate = vi.fn();
  let parametros: BehaviorSubject<Record<string, string>>;

  const panelSolicitud = () =>
    fixture.debugElement.query(By.directive(PanelSolicitudComponent))
      .componentInstance as PanelSolicitudComponent;
  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    parametros = new BehaviorSubject<Record<string, string>>({});
    servicio.cargar.mockResolvedValue(datosFicticios());
    servicio.revisar.mockResolvedValue([{ idContrato: 10, otraAusencia: false }]);
  });

  async function crear(opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [VacacionesContainer],
      providers: [
        provideErpPermisosStub(opciones),
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { queryParams: parametros } },
        { provide: VacacionesService, useValue: servicio },
        {
          provide: DocumentoLiquidacionService,
          useValue: {
            obtenerEmpresaDocumento: vi.fn().mockResolvedValue({ razonSocial: 'Empresa Prueba' }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(VacacionesContainer);
    fixture.detectChanges();
    await esperar();
    await esperar();
    return fixture.componentInstance;
  }

  it('mientras carga no publica avisos', async () => {
    servicio.cargar.mockReturnValue(new Promise(() => undefined));
    const container = await crear();
    expect(container.cargando()).toBe(true);
    expect(TestBed.inject(ShellPageContextService).context().aviso).toBeUndefined();
  });

  it('muestra el error de carga traducido', async () => {
    servicio.cargar.mockRejectedValue(new TypeError('Failed to fetch'));
    const container = await crear();
    expect(container.errorCarga()).toContain('conexión');
    expect(el().textContent).not.toContain('Próximas diez semanas');
  });

  it('sin solicitudes el calendario no ocupa espacio', async () => {
    servicio.cargar.mockResolvedValue(datosFicticios({ solicitudes: [] }));
    await crear();
    expect(el().querySelector('app-calendario-vacaciones')).toBeNull();
    expect(el().textContent).toContain('Ana Prueba Rojas');
  });

  it('desde el aviso se abre la pendiente y al aprobar pasa a la siguiente', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({
        solicitudes: [
          solicitudFicticia(),
          solicitudFicticia({ id: 2, desde: '2027-03-01', hasta: '2027-03-12' }),
        ],
      }),
    );
    const container = await crear();
    const aviso = TestBed.inject(ShellPageContextService).context().aviso;
    expect(aviso?.titulo).toBe('2 solicitudes por responder');
    aviso?.accion?.ejecutar();
    await esperar();
    expect(servicio.revisar).toHaveBeenCalledWith([10], '2027-01-18', '2027-01-29', 1);

    servicio.responder.mockResolvedValue(undefined);
    servicio.cargar.mockResolvedValue(
      datosFicticios({
        solicitudes: [
          solicitudFicticia({ estado: 'aprobada' }),
          solicitudFicticia({ id: 2, desde: '2027-03-01', hasta: '2027-03-12' }),
        ],
      }),
    );
    boton('aprobar')!.click();
    await esperar();
    expect(servicio.responder).toHaveBeenCalledWith({
      idSolicitud: 1,
      aprobar: true,
      diasAnticipo: 0,
      acuerdoAnticipo: false,
    });
    expect(container.solicitud()?.id).toBe(2);
    expect(container.avisoBreve()).toBe('Vacaciones de Ana Prueba Rojas aprobadas');
  });

  it('el rechazo del servidor se muestra y el panel sigue abierto', async () => {
    const container = await crear();
    container.verSolicitud(1);
    await esperar();
    servicio.responder.mockRejectedValue(new Error('Se cruza con otra solicitud.'));
    boton('aprobar')!.click();
    await esperar();
    expect(el().textContent).toContain('No se pudo aprobar las vacaciones. Se cruza');
    expect(container.panel()).not.toBeNull();
  });

  it('si falla el registro de una persona, muestra el motivo sin cerrar', async () => {
    const container = await crear();
    container.registrar([10]);
    fixture.detectChanges();
    servicio.registrar.mockResolvedValue([{ idContrato: 10, error: 'Trabajador no encontrado.' }]);
    await container.guardarRegistro({
      idsContrato: [10],
      desde: '2027-03-01',
      hasta: '2027-03-05',
      comentario: '',
      aprobar: false,
      cierreColectivo: false,
      anticipos: {},
      acuerdoAnticipo: false,
    });
    expect(container.errorPanel()).toContain('Trabajador no encontrado.');
    expect(container.panel()).toEqual({ tipo: 'registrar', ids: [10] });
  });

  it('al registrar recarga, cierra y muestra las solicitudes', async () => {
    const container = await crear();
    container.registrar([10]);
    servicio.registrar.mockResolvedValue([{ idContrato: 10, error: null }]);
    await container.guardarRegistro({
      idsContrato: [10],
      desde: '2027-03-01',
      hasta: '2027-03-05',
      comentario: '',
      aprobar: false,
      cierreColectivo: false,
      anticipos: {},
      acuerdoAnticipo: false,
    });
    expect(servicio.cargar).toHaveBeenCalledTimes(2);
    expect(container.panel()).toBeNull();
    expect(container.pestana()).toBe('solicitudes');
    expect(container.avisoBreve()).toBe('Solicitud de Ana Prueba Rojas registrada');
  });

  it('el perfil de consulta ve el detalle sin botones que escriban', async () => {
    const container = await crear({ soloConsulta: true });
    expect(el().textContent).not.toContain('Registrar vacaciones');
    container.verPersona(10);
    fixture.detectChanges();
    expect(el().querySelector('app-panel-persona dl')).not.toBeNull();
    expect(boton('editar-datos')).toBeNull();
    expect(boton('registrar-desde-persona')).toBeNull();
    container.verSolicitud(1);
    fixture.detectChanges();
    expect(boton('aprobar')).toBeNull();
    expect(boton('rechazar')).toBeNull();
    expect(servicio.revisar).not.toHaveBeenCalled();
    container.verFeriados();
    fixture.detectChanges();
    expect(boton('agregar-feriado')).toBeNull();
  });

  it('?contrato= abre a la persona al cargar y con la pantalla abierta, y se limpia', async () => {
    parametros.next({ contrato: '10' });
    const container = await crear();
    expect(container.panel()).toEqual({ tipo: 'persona', idContrato: 10 });
    container.cerrarPanel();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { contrato: null }, replaceUrl: true }),
    );
    parametros.next({});
    await esperar();
    expect(container.panel()).toBeNull();
    parametros.next({ contrato: '10' });
    await esperar();
    expect(container.panel()).toEqual({ tipo: 'persona', idContrato: 10 });
  });

  it('si falla el envío, el motivo escrito se conserva', async () => {
    const container = await crear();
    container.verSolicitud(1);
    await esperar();
    servicio.responder.mockRejectedValue(new TypeError('Failed to fetch'));
    const panel = panelSolicitud();
    panel.preguntar('rechazar');
    panel.motivo.set('Falta reemplazo');
    panel.confirmar();
    await esperar();
    expect(container.errorPanel()).toContain('conexión');
    panel.preguntar('rechazar');
    expect(panel.motivo()).toBe('Falta reemplazo');
  });

  it('solo premarca el acuerdo si se anticipa lo mismo que al registrar', async () => {
    const persona = personaFicticia({ fechaInicio: '2026-11-02' });
    const abrir = async (diasAnticipo: number) => {
      servicio.cargar.mockResolvedValue(
        datosFicticios({
          personas: [persona],
          solicitudes: [solicitudFicticia({ diasAnticipo, acuerdoAnticipo: true })],
        }),
      );
      await container.cargar();
      container.verSolicitud(1);
      await esperar();
    };
    const container = await crear();
    await abrir(1);
    const anticipo = panelSolicitud().anticipo();
    expect(anticipo).toBeGreaterThan(1);
    expect(panelSolicitud().acuerdo()).toBe(false);
    await abrir(anticipo);
    expect(panelSolicitud().acuerdo()).toBe(true);
  });

  it.each([
    ['pendiente', '2027-01-18', '2027-01-29', 'queda anulada'],
    ['aprobada', '2026-01-05', '2026-01-09', 'Úselo solo si se registró por error.'],
  ] as const)('permite anular una %s, con motivo', async (estado, desde, hasta, texto) => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ solicitudes: [solicitudFicticia({ estado, desde, hasta })] }),
    );
    const container = await crear();
    container.verSolicitud(1);
    await esperar();
    boton('anular')!.click();
    fixture.detectChanges();
    expect(el().textContent).toContain(texto);
    panelSolicitud().confirmar();
    expect(servicio.anular).not.toHaveBeenCalled();
  });

  it('sin permiso de edición el aviso no ofrece responder', async () => {
    await crear({ soloConsulta: true });
    expect(TestBed.inject(ShellPageContextService).context().aviso?.accion).toBeUndefined();
  });
});
