import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { UsoEmpresaStore } from '../../../../core/empresa-uso/uso-empresa.store';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import type { DatosEmpresaMes, ParametrosVista } from '../../models/parametros-vista.model';
import { DatosEmpresaParametrosService } from '../../services/datos-empresa-parametros.service';
import { ParametrosGeneralesService } from '../../services/parametros-generales.service';
import { clienteConfig, crearVista, periodoInfo } from '../../testing/parametros.fixtures';
import { ParametrosContainer } from './parametros-container';

const DATOS: DatosEmpresaMes = {
  caja: 1,
  idMutual: 1,
  tasaAdicional: 1.02,
  ausencias: 'BASE_30',
  gratificacion: true,
};

describe('ParametrosContainer', () => {
  let fixture: ComponentFixture<ParametrosContainer>;
  const datos = { cargar: vi.fn(), confirmar: vi.fn() };
  const parametros = { invalidarCache: vi.fn() };
  const navigate = vi.fn();

  const confirmada = (cambios: Partial<ParametrosVista> = {}) => {
    const vista = crearVista(cambios);
    vista.actual.config = clienteConfig({
      estadoReconciliacionOficial: 'actualizado_con_oficiales',
      fechaReconciliacionOficial: '2026-05-01T00:00:00',
    });
    return vista;
  };
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };
  const aviso = () => TestBed.inject(ShellPageContextService).context().aviso;
  const elemento = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    datos.cargar.mockResolvedValue(crearVista());
  });

  afterEach(() => localStorage.clear());

  async function crear(opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [ParametrosContainer],
      providers: [
        provideErpPermisosStub(opciones),
        { provide: DatosEmpresaParametrosService, useValue: datos },
        { provide: ParametrosGeneralesService, useValue: parametros },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-05');
    fixture = TestBed.createComponent(ParametrosContainer);
    fixture.detectChanges();
    await esperar();
    return fixture.componentInstance;
  }

  it('mantiene con un clic los datos del último mes confirmado', async () => {
    const container = await crear();
    expect(aviso()?.accion?.label).toBe('Mantener los de Abril 2026');
    datos.cargar.mockResolvedValue(confirmada());
    aviso()?.accion?.ejecutar();
    await esperar();
    expect(datos.confirmar).toHaveBeenCalledWith(expect.anything(), DATOS, true);
    expect(container.panelAbierto()).toBe(false);
    expect(container.avisoBreve()).toBe('Datos de Abril 2026 confirmados para este mes');
  });

  it('si no se pudieron mantener, avisa y el mes sigue por confirmar', async () => {
    const container = await crear();
    datos.confirmar.mockRejectedValue(new TypeError('Failed to fetch'));
    aviso()?.accion?.ejecutar();
    await esperar();
    expect(container.errorAccion()).toContain('conexión');
    expect(container.confirmado()).toBe(false);
  });

  it('desde el aviso se confirman los datos y el mes queda listo', async () => {
    datos.cargar.mockResolvedValue(crearVista({ ultimaConfig: null }));
    const container = await crear();
    expect(aviso()?.titulo).toBe('Confirme los datos de la empresa');
    aviso()?.accion?.ejecutar();
    fixture.detectChanges();
    expect(elemento().querySelector('app-panel-datos-empresa')).not.toBeNull();

    datos.cargar.mockResolvedValue(confirmada());
    await container.confirmar(DATOS);
    await esperar();

    expect(datos.confirmar).toHaveBeenCalledWith(expect.anything(), DATOS, true);
    expect(container.panelAbierto()).toBe(false);
    expect(container.avisoBreve()).toBe('Datos de la empresa confirmados');
    aviso()?.accion?.ejecutar();
    expect(navigate).toHaveBeenCalledWith(['/remuneraciones/novedades-mensuales']);
  });

  it('«Qué usa su empresa» abre las preguntas y no los datos de la empresa', async () => {
    const container = await crear();
    const uso = TestBed.inject(UsoEmpresaStore);
    const filas = () => [...elemento().querySelectorAll<HTMLButtonElement>('button')];
    const abre = (texto: string) => filas().find((b) => b.textContent?.trim().startsWith(texto));
    expect(abre('Qué usa su empresa')).toBeUndefined();

    uso.respuestas.set(null);
    fixture.detectChanges();
    abre('Qué usa su empresa')?.click();
    expect(uso.pedido()).toBe(true);
    expect(container.panelAbierto()).toBe(false);
  });

  it('si no se pudo guardar, el panel sigue abierto con el motivo', async () => {
    const container = await crear();
    container.abrirPanel();
    datos.confirmar.mockRejectedValue(new TypeError('Failed to fetch'));
    await container.confirmar(DATOS);
    expect(container.panelAbierto()).toBe(true);
    expect(container.errorPanel()).toContain('conexión');
    expect(container.guardando()).toBe(false);
  });

  it('toma los oficiales nuevos con un clic y mantiene lo que eligió la empresa', async () => {
    const vista = confirmada();
    vista.actual.config!.uf = 1;
    vista.actual.config!.fechaActualizacion = '2026-05-01T00:00:01';
    datos.cargar.mockResolvedValue(vista);
    const container = await crear();
    expect(aviso()?.titulo).toBe('Los datos oficiales cambiaron');
    aviso()?.accion?.ejecutar();
    await esperar();
    expect(datos.confirmar).toHaveBeenCalledWith(vista, DATOS, true);
    expect(container.avisoBreve()).toBe('Datos oficiales actualizados');
  });

  it('con perfil de consulta o mes cerrado no se confirma nada', async () => {
    const container = await crear({ soloConsulta: true });
    expect(aviso()?.accion).toBeUndefined();
    await container.confirmar(DATOS);
    expect(datos.confirmar).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    datos.cargar.mockResolvedValue(crearVista({ periodoRemuneracion: periodoInfo('cerrado') }));
    expect((await crear()).puedeConfirmar()).toBe(false);
  });

  it('las flechas cambian el mes de trabajo y descartan la respuesta atrasada', async () => {
    const container = await crear();
    let responderAbril!: (vista: ParametrosVista) => void;
    datos.cargar.mockReturnValueOnce(new Promise((listo) => (responderAbril = listo)));
    const mes = () => TestBed.inject(ShellPageContextService).context().mes;
    mes()?.anterior?.();
    await esperar();
    expect(datos.cargar).toHaveBeenLastCalledWith('2026-04');

    const mayo = confirmada();
    datos.cargar.mockResolvedValue(mayo);
    mes()?.siguiente?.();
    await esperar();
    responderAbril(crearVista());
    await esperar();
    expect(container.vista()).toBe(mayo);
  });

  it('muestra el error de carga y al reintentar vuelve a consultar la base', async () => {
    datos.cargar.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const container = await crear();
    expect(container.errorCarga()).toContain('conexión');
    expect(aviso()).toBeUndefined();
    await container.cargar(true);
    expect(parametros.invalidarCache).toHaveBeenCalled();
    expect(container.errorCarga()).toBe('');
    expect(container.filas().length).toBeGreaterThan(0);
  });
});
