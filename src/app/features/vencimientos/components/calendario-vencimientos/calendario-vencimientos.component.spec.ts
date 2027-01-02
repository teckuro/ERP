import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { presentarVencimientos } from '../../presenters/vencimientos-vista.presenter';
import { CalendarioVencimientosComponent } from './calendario-vencimientos.component';

const HOY = '2027-01-02';
const filas = (...fechas: string[]) =>
  presentarVencimientos(
    fechas.map((fecha, i) => ({
      id: `recordatorio-${i}`,
      fecha,
      titulo: `Aviso ${fecha}`,
      detalle: '',
      tipo: 'Recordatorio' as const,
      listo: false,
      ruta: '',
      queryParams: {},
      estado: 'a-tiempo' as const,
    })),
    HOY,
  );

describe('CalendarioVencimientosComponent', () => {
  let fixture: ComponentFixture<CalendarioVencimientosComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const crear = (...fechas: string[]) => {
    fixture = TestBed.createComponent(CalendarioVencimientosComponent);
    fixture.componentRef.setInput('filas', filas(...fechas));
    fixture.componentRef.setInput('hoy', HOY);
    fixture.detectChanges();
    return fixture.componentInstance;
  };
  beforeEach(() => TestBed.configureTestingModule({ imports: [CalendarioVencimientosComponent] }));

  it('parte en el plazo más próximo y pasa al día que se aprieta', () => {
    crear('2027-01-13', '2027-01-29');
    const titulo = () => el().querySelector('#ven-dia')?.textContent;
    expect(titulo()).toContain('Miércoles 13 de enero');
    el().querySelector<HTMLButtonElement>('[data-dia="2027-01-29"]')!.click();
    fixture.detectChanges();
    expect(titulo()).toContain('Viernes 29 de enero');
  });

  it('un día vencido no se elige: lleva el foco a su fila', () => {
    const calendario = crear('2026-12-30', '2027-01-13');
    document.body.append(el());
    el().querySelector<HTMLButtonElement>('[data-dia="2026-12-30"]')!.click();
    expect(calendario.elegido()).toBeNull();
    expect(document.activeElement?.textContent).toContain('Aviso 2026-12-30');
    el().remove();
  });

  it('dos toques seguidos a la flecha avanzan dos meses', () => {
    const calendario = crear('2027-01-13', '2027-04-10');
    const primero = calendario.mes();
    calendario.cambiarMes(1);
    calendario.cambiarMes(1);
    const tercero = calendario.mes();
    calendario.cambiarMes(-1);
    calendario.cambiarMes(-1);
    expect(tercero).not.toBe(primero);
    expect(calendario.mes()).toBe(primero);
  });

  it('en celular la flecha salta los meses sin plazos, de ida y de vuelta', () => {
    const calendario = crear('2027-01-13', '2027-01-29', '2027-06-10');
    calendario.pantalla.set({ host: 390, ventana: 390 });
    fixture.detectChanges();
    expect(el().querySelectorAll('[data-seccion]')).toHaveLength(3);
    calendario.cambiarMes(1);
    expect(calendario.mes()).toBe('Junio 2027');
    expect(calendario.puedeAvanzar()).toBe(false);
    calendario.cambiarMes(-1);
    expect(calendario.mes()).toBe('Enero 2027');
    expect(calendario.puedeRetroceder()).toBe(false);
  });
});
