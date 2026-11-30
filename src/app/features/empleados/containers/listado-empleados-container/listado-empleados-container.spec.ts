import { importProvidersFrom } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight, Home } from 'lucide-angular/src/icons';

import type { DataGridBulkActionEvent } from '../../../../shared/components/ui/data-grid';
import type { EmpleadoListado, NominaDePersona } from '../../models/empleado-listado.model';
import { EmpleadosService } from '../../services/empleados.service';
import { ListadoEmpleadosContainer } from './listado-empleados-container';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';

describe('ListadoEmpleadosContainer', () => {
  let component: ListadoEmpleadosContainer;
  let fixture: ComponentFixture<ListadoEmpleadosContainer>;

  const ana = { id: 1, nombre: 'Ana Rojas', estado: 'activo' } as EmpleadoListado;
  const luis = { id: 2, nombre: 'Luis Soto', estado: 'activo' } as EmpleadoListado;
  const actualizar = vi.fn();
  const listarNominas = vi.fn();

  const masiva = (value: string, rows: EmpleadoListado[]): DataGridBulkActionEvent<EmpleadoListado> => ({
    action: 'deactivate',
    value,
    label: value === 'inactivo' ? 'Inactivo' : 'Suspendido',
    rows,
  });
  const enNomina = (id: number): Map<number, NominaDePersona[]> =>
    new Map([[id, [{ periodo: '2026-06', estado: 'calculada' }]]]);

  beforeEach(async () => {
    actualizar.mockReset().mockImplementation(async (ids: number[]) => ids);
    listarNominas.mockReset().mockResolvedValue(new Map());

    await TestBed.configureTestingModule({
      imports: [ListadoEmpleadosContainer],
      providers: [
        provideErpPermisosStub(),
        provideRouter([]),
        importProvidersFrom(LucideAngularModule.pick({ Home, ChevronRight })),
        {
          provide: EmpleadosService,
          useValue: {
            listarConCompletitud: async () => [],
            actualizarEstadoPersonas: actualizar,
            listarNominasDePersonas: listarNominas,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ListadoEmpleadosContainer);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('desactivar en masa omite a quienes están en nóminas abiertas e informa quiénes son', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('inactivo', [ana, luis]));

    expect(listarNominas).toHaveBeenCalledWith([1, 2]);
    expect(actualizar).toHaveBeenCalledWith([1], 'inactivo');
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'partial', processed: 1, total: 2 });
    expect(component.bloqueosDesactivar()).toEqual([{ id: 2, nombre: 'Luis Soto', periodos: ['2026-06'] }]);
  });

  it('el detalle de los omitidos se muestra en pantalla', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('inactivo', [ana, luis]));
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();

    const texto = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')?.textContent;
    expect(texto).toContain('No se desactivó 1 empleado');
    expect(texto).toContain('Luis Soto: Junio 2026');
  });

  it('si todos están en nóminas abiertas no escribe nada', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('inactivo', [luis]));

    expect(actualizar).not.toHaveBeenCalled();
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'error', processed: 0, total: 1 });
  });

  it('si no se pueden revisar las nóminas no desactiva a nadie', async () => {
    listarNominas.mockRejectedValue(new Error('Failed to fetch'));

    await component.manejarAccionMasiva(masiva('inactivo', [ana]));

    expect(actualizar).not.toHaveBeenCalled();
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'error', processed: 0 });
    expect(component.cargandoAccionMasiva()).toBe(false);
  });

  it('otros estados no revisan nóminas', async () => {
    await component.manejarAccionMasiva(masiva('suspendido', [luis]));

    expect(listarNominas).not.toHaveBeenCalled();
    expect(actualizar).toHaveBeenCalledWith([2], 'suspendido');
  });

  it('desde el menú de la fila: bloquea con motivo o pide confirmación', async () => {
    listarNominas.mockResolvedValue(enNomina(2));
    await component.solicitarDesactivar(luis);
    expect(component.motivoBloqueoDesactivar()).toContain('Junio 2026');
    expect(component.empleadoPorDesactivar()).toBeNull();

    await component.solicitarDesactivar(ana);
    expect(component.empleadoPorDesactivar()).toBe(ana);
  });

  it('al confirmar vuelve a revisar, por si la nómina cambió mientras tanto', async () => {
    await component.solicitarDesactivar(luis);
    listarNominas.mockResolvedValue(enNomina(2));
    await component.confirmarDesactivar();

    expect(actualizar).not.toHaveBeenCalled();
    expect(component.bloqueosDesactivar()).toHaveLength(1);
  });
});
