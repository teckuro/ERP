import { TestBed } from '@angular/core/testing';
import { importProvidersFrom, signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LucideAngularModule, TriangleAlert, X } from 'lucide-angular';

import { provideRouter } from '@angular/router';

import { provideErpPermisosStub } from '../../../../../../core/auth/testing/erp-permisos.stub';
import { EmpresaActivaService } from '../../../../../../core/services/empresa-activa.service';
import { NominaPeriodoService } from '../../../../services/nomina-periodo.service';
import type { NominaPeriodoResumen } from '../../../../models/nomina-periodo.models';
import { crearNominaResumen } from '../../../../models/nomina-periodo.models';
import type { NominaCreatePreview } from '../../../../models/nomina-creacion-preview.models';
import {
  AdminNominasModalNuevaNominaComponent,
  type NominaCreadaEvento,
} from './admin-nominas-modal-nueva-nomina.component';

function resumenMock(overrides: Partial<NominaPeriodoResumen> = {}): NominaPeriodoResumen {
  return crearNominaResumen({
    id: 'nom-creado',
    periodo: '2026-07',
    empresaId: '7',
    empresaNombre: 'Demo',
    tipo: 'mensual',
    estado: 'borrador',
    totalTrabajadores: 0,
    totalSegmentos: 0,
    totalHaberes: 0,
    totalDescuentos: 0,
    totalLiquido: 0,
    totalIncidenciasCriticas: 0,
    totalAdvertencias: 0,
    createdAt: '2026-07-01T00:00:00Z',
    updatedAt: '2026-07-01T00:00:00Z',
    ...overrides,
  });
}

function previewMock(overrides: Partial<NominaCreatePreview> = {}): NominaCreatePreview {
  return {
    periodo: '2026-07',
    tipo: 'mensual',
    naturaleza: 'liquidacion_legal',
    idEmpresa: 7,
    empresaNombre: 'Demo',
    codigoCiclo: '2026-07-MES',
    fechaInicio: '2026-07-01',
    fechaFin: '2026-07-31',
    plantillaCicloId: 'pl-1',
    incluidos: [],
    excluidos: [],
    conflictos: [],
    totales: { incluidos: 1, excluidos: 0, conflictos: 0 },
    puedeCrear: true,
    fingerprint: 'fp-abc',
    generadoEn: '2026-07-15T12:00:00Z',
    detallePaginado: true,
    ...overrides,
  };
}

function configurar(opts: {
  confirmar?: ReturnType<typeof vi.fn>;
  listar?: ReturnType<typeof vi.fn>;
  preview?: ReturnType<typeof vi.fn>;
  listarTrabajadores?: ReturnType<typeof vi.fn>;
  soloConsulta?: boolean;
  empresaSnap?: { idEmpresa: number; nombre: string; razonSocial: string; rut: string; dv: string } | null;
} = {}) {
  const empresaSnap = opts.empresaSnap === undefined
    ? { idEmpresa: 7, nombre: 'Demo', razonSocial: 'Demo S.A.', rut: '76', dv: 'K' }
    : opts.empresaSnap;
  const snapSignal = signal(empresaSnap);
  const empresaActiva = {
    empresa: () => snapSignal(),
    asegurarCargada: vi.fn().mockResolvedValue(snapSignal()),
  };
  const servicio = {
    confirmarCreacion: opts.confirmar ?? vi.fn().mockResolvedValue({
      idNominaPeriodo: 'nom-creado',
      estado: 'dotacion_generada',
      versionEstado: 1,
      codigoCiclo: '2026-07-MES',
      fechaInicio: '2026-07-01',
      fechaFin: '2026-07-31',
      totalTrabajadores: 1,
      siguientePaso: 'dotacion',
      reutilizada: false,
    }),
    previsualizarCreacion: opts.preview ?? vi.fn().mockResolvedValue(previewMock()),
    listarPreviewCreacionTrabajadores: opts.listarTrabajadores ?? vi.fn().mockResolvedValue({
      filas: [{ idPersona: 1, rut: '11.111.111-1', nombre: 'Ana Pérez', cargo: 'Analista' }],
      total: 1,
    }),
    obtenerCabeceraNomina: vi.fn().mockResolvedValue(resumenMock()),
    listarResumenes: opts.listar ?? vi.fn().mockResolvedValue([resumenMock()]),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      importProvidersFrom(LucideAngularModule.pick({ X, TriangleAlert })),
      provideRouter([]),
      provideErpPermisosStub({ soloConsulta: opts.soloConsulta }),
      { provide: NominaPeriodoService, useValue: servicio },
      { provide: EmpresaActivaService, useValue: empresaActiva },
    ],
  });
  return { servicio, empresaActiva };
}

