import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { datosFicticios } from '../../../vacaciones/testing/vacaciones.fixtures';
import { CertificadosService } from '../../../certificados/services/certificados.service';
import { ReportesService } from '../../services/reportes.service';
import {
  empleadoFicticio,
  licenciaFicticia,
  liquidacionFicticia,
  nominaFicticia,
} from '../../testing/reportes.fixtures';
import { ReportesContainer } from './reportes-container';

const mes = (filas: unknown[], sinAportes = false) => ({ filas, sinAportes });

describe('ReportesContainer', () => {
  let fixture: ComponentFixture<ReportesContainer>;
  let parametros: BehaviorSubject<Record<string, string>>;
  const servicio = {
    listarNominas: vi.fn(),
    liquidacionesDelMes: vi.fn(),
    empleados: vi.fn(),
    vacaciones: vi.fn(),
    licencias: vi.fn(),
  };

  const certificados = { contar: vi.fn(), listar: vi.fn(), trabajadores: vi.fn() };

  const shell = () => TestBed.inject(ShellPageContextService).context();
  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const nota = () =>
    (fixture.nativeElement as HTMLElement)
      .querySelector('.rep-nota [popover]')
      ?.textContent?.trim();
  const esperar = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((listo) => setTimeout(listo));
      fixture.detectChanges();
    }
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    servicio.listarNominas.mockResolvedValue([
      nominaFicticia({ periodo: '2026-10' }),
      nominaFicticia(),
    ]);
    servicio.liquidacionesDelMes.mockResolvedValue(mes([liquidacionFicticia()]));
    servicio.empleados.mockResolvedValue([empleadoFicticio()]);
    servicio.vacaciones.mockResolvedValue(datosFicticios());
    servicio.licencias.mockResolvedValue([licenciaFicticia()]);
    certificados.contar.mockResolvedValue(3);
    certificados.listar.mockResolvedValue([]);
  });

  const pestanas = () =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-grid-pestanas button')].map(
      (b) => b.textContent?.replace(/\s+/g, ' ').trim(),
    );

  async function crear(
    query: Record<string, string> = {},
    ajuste?: (permisos: ErpPermisosRemuneracionesService) => void,
  ) {
    parametros = new BehaviorSubject(query);
    TestBed.configureTestingModule({
      imports: [ReportesContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub(),
        { provide: ActivatedRoute, useValue: { queryParams: parametros } },
        { provide: ReportesService, useValue: servicio },
        { provide: CertificadosService, useValue: certificados },
      ],
    });
    TestBed.inject(PeriodoActivoService).periodoYm.set('2027-03');
    ajuste?.(TestBed.inject(ErpPermisosRemuneracionesService));
    fixture = TestBed.createComponent(ReportesContainer);
    fixture.detectChanges();
    await esperar();
    return fixture.componentInstance;
  }

  const sinVer = (...modulos: ('empleados' | 'licencias' | 'liquidaciones')[]) => {
    return (permisos: ErpPermisosRemuneracionesService) => {
      const signal = permisos.permisosModulos as unknown as {
        update: (f: (v: Record<string, unknown>) => Record<string, unknown>) => void;
      };
      signal.update((v) => ({
        ...v,
        ...Object.fromEntries(modulos.map((m) => [m, { ver: false, editar: false }])),
      }));
    };
  };

  it('muestra el catálogo sin pedir datos', async () => {
    await crear();
    expect(texto()).toContain('Vacaciones por pagar');
    expect(servicio.listarNominas).not.toHaveBeenCalled();
  });

  it('sin permisos dice que no hay reportes', async () => {
    await crear({ reporte: 'remuneraciones' }, sinVer('empleados', 'licencias', 'liquidaciones'));
    expect(texto()).toContain('No tiene reportes disponibles');
    expect(servicio.listarNominas).not.toHaveBeenCalled();
  });

  it('sin mes pedido ni liquidaciones en el global, abre el último que tiene', async () => {
    const container = await crear({ reporte: 'remuneraciones' });
    expect(container.periodo()).toBe('2026-11');
    expect(shell().mes?.etiqueta).toBe('Noviembre 2026');
    expect(shell().mes?.siguiente).toBeNull();
    expect(shell().breadcrumbs[1]).toEqual({ label: 'Reportes', path: '/reportes' });
    expect(container.filas()[0].area).toBe('CC Norte');
  });

  it('las flechas cambian el mes en la dirección', async () => {
    await crear({ reporte: 'remuneraciones' });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    shell().mes!.anterior!();
    expect(navegar.mock.calls[0][1]).toMatchObject({ queryParams: { periodo: '2026-10' } });
    parametros.next({ reporte: 'remuneraciones', periodo: '2026-10' });
    await esperar();
    expect(servicio.liquidacionesDelMes).toHaveBeenLastCalledWith(
      expect.anything(),
      '2026-10',
      true,
    );
  });

  it('descarta la respuesta vieja que llega tarde', async () => {
    let soltar!: (valor: unknown) => void;
    servicio.liquidacionesDelMes.mockReturnValueOnce(new Promise((r) => (soltar = r)));
    const container = await crear({ reporte: 'remuneraciones', periodo: '2026-10' });
    parametros.next({ reporte: 'remuneraciones', periodo: '2026-11' });
    await esperar();
    soltar(mes([liquidacionFicticia({ nombre: 'Respuesta vieja' })]));
    await esperar();
    expect(container.filas()[0].nombre).toBe('Ana Prueba Rojas');
    expect(container.periodo()).toBe('2026-11');
  });

  it('sin liquidaciones en el mes lo dice', async () => {
    servicio.liquidacionesDelMes.mockResolvedValue(mes([]));
    await crear({ reporte: 'costo-departamento' });
    expect(texto()).toContain('Este mes aún no tiene liquidaciones');
  });

  it('con error permite reintentar', async () => {
    servicio.liquidacionesDelMes.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const container = await crear({ reporte: 'remuneraciones' });
    expect(container.errorCarga()).toContain('conexión');
    expect(texto()).toContain('Reintentar');
    await container.cargar();
    expect(container.errorCarga()).toBe('');
    expect(container.filas()).toHaveLength(1);
  });

  it('si fallan los centros de costo muestra el resto y avisa', async () => {
    servicio.empleados.mockRejectedValue(new Error('x'));
    const container = await crear({ reporte: 'remuneraciones' });
    expect(container.filas()[0].area).toBe('Sin centro de costo');
    expect(nota()).toBe('No se pudieron leer los centros de costo.');
  });

  it('ausencias sin ver licencias: solo vacaciones y sin aviso', async () => {
    await crear({ reporte: 'ausencias' }, sinVer('licencias'));
    expect(servicio.licencias).not.toHaveBeenCalled();
    expect(nota()).toBeUndefined();
    expect(texto()).not.toContain('Licencia');
  });

  it('ausencias con ver solo licencias no pide empleados ni vacaciones', async () => {
    const container = await crear({ reporte: 'ausencias' }, sinVer('empleados'));
    expect(servicio.vacaciones).not.toHaveBeenCalled();
    expect(servicio.empleados).not.toHaveBeenCalled();
    expect(container.filas().map((f) => f.motivo)).toEqual(['Licencia médica']);
  });

  it('si fallan las licencias y no hay más, no dice que no hay ausencias', async () => {
    servicio.vacaciones.mockResolvedValue(datosFicticios({ solicitudes: [] }));
    servicio.licencias.mockRejectedValue(new Error('x'));
    await crear({ reporte: 'ausencias' });
    expect(texto()).toContain('No se pudo leer todo');
    expect(texto()).not.toContain('No hay ausencias');
    expect(nota()).toBe('No se pudieron leer las licencias médicas.');
  });

  it('avisa que no incluye los pagos extraordinarios del mes', async () => {
    servicio.listarNominas.mockResolvedValue([
      nominaFicticia(),
      nominaFicticia({ id: 'extra', naturaleza: 'pago_extraordinario' }),
    ]);
    await crear({ reporte: 'remuneraciones' });
    expect(nota()).toBe('No incluye los pagos extraordinarios de este mes.');
  });

  it('avisa si hay liquidaciones sin aportes de la empresa', async () => {
    servicio.liquidacionesDelMes.mockResolvedValue(mes([liquidacionFicticia()], true));
    await crear({ reporte: 'costo-departamento' });
    expect(nota()).toBe('Hay liquidaciones sin aportes de la empresa.');
  });

  it('cambios no pide aportes', async () => {
    await crear({ reporte: 'cambios' });
    expect(servicio.liquidacionesDelMes).toHaveBeenCalledWith(expect.anything(), '2026-11', false);
  });

  it('sin ver empleados no muestra centros de costo ni su filtro', async () => {
    servicio.liquidacionesDelMes.mockResolvedValue(
      mes([liquidacionFicticia({ centroCosto: 'Taller' })]),
    );
    const container = await crear(
      { reporte: 'remuneraciones', departamento: 'Taller' },
      sinVer('empleados'),
    );
    expect(container.filas()[0].area).toBeUndefined();
    expect(container.departamento()).toBe('');
    expect(texto()).not.toContain('Taller');
  });

  it('muestra la pestaña de certificados con su cantidad', async () => {
    await crear();
    expect(pestanas()).toEqual([expect.stringMatching(/^Reportes/), 'Certificados 3']);
  });

  it('abre los certificados desde la dirección', async () => {
    await crear({ pestana: 'certificados' });
    expect(certificados.listar).toHaveBeenCalled();
    expect(texto()).toContain('Aún no hay certificados');
  });

  it('sin ver empleados no hay pestañas ni certificados', async () => {
    await crear({ pestana: 'certificados' }, sinVer('empleados'));
    expect(pestanas()).toEqual([]);
    expect(certificados.listar).not.toHaveBeenCalled();
    expect(certificados.contar).not.toHaveBeenCalled();
  });

  it('si no puede contar los certificados, los reportes siguen', async () => {
    certificados.contar.mockRejectedValue(new Error('x'));
    await crear();
    expect(texto()).toContain('Vacaciones por pagar');
    expect(pestanas()[1]).toBe('Certificados');
  });
});
