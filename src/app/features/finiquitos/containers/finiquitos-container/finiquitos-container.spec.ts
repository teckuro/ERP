import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { DocumentoLiquidacionService } from '../../../../core/services/documento-liquidacion.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PanelFormularioComponent } from '../../components/panel-formulario/panel-formulario.component';
import type { DatosFiniquitos } from '../../models/finiquito.model';
import { FiniquitosService } from '../../services/finiquitos.service';
import {
  contextoFicticio,
  finiquitoFicticio,
  trabajadorFicticio,
} from '../../testing/finiquitos.fixtures';
import { FiniquitosContainer } from './finiquitos-container';

describe('FiniquitosContainer', () => {
  let fixture: ComponentFixture<FiniquitosContainer>;
  let parametros: BehaviorSubject<Record<string, string>>;
  const servicio = {
    cargar: vi.fn(),
    contexto: vi.fn(),
    historial: vi.fn(),
    guardar: vi.fn(),
    comprobar: vi.fn(),
    aprobar: vi.fn(),
    eliminar: vi.fn(),
    anular: vi.fn(),
    firmar: vi.fn(),
  };

  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };
  const datos = (cambios: Partial<DatosFiniquitos> = {}): DatosFiniquitos => ({
    finiquitos: [finiquitoFicticio()],
    candidatos: [trabajadorFicticio({ idContrato: 20, nombre: 'Luis Prueba Soto' })],
    ...cambios,
  });

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    parametros = new BehaviorSubject<Record<string, string>>({});
    servicio.cargar.mockResolvedValue(datos());
    servicio.historial.mockResolvedValue([]);
    servicio.contexto.mockResolvedValue(contextoFicticio());
  });

  async function crear(opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [FiniquitosContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub(opciones),
        { provide: ActivatedRoute, useValue: { queryParams: parametros } },
        { provide: FiniquitosService, useValue: servicio },
        {
          provide: DocumentoLiquidacionService,
          useValue: {
            obtenerEmpresaDocumento: vi.fn().mockResolvedValue({ razonSocial: 'Empresa Prueba' }),
          },
        },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(FiniquitosContainer);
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
  });

  it('sin finiquitos muestra el estado vacío', async () => {
    servicio.cargar.mockResolvedValue(datos({ finiquitos: [] }));
    await crear();
    expect(el().textContent).toContain('Aún no hay finiquitos');
  });

  it('sin las tres comprobaciones no aprueba', async () => {
    const container = await crear();
    container.ver(1);
    await esperar();
    boton('aprobar')!.click();
    fixture.detectChanges();
    expect(el().textContent).toContain('Falta marcar 3 comprobaciones');
    expect(servicio.aprobar).not.toHaveBeenCalled();
  });

  it('al marcar una casilla la guarda de inmediato', async () => {
    const container = await crear();
    container.ver(1);
    await esperar();
    el().querySelector<HTMLInputElement>('[data-testid="cotizacionesPagadas"]')!.click();
    await esperar();
    expect(servicio.comprobar).toHaveBeenCalledWith(1, {
      avisoEnviado: false,
      cotizacionesPagadas: true,
      alimentosRevisado: false,
    });
  });

  it('marcar las tres seguidas no pierde ninguna y aprobar espera a que se guarden', async () => {
    const orden: string[] = [];
    servicio.comprobar.mockImplementation(async () => {
      await new Promise((listo) => setTimeout(listo, 5));
      orden.push('comprobar');
    });
    servicio.aprobar.mockImplementation(async () => void orden.push('aprobar'));
    const container = await crear();
    container.ver(1);
    await esperar();
    for (const clave of ['avisoEnviado', 'cotizacionesPagadas', 'alimentosRevisado']) {
      el().querySelector<HTMLInputElement>(`[data-testid="${clave}"]`)!.click();
      fixture.detectChanges();
    }
    await container.aprobar();
    expect(servicio.comprobar).toHaveBeenLastCalledWith(1, {
      avisoEnviado: true,
      cotizacionesPagadas: true,
      alimentosRevisado: true,
    });
    expect(orden).toEqual(['comprobar', 'comprobar', 'comprobar', 'aprobar']);
  });

  it('si la casilla no se guarda lo dice y vuelve a lo que hay en la base', async () => {
    servicio.comprobar.mockRejectedValue(new TypeError('Failed to fetch'));
    const container = await crear();
    container.ver(1);
    await esperar();
    await container.comprobar({
      avisoEnviado: true,
      cotizacionesPagadas: false,
      alimentosRevisado: false,
    });
    expect(container.errorPanel()).toContain('conexión');
    expect(container.finiquito()?.avisoEnviado).toBe(false);
  });

  it('el rechazo de la base se muestra y el panel sigue abierto', async () => {
    const container = await crear();
    container.ver(1);
    await esperar();
    servicio.aprobar.mockRejectedValue(new Error('La liquidación incluida debe estar autorizada.'));
    await container.aprobar();
    fixture.detectChanges();
    expect(el().textContent).toContain('La liquidación incluida debe estar autorizada.');
    expect(container.panel()).toEqual({ tipo: 'ver', id: 1 });
  });

  it('antes del término no ofrece registrar la firma', async () => {
    servicio.cargar.mockResolvedValue(
      datos({ finiquitos: [finiquitoFicticio({ estado: 'aprobado', termino: '2999-01-01' })] }),
    );
    const container = await crear();
    container.ver(1);
    await esperar();
    expect(boton('registrar-firma')).toBeNull();
    expect(boton('desde-termino')).not.toBeNull();
    expect(boton('anular')).not.toBeNull();
  });

  it('el perfil de consulta no ve botones que escriban', async () => {
    const container = await crear({ soloConsulta: true });
    expect(el().textContent).not.toContain('Nuevo finiquito');
    container.ver(1);
    await esperar();
    expect(boton('aprobar')).toBeNull();
    expect(boton('eliminar')).toBeNull();
    container.nuevo();
    expect(container.panel()).toEqual({ tipo: 'ver', id: 1 });
  });

  it('aprobar envía el total visto', async () => {
    servicio.cargar.mockResolvedValue(
      datos({
        finiquitos: [
          finiquitoFicticio({
            avisoEnviado: true,
            cotizacionesPagadas: true,
            alimentosRevisado: true,
          }),
        ],
      }),
    );
    const container = await crear();
    container.ver(1);
    await esperar();
    await container.aprobar();
    expect(servicio.aprobar).toHaveBeenCalledWith(1, 616_667);
  });

  it('un documento en borrador se ve marcado y no se imprime', async () => {
    const container = await crear();
    container.ver(1);
    await esperar();
    const pestana = Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'Documento',
    )!;
    pestana.click();
    await esperar();
    expect(el().querySelector('[data-testid="marca-documento"]')?.textContent).toContain(
      'Borrador',
    );
    expect(boton('imprimir')).toBeNull();
  });

  it('quien solo consulta y llega sin finiquito ve el aviso y el enlace a la ficha', async () => {
    parametros.next({ contrato: '20' });
    const container = await crear({ soloConsulta: true });
    expect(container.panel()).toEqual({ tipo: 'sin-finiquito', idContrato: 20 });
    expect(el().textContent).toContain('Esta persona no tiene finiquito');
    expect(el().querySelector('a[href="/empleados/7"]')).not.toBeNull();
  });

  it('en fallecimiento registra el recibo con quién recibe', async () => {
    servicio.cargar.mockResolvedValue(
      datos({
        finiquitos: [
          finiquitoFicticio({
            causal: 5,
            estado: 'aprobado',
            trabajador: trabajadorFicticio({ fechaTermino: '2026-12-18', causalTermino: 5 }),
          }),
        ],
      }),
    );
    const container = await crear();
    container.ver(1);
    await esperar();
    expect(boton('registrar-firma')!.textContent).toContain('Registrar recibo');
    boton('registrar-firma')!.click();
    await esperar();
    const campo = el().querySelector<HTMLInputElement>('#registro-recibe')!;
    campo.value = 'Persona Prueba';
    campo.dispatchEvent(new Event('input'));
    boton('guardar-registro')!.click();
    await esperar();
    expect(servicio.firmar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ ante: 'recibo', recibe: 'Persona Prueba', reserva: '' }),
    );
  });

  it('si el término del contrato cambió no ofrece firmar', async () => {
    servicio.cargar.mockResolvedValue(
      datos({ finiquitos: [finiquitoFicticio({ estado: 'aprobado' })] }),
    );
    const container = await crear();
    container.ver(1);
    await esperar();
    expect(el().querySelector('[data-testid="contrato-cambiado"]')).not.toBeNull();
    expect(boton('registrar-firma')).toBeNull();
  });

  it('?contrato= abre su finiquito', async () => {
    parametros.next({ contrato: '10' });
    const container = await crear();
    expect(container.panel()).toEqual({ tipo: 'ver', id: 1 });
  });

  it('?contrato= sin finiquito abre el formulario con esa persona', async () => {
    parametros.next({ contrato: '20' });
    const container = await crear();
    expect(container.panel()).toEqual({ tipo: 'nuevo', idContrato: 20 });
  });

  it('al cerrar un formulario con cambios pregunta antes', async () => {
    const container = await crear();
    container.nuevo(20);
    fixture.detectChanges();
    const formulario = fixture.debugElement.query(By.directive(PanelFormularioComponent))
      .componentInstance as PanelFormularioComponent;
    formulario.cambiar('causal', 4);
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('.panel-lateral__x')!.click();
    const cambios = TestBed.inject(CambiosSinGuardarService);
    expect(cambios.pregunta()).not.toBeNull();
    expect(container.panel()).not.toBeNull();
    cambios.descartar();
    expect(container.panel()).toBeNull();
  });

  it('calcula en vivo y guarda con el total esperado', async () => {
    servicio.contexto.mockResolvedValue(contextoFicticio({ idContrato: 20 }));
    servicio.guardar.mockResolvedValue(1);
    const container = await crear();
    container.nuevo(20);
    fixture.detectChanges();
    const formulario = fixture.debugElement.query(By.directive(PanelFormularioComponent))
      .componentInstance as PanelFormularioComponent;
    formulario.cambiar('causal', 4);
    formulario.cambiarFechaPago('2026-12-31');
    formulario.cambiarTermino('2026-12-18');
    fixture.detectChanges();
    await esperar();
    expect(servicio.contexto).toHaveBeenCalledWith(
      expect.objectContaining({ idContrato: 20 }),
      { idContrato: 20, termino: '2026-12-18', fechaPago: '2026-12-31' },
      { liquidaciones: true, licencias: true },
    );
    expect(boton('guardar-finiquito')!.disabled).toBe(false);
    boton('guardar-finiquito')!.click();
    await esperar();
    expect(servicio.guardar).toHaveBeenCalledWith(
      expect.objectContaining({ id: null, idContrato: 20, totalEsperado: 616_667 }),
    );
    expect(container.avisoBreve()).toBe('Finiquito creado');
  });
});
