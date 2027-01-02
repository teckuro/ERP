import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { CalendarInputComponent } from './calendar-input/calendar-input.component';
import { SearchSelectComponent, type SearchSelectValue } from './search-select.component';

@Component({
  standalone: true,
  imports: [SearchSelectComponent, CalendarInputComponent],
  template: `
    <label for="cargo">Cargo</label>
    <app-search-select
      id="cargo"
      placeholder="Seleccione un cargo"
      [options]="opciones"
      [clearable]="true"
      [invalid]="invalido"
      [ariaDescribedby]="describe"
      (valueChange)="valor = $event"
    />
    <div class="sin-label">
      <app-search-select placeholder="Seleccione un filtro" [options]="opciones" />
    </div>
    <div class="con-nombre">
      <app-search-select ariaLabel="Sucursal" placeholder="Seleccione" [options]="opciones" />
    </div>
    <label for="ingreso">Fecha de ingreso</label>
    <app-calendar-input id="ingreso" [invalid]="invalido" [ariaDescribedby]="describe" />
  `,
})
class HostComponent {
  opciones = [{ value: 1, label: 'Analista' }];
  invalido = false;
  describe = '';
  valor: SearchSelectValue = null;
}

describe('accesibilidad de los controles compartidos', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;

  const disparador = (ambito = 'app-search-select'): HTMLButtonElement =>
    el.querySelector<HTMLButtonElement>(`${ambito} button.select-field`)!;
  const calendario = (): HTMLInputElement => el.querySelector<HTMLInputElement>('app-calendar-input input')!;

  async function actualizar(): Promise<void> {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    // El calendario parte en el mes de hoy.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14) });
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await actualizar();
  });

  afterEach(() => {
    el.remove();
    vi.useRealTimers();
  });

  it('el id queda solo en el control, para que <label for> lo encuentre', () => {
    expect(el.querySelectorAll('#cargo')).toHaveLength(1);
    expect(el.querySelector('#cargo')).toBe(disparador());
    expect(el.querySelectorAll('#ingreso')).toHaveLength(1);
    expect(el.querySelector('#ingreso')).toBe(calendario());
    expect(el.querySelector<HTMLLabelElement>('label[for="cargo"]')!.control).toBe(disparador());
    expect(el.querySelector<HTMLLabelElement>('label[for="ingreso"]')!.control).toBe(calendario());
  });

  it('con <label for> no tapa su nombre con el placeholder', () => {
    expect(disparador().hasAttribute('aria-label')).toBe(false);
  });

  it('sin label usa el placeholder como nombre', () => {
    expect(disparador('.sin-label').getAttribute('aria-label')).toBe('Seleccione un filtro');
  });

  it('un ariaLabel explícito tiene prioridad', () => {
    expect(disparador('.con-nombre').getAttribute('aria-label')).toBe('Sucursal');
  });

  it('el disparador es un combobox que abre un listbox', async () => {
    expect(disparador().getAttribute('role')).toBe('combobox');
    expect(disparador().getAttribute('aria-haspopup')).toBe('listbox');
    expect(disparador().hasAttribute('aria-controls')).toBe(false);

    disparador().click();
    await actualizar();

    const panel = document.getElementById(disparador().getAttribute('aria-controls')!);
    expect(panel?.getAttribute('role')).toBe('listbox');
    disparador().click();
  });

  it('informa el error y lo enlaza con su mensaje', async () => {
    for (const control of [disparador(), calendario()]) {
      expect(control.hasAttribute('aria-invalid')).toBe(false);
      expect(control.hasAttribute('aria-describedby')).toBe(false);
    }

    fixture.componentInstance.invalido = true;
    fixture.componentInstance.describe = 'campo-error';
    await actualizar();

    for (const control of [disparador(), calendario()]) {
      expect(control.getAttribute('aria-invalid')).toBe('true');
      expect(control.getAttribute('aria-describedby')).toBe('campo-error');
    }
  });

  it('limpiar es un botón propio, alcanzable con Tab, y devuelve el foco al campo', async () => {
    const select = fixture.debugElement.query((d) => d.name === 'app-search-select')
      .componentInstance as SearchSelectComponent;
    select.writeValue(1);
    fixture.componentInstance.valor = 1;
    await actualizar();

    const limpiar = el.querySelector<HTMLButtonElement>('button.select-icon-button')!;
    expect(limpiar).not.toBeNull();
    expect(limpiar.closest('.select-field')).toBeNull();
    expect(limpiar.tabIndex).toBe(0);
    expect(limpiar.getAttribute('aria-label')).toBe('Limpiar selección');

    limpiar.focus();
    limpiar.click();
    await actualizar();

    expect(fixture.componentInstance.valor).toBeNull();
    expect(el.querySelector('button.select-icon-button')).toBeNull();
    expect(document.activeElement).toBe(disparador());
    expect(select.open).toBe(false);
  });

  it('el calendario dice el mes que muestra y se cierra al pasar a otro campo', async () => {
    const campo = calendario();
    campo.focus();
    campo.value = '14-12-2026';
    campo.dispatchEvent(new Event('input'));
    await actualizar();
    const mes = el.querySelector<HTMLSelectElement>('[aria-label="Seleccionar mes"]')!;
    expect(mes.selectedOptions[0].textContent?.trim()).toBe('diciembre');

    mes.focus();
    await actualizar();
    expect(el.querySelector('.calendar-popover')).not.toBeNull();
    disparador().focus();
    await actualizar();
    expect(el.querySelector('.calendar-popover')).toBeNull();
  });
});
