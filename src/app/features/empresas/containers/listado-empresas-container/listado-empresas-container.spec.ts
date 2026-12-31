import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { EmpresasService } from '../../services/empresas.service';
import { empresaFicticia, filaFicticia, MUTUALES_FICTICIAS } from '../../testing/empresas.fixtures';
import { ListadoEmpresasContainer } from './listado-empresas-container';

const SIN_COMUNA = empresaFicticia({ comuna: null, region: null });

describe('ListadoEmpresasContainer', () => {
  let fixture: ComponentFixture<unknown>;
  const servicio = {
    listar: vi.fn(),
    contarTrabajadores: vi.fn(),
    listarOrganismosMutual: vi.fn(),
    obtenerPorId: vi.fn(),
    guardar: vi.fn(),
  };
  const empresaActiva = { empresaActivaId: signal(7), cargar: vi.fn() };

  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };
  const escribir = (id: string, valor: string) => {
    const campo = el().querySelector<HTMLInputElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    servicio.listar.mockResolvedValue([filaFicticia({ comuna: null, faltan: ['comuna'] })]);
    servicio.contarTrabajadores.mockResolvedValue(new Map([[7, 12]]));
    servicio.listarOrganismosMutual.mockResolvedValue(MUTUALES_FICTICIAS);
    servicio.obtenerPorId.mockResolvedValue(SIN_COMUNA);
  });

  afterEach(() => localStorage.clear());

  async function crear(url = '/empresas', opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideErpPermisosStub(opciones),
        provideRouter([{ path: 'empresas', component: ListadoEmpresasContainer }]),
        { provide: EmpresasService, useValue: servicio },
        { provide: EmpresaActivaService, useValue: empresaActiva },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const container = await harness.navigateByUrl(url, ListadoEmpresasContainer);
    fixture = harness.fixture;
    await esperar();
    await esperar();
    return container;
  }

  it('desde el aviso se completa lo que falta y la ficha queda al día', async () => {
    const container = await crear();
    const { aviso } = TestBed.inject(ShellPageContextService).context();
    expect(aviso?.titulo).toBe('Faltan datos para declarar');
    aviso?.accion?.ejecutar();
    await esperar();
    await esperar();
    expect(TestBed.inject(Router).url).toBe('/empresas?empresa=7');
    expect(container.formulario()).not.toBeNull();

    boton('guardar-empresa')!.click();
    await esperar();
    expect(el().textContent).toContain('Elija la comuna. La DT la exige.');
    expect(servicio.guardar).not.toHaveBeenCalled();

    container.cambiar({ comuna: 'Curicó' });
    servicio.guardar.mockResolvedValue(empresaFicticia());
    await container.guardar();
    expect(servicio.guardar).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ comuna: 'Curicó', region: 'Maule', aplicaMutual: true }),
      '76.000.000-0',
      '11.111.111-1',
    );
    expect(container.formulario()).toBeNull();
    expect(container.avisoBreve()).toBe('Datos de la empresa al día');
    expect(empresaActiva.cargar).toHaveBeenCalled();
  });

  it('si todavía falta algo, guarda y pasa a la pestaña siguiente', async () => {
    const container = await crear('/empresas?empresa=7');
    container.editar();
    container.cambiar({ comuna: 'Curicó' });
    servicio.guardar.mockResolvedValue(empresaFicticia({ tasaAdicionalDiferenciada: null }));
    await container.guardar();
    expect(container.pestana()).toBe('mutual');
    expect(container.formulario()).not.toBeNull();
    expect(container.avisoBreve()).toBe('Guardado. Falta la tasa de la mutual');
  });

  it('si no se puede guardar, conserva lo escrito y dice por qué', async () => {
    const container = await crear('/empresas?empresa=7');
    container.editar();
    container.cambiar({ comuna: 'Curicó' });
    servicio.guardar.mockRejectedValue(new TypeError('Failed to fetch'));
    await container.guardar();
    expect(container.errorGuardado()).toContain('conexión');
    expect(container.formulario()?.comuna).toBe('Curicó');
  });

  it('pregunta antes de perder lo escrito, al cerrar y al salir', async () => {
    const container = await crear('/empresas?empresa=7');
    boton('editar-ficha-empresa')!.click();
    fixture.detectChanges();
    escribir('empresa-giro', 'Transporte');
    boton('cancelar-empresa')!.click();
    fixture.detectChanges();
    const cambios = TestBed.inject(CambiosSinGuardarService);
    expect(cambios.pregunta()).not.toBeNull();
    cambios.seguirEditando();
    expect(container.formulario()?.giro).toBe('Transporte');
    expect(cambios.hayCambios()).toBe(true);

    boton('cancelar-empresa')!.click();
    cambios.descartar();
    expect(container.formulario()).toBeNull();
    expect(cambios.hayCambios()).toBe(false);
  });

  it('el perfil de consulta ve la ficha sin botones que escriban', async () => {
    await crear('/empresas?empresa=7', { soloConsulta: true });
    expect(boton('editar-empresa')).toBeNull();
    expect(boton('editar-ficha-empresa')).toBeNull();
    expect(boton('empresa-faltan')?.textContent).toContain('Falta la comuna');
  });

  it('avisa si la empresa no existe o el listado no carga', async () => {
    servicio.obtenerPorId.mockResolvedValue(null);
    servicio.listar.mockRejectedValue(new TypeError('Failed to fetch'));
    const container = await crear('/empresas?empresa=99');
    expect(container.errorCarga()).toContain('No se encontró la empresa');
    expect(container.errorListado()).toContain('conexión');
  });

  it('el dueño elige el plan y el menú de su empresa cambia al guardar (PLAN-01)', async () => {
    servicio.obtenerPorId.mockResolvedValue(empresaFicticia());
    const container = await crear('/empresas?empresa=7');
    expect(el().textContent).toContain('Sin plan');
    container.editar();
    await esperar();
    const lista = el().querySelector<HTMLSelectElement>('#empresa-plan')!;
    expect([...lista.options].map((o) => o.text.trim())).toEqual([
      'Sin plan',
      'Esencial',
      'Completo',
      'Avanzado',
    ]);
    lista.selectedIndex = 1;
    lista.dispatchEvent(new Event('change'));
    await esperar();
    expect(container.formulario()?.plan).toBe('esencial');
    expect(el().querySelector('app-aviso-info')?.textContent).toContain('Todo lo que pide la ley');

    servicio.guardar.mockResolvedValue(empresaFicticia({ plan: 'esencial' }));
    await container.guardar();
    expect(servicio.guardar.mock.calls[0][1]).toMatchObject({ plan: 'esencial' });
    expect(TestBed.inject(PlanEmpresaStore).plan()).toBe('esencial');
  });
});