function crearComponente(): AdminNominasModalNuevaNominaComponent {
  const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
  return fixture.componentInstance;
}

describe('AdminNominasModalNuevaNominaComponent (F04 — creación directa)', () => {
  beforeEach(() => {
    configurar();
  });

  it('Test 23 — inicializa con período actual, empresa preseleccionada y formulario listo', () => {
    const cmp = crearComponente();
    expect(cmp.periodo()).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(cmp.empresaId()).toBe('7');
    expect(cmp.puedePrevisualizar()).toBe(true);
    expect(cmp.puedeConfirmar()).toBe(false);
  });

  it('Test 24 — período inválido bloquea previsualizar', () => {
    const cmp = crearComponente();
    cmp.setPeriodo('2026/06');
    expect(cmp.periodoEsValido()).toBe(false);
    expect(cmp.puedePrevisualizar()).toBe(false);
    cmp.setPeriodo('2026-06');
    expect(cmp.puedePrevisualizar()).toBe(true);
  });

  it('Test 25 — crearNomina invoca confirmación F05 tras preview y emite (creada)', async () => {
    const { servicio } = configurar();
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    await cmp.previsualizarDotacion();

    let emitido: NominaCreadaEvento | null = null;
    cmp.creada.subscribe((r) => { emitido = r; });
    await cmp.crearNomina();

    expect(servicio.previsualizarCreacion).toHaveBeenCalledWith({
      periodo: '2026-07',
      tipo: 'mensual',
      codigoCiclo: null,
    });
    expect(servicio.confirmarCreacion).toHaveBeenCalledWith({
      periodo: '2026-07',
      tipo: 'mensual',
      fingerprint: 'fp-abc',
      codigoCiclo: '2026-07-MES',
    });
    expect(servicio.obtenerCabeceraNomina).toHaveBeenCalledWith('nom-creado');
    expect(emitido).not.toBeNull();
    expect(emitido!.resumen.id).toBe('nom-creado');
    expect(emitido!.siguientePaso).toBe('dotacion');
    expect(emitido!.totalTrabajadoresIniciales).toBe(1);
    expect(emitido!.reutilizada).toBe(false);
  });

  it('Test 26 — cerrarModal emite (cerrar) cuando no está guardando', () => {
    const cmp = crearComponente();
    let cerrado = false;
    cmp.cerrar.subscribe(() => { cerrado = true; });
    cmp.cerrarModal();
    expect(cerrado).toBe(true);
  });

  it('Test 27 — crearNomina sin preview previo NO llama al servicio', async () => {
    const { servicio } = configurar();
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    await cmp.crearNomina();
    expect(servicio.confirmarCreacion).not.toHaveBeenCalled();
  });

  it('Test 28 — error del servicio en preview se expone en error()', async () => {
    const preview = vi.fn().mockRejectedValue(new Error('falla preview'));
    configurar({ preview });
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    await cmp.previsualizarDotacion();
    expect(cmp.error()).toContain('previsualizar la dotación');
    expect(cmp.guardando()).toBe(false);
  });

  it('Test 29 — guardando=true durante la creación bloquea cerrarModal', async () => {
    const confirmar = vi.fn().mockImplementation(() => new Promise(() => undefined));
    configurar({ confirmar });
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    await cmp.previsualizarDotacion();

    let cerradoCount = 0;
    cmp.cerrar.subscribe(() => { cerradoCount += 1; });

    void cmp.crearNomina();
    await Promise.resolve();
    expect(cmp.guardando()).toBe(true);
    cmp.cerrarModal();
    expect(cerradoCount).toBe(0);
  });

  it('Test 30 — preview con conflictos bloquea confirmar y muestra error', async () => {
    const preview = vi.fn().mockResolvedValue(previewMock({
      conflictos: [{ motivo: 'duplicidad_nomina', motivoHumano: 'Ya existe', detalle: null }],
      totales: { incluidos: 1, excluidos: 0, conflictos: 1 },
      puedeCrear: false,
    }));
    const confirmar = vi.fn();
    configurar({ preview, confirmar });
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    await cmp.previsualizarDotacion();
    expect(cmp.error()).toContain('Ya existe');
    expect(cmp.previewListo()).toBe(false);
    expect(cmp.puedeConfirmar()).toBe(false);
    await cmp.crearNomina();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('habilita previsualizar aunque empresaId aún no esté sincronizado', () => {
    configurar({ empresaSnap: null });
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    cmp.empresaId.set('');
    expect(cmp.periodoEsValido()).toBe(true);
    expect(cmp.puedePrevisualizar()).toBe(true);
  });

  it('expone empresas desde empresasDisponibles para el selector', () => {
    configurar({ empresaSnap: null });
    const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
    fixture.componentRef.setInput('empresasDisponibles', [
      resumenMock({ empresaId: '42', empresaNombre: 'Acme' }),
    ]);
    const cmp = fixture.componentInstance;
    expect(cmp.empresas().map((e) => e.id)).toEqual(['42']);
    cmp.setEmpresa(cmp.empresas()[0]!.id);
    expect(cmp.empresaId()).toBe('42');
  });

  it('G4 — con empresa activa, la única opción es esa empresa (no las de nóminas antiguas)', () => {
    const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
    fixture.componentRef.setInput('empresasDisponibles', [
      resumenMock({ empresaId: '42', empresaNombre: 'Otra' }),
    ]);
    const cmp = fixture.componentInstance;
    expect(cmp.empresas()).toEqual([{ id: '7', nombre: 'Demo' }]);
    expect(cmp.multiplesEmpresas()).toBe(false);
  });

  it('G6 — advierte meses anteriores sin cerrar sin impedir previsualizar', () => {
    const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
    fixture.componentRef.setInput('empresasDisponibles', [
      resumenMock({ id: 'jun', periodo: '2026-06', empresaId: '7', estado: 'liquidada' }),
    ]);
    const cmp = fixture.componentInstance;
    cmp.setPeriodo('2026-07');
    fixture.detectChanges();
    expect(cmp.avisoMesesAbiertos()).toContain('sigue sin cerrar');
    expect(fixture.nativeElement.querySelector('[data-testid="aviso-meses-abiertos"]')).toBeTruthy();
    expect(cmp.puedePrevisualizar()).toBe(true);

    cmp.setPeriodo('2026-06');
    fixture.detectChanges();
    expect(cmp.avisoMesesAbiertos()).toBeNull();
  });

  it('previsualizar carga trabajadores paginados cuando detallePaginado=true', async () => {
    const listarTrabajadores = vi.fn().mockResolvedValue({
      filas: [{ idPersona: 2, rut: '22.222.222-2', nombre: 'Luis Gómez', cargo: null }],
      total: 1,
    });
    const { servicio } = configurar({ listarTrabajadores });
    const cmp = crearComponente();
    cmp.setPeriodo('2026-07');
    await cmp.previsualizarDotacion();

    expect(servicio.listarPreviewCreacionTrabajadores).toHaveBeenCalled();
    expect(cmp.filasPreview()).toHaveLength(1);
    expect(cmp.previewListo()).toBe(true);
  });

  it('detecta nómina existente en bandeja para el mismo período', () => {
    const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
    fixture.componentRef.setInput('empresasDisponibles', [
      resumenMock({ id: 'nom-existente', periodo: '2026-07', empresaId: '7', estado: 'borrador' }),
    ]);
    const cmp = fixture.componentInstance;
    cmp.setPeriodo('2026-07');
    cmp.empresaId.set('7');

    expect(cmp.avisoNominaExistente()?.title).toContain('Ya hay una nómina');
    expect(cmp.avisoNominaExistente()?.detail).toContain('reutilizará');
  });
});

describe('AdminNominasModalNuevaNominaComponent · tamaño de página guardado', () => {
  afterEach(() => localStorage.clear());

  function pagina(total: number) {
    const filas = Array.from({ length: total }, (_item, i) => ({ idPersona: i, rut: '1-9', nombre: `P${i}`, cargo: null }));
    return { filas, total: 300 };
  }

  it('sigue cargando hasta que llega la última página pedida, no la que se descarta', async () => {
    const respuestas: ((v: unknown) => void)[] = [];
    configurar({
      listarTrabajadores: vi.fn(() => new Promise((resolver) => respuestas.push(resolver))),
    });
    const cmp = crearComponente();
    TestBed.tick();
    const pagina = { filas: [{ idPersona: 1, rut: '1-9', nombre: 'Ana', cargo: null }], total: 1 };
    const previa = cmp.previsualizarDotacion();
    // La segunda la pide la grilla al aparecer.
    await vi.waitFor(() => expect(respuestas.length).toBe(2));

    respuestas[0](pagina);
    await previa;
    expect(cmp.filasPreview()).toHaveLength(0);
    expect(cmp.cargandoFilasPreview()).toBe(true);

    respuestas[1](pagina);
    await vi.waitFor(() => expect(cmp.filasPreview()).toHaveLength(1));
    expect(cmp.cargandoFilasPreview()).toBe(false);
  });

  it('si falla una página de la grilla lo informa y deja de cargar', async () => {
    const listarTrabajadores = vi
      .fn()
      .mockResolvedValueOnce({ filas: [], total: 0 })
      .mockRejectedValueOnce(new Error('red caída'));
    configurar({ listarTrabajadores });
    const cmp = crearComponente();
    TestBed.tick();
    await cmp.previsualizarDotacion();
    await cmp.manejarConsultaPreview({ page: 2, pageSize: 25, filterValues: {} } as never);
    expect(cmp.error()).toBeTruthy();
    expect(cmp.cargandoFilasPreview()).toBe(false);
  });

  it('una respuesta vieja que llega tarde no pisa la del tamaño guardado', async () => {
    let responderPrimera!: (valor: unknown) => void;
    const primera = new Promise((resolve) => (responderPrimera = resolve));
    const listarTrabajadores = vi.fn().mockReturnValueOnce(primera).mockResolvedValue(pagina(100));
    configurar({ listarTrabajadores });
    const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
    const cmp = fixture.componentInstance;
    localStorage.setItem(cmp.persistenceKeyPreview, JSON.stringify({ pageSize: 100 }));
    await fixture.whenStable();

    const previsualizacion = cmp.previsualizarDotacion();
    await vi.waitFor(() => expect(listarTrabajadores).toHaveBeenCalledTimes(2));
    responderPrimera(pagina(25));
    await previsualizacion;

    expect(listarTrabajadores.mock.calls[1]![3]).toEqual({ page: 1, pageSize: 100, total: 0 });
    expect(cmp.filasPreview()).toHaveLength(100);
  });
});

describe('AdminNominasModalNuevaNominaComponent · trabajadores excluidos', () => {
  const excluidos = [
    { idPersona: 8, rut: '8-0', nombre: 'Rosa Prueba', motivo: 'ficha_no_apta', motivoHumano: 'Ficha no apta para remuneraciones' },
    { idPersona: 9, rut: '9-0', nombre: 'Luis Prueba', motivo: 'persona_inactiva', motivoHumano: 'Persona inactiva en el período' },
  ];

  async function abrirExcluidos(opts: Parameters<typeof configurar>[0] = {}) {
    const listar = vi.fn().mockImplementation((_periodo, _tipo, clasificacion) =>
      Promise.resolve(clasificacion === 'excluidos' ? { filas: excluidos, total: 2 } : { filas: [], total: 0 }),
    );
    configurar({
      listarTrabajadores: listar,
      preview: vi.fn().mockResolvedValue(
        previewMock({ totales: { incluidos: 1, excluidos: 2, conflictos: 0 } }),
      ),
      ...opts,
    });
    const fixture = TestBed.createComponent(AdminNominasModalNuevaNominaComponent);
    fixture.detectChanges();
    await fixture.componentInstance.previsualizarDotacion();
    await fixture.componentInstance.alternarExcluidos();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('muestra por qué queda fuera cada uno y enlaza solo las fichas por completar', async () => {
    const fixture = await abrirExcluidos();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Ficha no apta para remuneraciones');
    expect(texto).toContain('Persona inactiva en el período');
    // La grilla dibuja cada fila dos veces (tabla y tarjeta móvil).
    const enlaces = [...fixture.nativeElement.querySelectorAll('a.adm-nom-modal__icono')].map(
      (a: HTMLAnchorElement) => a.getAttribute('href'),
    );
    expect([...new Set(enlaces)]).toEqual(['/empleados/8?desdeNomina=nueva']);
  });

  it('en solo consulta muestra los motivos sin ofrecer completar la ficha', async () => {
    const fixture = await abrirExcluidos({ soloConsulta: true });
    expect(fixture.nativeElement.textContent).toContain('Rosa Prueba');
    expect(fixture.nativeElement.querySelector('a.adm-nom-modal__icono')).toBeNull();
  });

  it('si no se pueden cargar vuelve a los incluidos y lo informa', async () => {
    const fixture = await abrirExcluidos({
      listarTrabajadores: vi.fn().mockImplementation((_p, _t, clasificacion) =>
        clasificacion === 'excluidos'
          ? Promise.reject(new Error('sin red'))
          : Promise.resolve({ filas: [], total: 0 }),
      ),
    });
    expect(fixture.componentInstance.verExcluidos()).toBe(false);
    expect(fixture.componentInstance.error()).toBeTruthy();
  });
});
