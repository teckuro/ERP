import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { CambiosSinGuardarService } from '../../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import type { FormularioMovimiento } from '../../models/movimiento-vista.model';
import { presentarPersonas } from '../../presenters/movimientos-vista.presenter';
import { conceptoFicticio, empleadoFicticio } from '../../testing/movimientos.fixtures';
import { PanelRegistroMovimientoComponent } from './panel-registro-movimiento.component';

const PERSONAS = presentarPersonas([
  empleadoFicticio(),
  empleadoFicticio({ id: 2, nombre: 'Ana Prueba Soto', rut: '22.222.222-2' }),
  empleadoFicticio({ id: 3, nombre: 'Luis Ejemplo Díaz', departamentoEmpresa: 'Ventas' }),
]);

describe('PanelRegistroMovimientoComponent', () => {
  let fixture: ComponentFixture<PanelRegistroMovimientoComponent>;
  let guardado: FormularioMovimiento | null;
  let cerrado: boolean;

  const host = () => fixture.nativeElement as HTMLElement;
  const estable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const escribir = async (selector: string, texto: string) => {
    const campo = host().querySelector<HTMLInputElement>(selector)!;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    await estable();
  };
  const nombres = () =>
    [...host().querySelectorAll('.persona')].map((fila) => fila.textContent?.trim() ?? '');
  const tocar = async (selector: string, indice = 0) => {
    host().querySelectorAll<HTMLElement>(selector)[indice].click();
    await estable();
  };

  beforeEach(async () => {
    guardado = null;
    cerrado = false;
    fixture = TestBed.createComponent(PanelRegistroMovimientoComponent);
    fixture.componentRef.setInput('periodo', '2026-12');
    fixture.componentRef.setInput('personas', PERSONAS);
    fixture.componentRef.setInput('conceptos', [conceptoFicticio()]);
    fixture.componentInstance.guardar.subscribe((datos) => (guardado = datos));
    fixture.componentInstance.cerrar.subscribe(() => (cerrado = true));
    await estable();
  });

  it('al guardar vacío marca lo que falta y no envía', async () => {
    await tocar('[data-testid="guardar-movimiento"]');

    expect(guardado).toBeNull();
    expect(host().textContent).toContain('Elija al menos a una persona.');
    expect(host().textContent).toContain('Elija un concepto.');
  });

  it('busca sin tildes y deja seguir eligiendo con el mismo texto', async () => {
    await escribir('#mov-personas', 'ana');
    expect(nombres()).toHaveLength(2);
    await tocar('.persona');

    expect(nombres()).toHaveLength(2);
    await tocar('.persona', 1);
    expect(host().querySelector<HTMLInputElement>('#mov-personas')?.value).toBe('');
    expect(host().querySelector('[data-testid="guardar-movimiento"]')?.textContent).toContain(
      '2 personas',
    );
  });

  it('ofrece agregar un área completa', async () => {
    await escribir('#mov-personas', 'bodega');
    await tocar('.enlace');

    expect(nombres()).toHaveLength(2);
  });

  it('envía el monto como número', async () => {
    await escribir('#mov-personas', 'luis');
    await tocar('.persona');
    fixture.componentInstance.cambiar({ idConcepto: 5 });
    await escribir('#mov-monto', '80.000');
    await tocar('[data-testid="guardar-movimiento"]');

    expect(guardado).toMatchObject({ tipo: 'mes', personas: [3], idConcepto: 5, monto: 80_000 });
  });

  it('cierra directo si no se escribió nada y pregunta si hay datos', async () => {
    await escribir('#mov-monto', '1000');
    const cambios = TestBed.inject(CambiosSinGuardarService);
    await tocar('.panel-lateral__x');
    expect(cerrado).toBe(false);
    expect(cambios.pregunta()).not.toBeNull();

    await escribir('#mov-monto', '');
    cambios.seguirEditando();
    await tocar('.panel-lateral__x');
    expect(cerrado).toBe(true);
  });

  it('en horas extra pide las horas y deja el monto como opcional', async () => {
    fixture.componentRef.setInput('conceptos', [
      conceptoFicticio({ idConcepto: 3, codigo: 'HORAS_EXTRAS', nombre: 'Horas extras' }),
    ]);
    await escribir('#mov-personas', 'luis');
    await tocar('.persona');
    fixture.componentInstance.cambiar({ idConcepto: 3 });
    await estable();
    await tocar('[data-testid="guardar-movimiento"]');

    expect(guardado).toBeNull();
    expect(host().textContent).toContain('Escriba las horas.');
    expect(host().querySelector('#mov-cantidad')).toBeNull();
    expect(host().querySelector('#mov-monto')?.closest('details')).not.toBeNull();

    await escribir('#mov-horas', '6,5');
    await tocar('[data-testid="guardar-movimiento"]');

    expect(guardado).toMatchObject({ idConcepto: 3, cantidad: 6.5, monto: null });
  });
});
