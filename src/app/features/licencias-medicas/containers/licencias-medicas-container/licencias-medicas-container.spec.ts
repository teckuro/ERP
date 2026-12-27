import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import { LicenciasMedicasNovedadesOrquestador } from '../../facade/licencias-medicas-novedades.orquestador';
import { formularioDesdeLicencia } from '../../rules/licencia-formulario.rules';
import { LicenciasMedicasService } from '../../services/licencias-medicas.service';
import { licenciaFicticia } from '../../testing/licencias.fixtures';
import { LicenciasMedicasContainer } from './licencias-medicas-container';

const PENDIENTE = licenciaFicticia({ origen: 'correo', idIngreso: 7 });
const EN_NOMINA = licenciaFicticia({
  idLicencia: 2,
  folio: '3-2',
  estado: 'vinculada_nomina',
  fechaInicio: '2026-11-03',
  fechaTermino: '2026-11-05',
});

describe('LicenciasMedicasContainer', () => {
  let fixture: ComponentFixture<LicenciasMedicasContainer>;
  const licencias = { listar: vi.fn(), obtenerIngreso: vi.fn() };
  const orquestador = {
    guardarPorRevisar: vi.fn(),
    vincular: vi.fn(),
    rechazar: vi.fn(),
    desvincular: vi.fn(),
    reabrir: vi.fn(),
    informarSubsidio: vi.fn(),
  };
  const empleados = { listar: vi.fn() };
  const nomina = { listarResumenes: vi.fn() };
  const navigate = vi.fn();

  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    licencias.listar.mockResolvedValue([PENDIENTE, EN_NOMINA]);
    licencias.obtenerIngreso.mockResolvedValue(null);
    empleados.listar.mockResolvedValue([
      {
        id: 1,
        nombre: 'Ana Prueba Rojas',
        rut: '11.111.111-1',
        departamentoEmpresa: 'Ventas',
        idContrato: 10,
      },
    ]);
    nomina.listarResumenes.mockResolvedValue([]);
  });

  afterEach(() => localStorage.clear());

  async function crear(opciones: { soloConsulta?: boolean; licencia?: string } = {}) {
    TestBed.configureTestingModule({
      imports: [LicenciasMedicasContainer],
      providers: [
        provideErpPermisosStub(opciones),
        { provide: AuthService, useValue: { currentUser: signal({ id: 'usuario-1' }) } },
        { provide: LicenciasMedicasService, useValue: licencias },
        { provide: LicenciasMedicasNovedadesOrquestador, useValue: orquestador },
        { provide: EmpleadosService, useValue: empleados },
        { provide: NominaPeriodoService, useValue: nomina },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(
                opciones.licencia ? { licencia: opciones.licencia } : {},
              ),
            },
          },
        },
      ],
    });
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-12');
    fixture = TestBed.createComponent(LicenciasMedicasContainer);
    fixture.detectChanges();
    await esperar();
    await esperar();
    return fixture.componentInstance;
  }

  it('desde el aviso se revisa, se vincula con un clic y queda en la nómina', async () => {
    const container = await crear();
    const contexto = TestBed.inject(ShellPageContextService).context();
    expect(contexto.aviso?.titulo).toBe('1 licencia por revisar');
    contexto.aviso?.accion?.ejecutar();
    await esperar();
    expect(licencias.obtenerIngreso).toHaveBeenCalledWith(7);

    orquestador.guardarPorRevisar.mockResolvedValue(PENDIENTE);
    orquestador.vincular.mockResolvedValue({ ...PENDIENTE, estado: 'vinculada_nomina' });
    boton('vincular-licencia')!.click();
    await esperar();
    expect(orquestador.guardarPorRevisar).toHaveBeenCalledWith(
      expect.objectContaining({ idLicencia: 1, idContrato: 10, dias: 12 }),
    );
    expect(orquestador.vincular).toHaveBeenCalledWith(1, 'usuario-1');
    expect(container.panel()).toBeNull();
    expect(container.avisoBreve()).toBe('Licencia en la nómina');
    expect(container.filas()[0].estado).toBe('vinculada');
  });

  it('si una nueva se guarda pero no se vincula, el reintento sigue sobre la misma', async () => {
    const container = await crear();
    const nueva = licenciaFicticia({ idLicencia: 9, folio: '3-9' });
    orquestador.guardarPorRevisar.mockResolvedValue(nueva);
    orquestador.vincular.mockRejectedValue(new TypeError('Failed to fetch'));
    container.registrar();
    await container.vincular(formularioDesdeLicencia({ ...nueva, idLicencia: 0 }));
    expect(container.panel()).toEqual({ tipo: 'licencia', id: 9 });
    expect(container.errorPanel()).toContain('conexión');
    expect(container.licencias()).toHaveLength(3);
    await container.vincular(formularioDesdeLicencia(nueva));
    expect(orquestador.guardarPorRevisar).toHaveBeenLastCalledWith(
      expect.objectContaining({ idLicencia: 9 }),
    );
    expect(container.licencias()).toHaveLength(3);
  });

  it('rechazar exige el motivo', async () => {
    const container = await crear();
    container.abrir(1);
    fixture.detectChanges();
    boton('rechazar-licencia')!.click();
    fixture.detectChanges();
    const confirmar = () =>
      [...el().querySelectorAll<HTMLButtonElement>('app-message-box button')]
        .find((b) => b.textContent?.trim() === 'Rechazar')!
        .click();
    confirmar();
    fixture.detectChanges();
    expect(el().textContent).toContain('Escriba el motivo.');
    expect(orquestador.rechazar).not.toHaveBeenCalled();

    const motivo = el().querySelector<HTMLTextAreaElement>('#licencia-motivo')!;
    motivo.value = 'Duplicada';
    motivo.dispatchEvent(new Event('input'));
    orquestador.rechazar.mockResolvedValue({ ...PENDIENTE, estado: 'rechazada' });
    confirmar();
    await esperar();
    expect(orquestador.rechazar).toHaveBeenCalledWith(1, 'Duplicada');
  });

  it('si se cruza con otra de la nómina, no deja vincularla', async () => {
    licencias.listar.mockResolvedValue([
      PENDIENTE,
      { ...EN_NOMINA, fechaInicio: '2026-12-15', fechaTermino: '2026-12-16' },
    ]);
    const container = await crear();
    container.abrir(1);
    await esperar();
    expect(el().textContent).toContain('Se cruza con otra licencia del 15-12 al 16-12-2026');
    boton('vincular-licencia')!.click();
    await esperar();
    expect(orquestador.guardarPorRevisar).not.toHaveBeenCalled();
  });

  it('con las liquidaciones emitidas no se desvincula, solo se anota el subsidio', async () => {
    const container = await crear();
    container.abrir(2);
    fixture.detectChanges();
    expect(boton('desvincular-licencia')).not.toBeNull();

    nomina.listarResumenes.mockResolvedValue([
      { periodo: '2026-11', estado: 'cerrada', naturaleza: 'liquidacion_legal' },
    ]);
    await container.cargar();
    fixture.detectChanges();
    expect(boton('desvincular-licencia')).toBeNull();
    expect(el().textContent).toContain('rectifique esa nómina');

    const subsidio = el().querySelector<HTMLInputElement>('#licencia-subsidio')!;
    subsidio.value = '$ 150.000';
    subsidio.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    orquestador.informarSubsidio.mockResolvedValue({ ...EN_NOMINA, montoSubsidio: 150000 });
    boton('guardar-subsidio')!.click();
    await esperar();
    expect(orquestador.informarSubsidio).toHaveBeenCalledWith(EN_NOMINA, 150000);
  });

  it('el perfil de consulta ve el detalle sin botones que escriban', async () => {
    const container = await crear({ soloConsulta: true });
    expect(el().textContent).not.toContain('Registrar licencia');
    container.abrir(1);
    fixture.detectChanges();
    expect(el().querySelector('app-panel-licencia dl')).not.toBeNull();
    expect(el().querySelector('app-panel-licencia .pie')).toBeNull();
  });

  it('abre la licencia del enlace de Movimientos y limpia la dirección', async () => {
    const container = await crear({ licencia: '2' });
    expect(container.licenciaAbierta()).toEqual(EN_NOMINA);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { licencia: null }, replaceUrl: true }),
    );
  });

  it('muestra el error de carga, y si solo fallan las nóminas sigue', async () => {
    licencias.listar.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const container = await crear();
    expect(container.errorCarga()).toContain('conexión');
    nomina.listarResumenes.mockRejectedValue(new Error('42501'));
    await container.cargar();
    expect(container.errorCarga()).toBe('');
    expect(container.filas()).toHaveLength(2);
  });
});
