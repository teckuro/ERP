import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DataGridComponent } from './data-grid.component';
import type {
  DataGridColumn,
  DataGridFilter,
  DataGridResumenServidor,
  DataGridServerQuery,
} from './data-grid.types';

interface Persona {
  id: number;
  nombre: string;
  cargo: string;
  area: string;
  sueldo: number;
}

const CARGOS = ['Bodeguera', 'Chofer', 'Contadora'];
const personas: Persona[] = Array.from({ length: 30 }, (_, i) => ({
  id: i + 1,
  nombre: `Persona ${String(i + 1).padStart(2, '0')}`,
  cargo: CARGOS[i % 3],
  area: i % 3 === 2 ? 'Finanzas' : 'Logística',
  sueldo: 500000 + i * 10000,
}));
const columnas: DataGridColumn<Persona>[] = [
  { id: 'nombre', header: 'Nombre', field: 'nombre' },
  { id: 'cargo', header: 'Cargo', field: 'cargo' },
  { id: 'sueldo', header: 'Sueldo', field: 'sueldo', type: 'number' },
];
const filtros: DataGridFilter<Persona>[] = [
  { id: 'buscar', label: 'Persona', field: 'nombre', placeholder: 'Buscar por nombre' },
  { id: 'cargo', label: 'Cargo', field: 'cargo', type: 'multiple', tema: 'Trabajo' },
  { id: 'area', label: 'Área', field: 'area', type: 'multiple', tema: 'Trabajo' },
  { id: 'sueldo', label: 'Sueldo base', field: 'sueldo', type: 'number-range', tema: 'Pago' },
];

let fixture: ComponentFixture<DataGridComponent<Persona>>;
const host = () => fixture.nativeElement as HTMLElement;
const uno = <E extends HTMLElement>(selector: string) => host().querySelector<E>(selector);
const todos = (selector: string) => [...host().querySelectorAll<HTMLElement>(selector)];
const panel = () => uno('app-grid-panel-filtros');
const boton = (texto: string) =>
  todos('button').find((b) => b.textContent!.replace(/\s+/g, ' ').trim().startsWith(texto))!;
const opcion = (texto: string) =>
  todos('.detalle .casilla').find((o) => o.textContent!.includes(texto))!;
const recuadro = () => uno('.recuadro')?.textContent?.replace(/\s+/g, ' ').trim();

function pintar(): void {
  fixture.changeDetectorRef.markForCheck();
  fixture.detectChanges();
}

function pulsar(el: HTMLElement): void {
  el.click();
  pintar();
}

function tecla(el: EventTarget, key: string): KeyboardEvent {
  const evento = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  el.dispatchEvent(evento);
  pintar();
  return evento;
}

function crear(entradas: Record<string, unknown> = {}): void {
  fixture = TestBed.createComponent(DataGridComponent<Persona>);
  document.body.appendChild(fixture.nativeElement);
  const base = {
    columns: columnas,
    rows: personas,
    filters: filtros,
    panelFiltros: true,
    sustantivo: { uno: 'persona', varios: 'personas', ninguno: 'Nadie' },
  };
  for (const [clave, valor] of Object.entries({ ...base, ...entradas })) {
    fixture.componentRef.setInput(clave, valor);
  }
  fixture.detectChanges();
}

beforeEach(() => localStorage.clear());
afterEach(() => fixture.nativeElement.remove());

describe('Grilla con las opciones apagadas', () => {
  it('no agrega ninguna pieza nueva y conserva filtros, vacío y error de siempre', () => {
    crear({ panelFiltros: false, filtersEnabled: true, title: 'Personas' });
    const nuevas = () =>
      todos('*').filter(
        (el) => el.localName.startsWith('app-grid-') || el.className === 'recuadro',
      );
    expect(nuevas()).toEqual([]);
    expect(host().className).not.toContain('--panel');
    expect(uno('.data-grid-bar')!.hasAttribute('data-grid-filtros-zona')).toBe(false);
    expect(todos('.data-grid-filter-field').length).toBeGreaterThan(0);

    fixture.componentRef.setInput('rows', []);
    fixture.detectChanges();
    expect(uno('.data-grid-state--empty')).not.toBeNull();
    fixture.componentRef.setInput('mensajeError', 'Falló');
    fixture.detectChanges();
    expect(uno('.data-grid-state--error')!.textContent).toContain('Falló');
    expect(nuevas()).toEqual([]);
  });

  it('deja pasar la tecla «/»', () => {
    crear({ panelFiltros: false });
    expect(tecla(document.body, '/').defaultPrevented).toBe(false);
  });
});

describe('Panel de filtros', () => {
  it('agrupa por tema, sin la búsqueda, y cuenta con los demás filtros puestos', () => {
    crear();
    pulsar(boton('Filtros'));
    expect(todos('.lista h3').map((h) => h.textContent)).toEqual(['Trabajo', 'Pago']);
    expect(todos('.filtro').map((f) => f.dataset['id'])).toEqual(['cargo', 'area', 'sueldo']);

    pulsar(opcion('Bodeguera').querySelector('input')!);
    expect(uno('.ver')!.textContent.trim()).toBe('Ver 10 personas');
    expect(opcion('Chofer').textContent).toContain('10');
    pulsar(uno('[data-id="area"]')!);
    expect(opcion('Logística').textContent).toContain('10');
    expect(opcion('Finanzas').textContent).toContain('0');
  });

  it('suma opciones, las resume en una etiqueta y la X quita el filtro', () => {
    crear();
    pulsar(uno('[data-filtro="cargo"]')!);
    pulsar(opcion('Bodeguera').querySelector('input')!);
    pulsar(opcion('Chofer').querySelector('input')!);
    expect(uno('.etiqueta')!.textContent!.replace(/\s+/g, ' ')).toContain('Cargo: Bodeguera +1');
    expect(uno('.todos .cantidad')!.textContent).toBe('1');
    pulsar(uno('[data-quita="cargo"]')!);
    expect(uno('.etiqueta')).toBeNull();
    expect(fixture.componentInstance.totalRegistros).toBe(30);
  });

  it('encuentra opciones de cualquier filtro sin mirar tildes', () => {
    crear();
    pulsar(boton('Filtros'));
    const buscador = uno<HTMLInputElement>('[data-buscador]')!;
    buscador.value = 'logistica';
    buscador.dispatchEvent(new Event('input'));
    pintar();
    expect(todos('.filtro').map((f) => f.dataset['id'])).toEqual(['area']);
    pulsar(todos('.lista .casilla input')[0]);
    expect(uno('.ver')!.textContent.trim()).toBe('Ver 20 personas');
  });

  it('un rango al revés avisa y no se aplica', () => {
    crear();
    pulsar(boton('Filtros'));
    pulsar(uno('[data-id="sueldo"]')!);
    const [desde, hasta] = todos('.rango input') as HTMLInputElement[];
    const escribir = (campo: HTMLInputElement, valor: string) => {
      campo.value = valor;
      campo.dispatchEvent(new Event('change'));
      pintar();
    };
    escribir(desde, '700000');
    expect(desde.value).toBe('$700.000');
    expect(uno('.ver')!.textContent.trim()).toBe('Ver 10 personas');
    escribir(hasta, '600000');
    expect(uno('.error')!.textContent).toContain('mayor que «Hasta»');
    expect(uno('.ver')!.textContent.trim()).toBe('Ver 10 personas');
  });

  it('las flechas recorren la lista, Esc cierra y el foco vuelve a su botón', () => {
    crear();
    const origen = boton('Filtros');
    origen.focus();
    pulsar(origen);
    const buscador = uno('[data-buscador]')!;
    expect(document.activeElement).toBe(buscador);
    tecla(buscador, 'ArrowDown');
    tecla(document.activeElement!, 'ArrowDown');
    expect(uno('[aria-current="true"]')!.dataset['id']).toBe('area');
    tecla(document.activeElement!, 'ArrowRight');
    expect(document.activeElement!.closest('.detalle')).not.toBeNull();
    tecla(document.activeElement!, 'Escape');
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(origen);
  });

  it('tocar la lista lo cierra; tocar la barra, no', () => {
    crear();
    pulsar(boton('Filtros'));
    const tocar = (el: HTMLElement) => {
      el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      pintar();
    };
    tocar(uno('.data-grid-bar')!);
    expect(panel()).not.toBeNull();
    tocar(uno('tbody')!);
    expect(panel()).toBeNull();
  });

  it('no vuelve a contar si no cambian las filas ni los filtros', () => {
    const predicate = vi.fn((row: Persona, valor: unknown) =>
      (valor as string[]).includes(row.cargo),
    );
    const cargo = { ...filtros[1], options: CARGOS, predicate };
    crear({ filters: [cargo] });
    pulsar(boton('Filtros'));
    const llamadas = predicate.mock.calls.length;
    expect(llamadas).toBe(personas.length * CARGOS.length);
    pintar();
    pintar();
    expect(predicate).toHaveBeenCalledTimes(llamadas);
  });

  it('conserva un filtro aunque se oculte su columna', () => {
    crear();
    fixture.componentInstance.ponerFiltros([{ id: 'cargo', valor: ['Chofer'] }]);
    fixture.componentInstance.toggleColumn('cargo');
    pintar();
    expect(fixture.componentInstance.totalRegistros).toBe(10);
  });

  it('recupera lo guardado como valor suelto', () => {
    localStorage.setItem('prueba', JSON.stringify({ filterValues: { cargo: 'Chofer' } }));
    crear({ persistenceKey: 'prueba' });
    expect(fixture.componentInstance.totalRegistros).toBe(10);
    expect(uno('.etiqueta')!.textContent).toContain('Chofer');
  });
});

describe('Búsqueda', () => {
  it('«/» la enfoca, salvo al escribir en otro campo', () => {
    crear();
    const campo = uno('app-grid-busqueda input')!;
    const otro = document.createElement('input');
    host().appendChild(otro);
    otro.focus();
    expect(tecla(otro, '/').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(otro);
    expect(tecla(document.body, '/').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(campo);
  });
});

describe('Recuadro sin datos', () => {
  it('búsqueda sin nadie: se borra y vuelve la lista', () => {
    crear();
    fixture.componentInstance.buscar('zzz', 0);
    pintar();
    expect(recuadro()).toContain('Nadie coincide con «zzz»');
    pulsar(boton('Borrar la búsqueda'));
    expect(recuadro()).toBeUndefined();
    expect(document.activeElement).toBe(uno('app-grid-busqueda input'));
  });

  it('filtros sin nadie: propone el que devuelve más', () => {
    crear();
    fixture.componentInstance.ponerFiltros([
      { id: 'area', valor: ['Finanzas'] },
      { id: 'cargo', valor: ['Bodeguera', 'Chofer'] },
    ]);
    pintar();
    expect(recuadro()).toContain('Nadie cumple los 2 filtros a la vez');
    expect(recuadro()).toContain('Si quita Área: Finanzas, vuelven 20 personas.');
    pulsar(boton('Quitar Área'));
    expect(fixture.componentInstance.totalRegistros).toBe(20);
  });

  it('error: reintenta y conserva los filtros', () => {
    crear();
    const reintentar = vi.fn();
    fixture.componentInstance.retry.subscribe(reintentar);
    fixture.componentInstance.ponerFiltros([{ id: 'cargo', valor: ['Chofer'] }]);
    fixture.componentRef.setInput('mensajeError', 'Revise su red.');
    fixture.detectChanges();
    expect(uno('.data-grid-bar')).toBeNull();
    pulsar(boton('Reintentar'));
    expect(reintentar).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.filterValues['cargo']).toEqual(['Chofer']);
  });

  it('vacío inicial y caso propio los entrega la pantalla', () => {
    const accion = { id: 'agregar', label: 'Agregar empleado' };
    crear({ rows: [], vacioInicial: { titulo: 'Aún no hay empleados', texto: 'x', accion } });
    const elegida = vi.fn();
    fixture.componentInstance.accionVacio.subscribe(elegida);
    expect(uno('app-grid-busqueda')).toBeNull();
    pulsar(boton('Agregar empleado'));
    expect(elegida).toHaveBeenCalledWith('agregar');

    fixture.componentRef.setInput('casoVacioPropio', () => ({
      titulo: 'Nadie en alta',
      texto: '',
    }));
    fixture.detectChanges();
    expect(recuadro()).toContain('Nadie en alta');
    expect(uno('app-grid-busqueda')).not.toBeNull();
  });

  it('cargando no muestra el recuadro', () => {
    crear({ rows: [], loading: true });
    expect(recuadro()).toBeUndefined();
  });
});

describe('Ordenar en celular', () => {
  it('ordena al elegir y cierra con Listo', () => {
    crear();
    pulsar(boton('Ordenar'));
    const opciones = todos('app-grid-hoja-orden label');
    expect(opciones.map((o) => o.textContent!.trim())).toContain('Sueldo, mayor primero');
    pulsar(opciones[2].querySelector('input')!);
    expect(fixture.componentInstance.sortedRows[0].id).toBe(30);
    pulsar(boton('Listo'));
    expect(uno('app-grid-hoja-orden')).toBeNull();
  });
});

describe('filasVisiblesChange', () => {
  it('entrega las filas filtradas y ordenadas de todas las páginas, sin repetir', async () => {
    fixture = TestBed.createComponent(DataGridComponent<Persona>);
    const avisos: Persona[][] = [];
    fixture.componentInstance.filasVisiblesChange.subscribe((filas) => avisos.push(filas));
    fixture.componentRef.setInput('columns', columnas);
    fixture.componentRef.setInput('rows', personas);
    fixture.componentRef.setInput('filters', filtros);
    fixture.componentRef.setInput('panelFiltros', true);
    fixture.detectChanges();
    await Promise.resolve();
    expect(avisos.map((a) => a.length)).toEqual([30]);

    fixture.componentRef.setInput('rows', [...personas]);
    fixture.detectChanges();
    await Promise.resolve();
    expect(avisos).toHaveLength(1);

    fixture.componentInstance.ponerFiltros([{ id: 'cargo', valor: ['Chofer'] }]);
    fixture.componentInstance.ordenarPor({ columnId: 'sueldo', direction: 'desc', label: '' });
    pintar();
    await Promise.resolve();
    expect(avisos[1].map((p) => p.id).slice(0, 2)).toEqual([29, 26]);
  });
});

describe('Orden inicial y fila abierta', () => {
  const trackBy = (_i: number, persona: Persona) => persona.id;

  it('sin usarlos no marca ni ordena nada', () => {
    crear({ trackBy });
    expect(uno('[data-fila-abierta]')).toBeNull();
    expect(fixture.componentInstance.sortedRows[0].id).toBe(1);
  });

  it('abre con ese orden, pero manda el que eligió la persona la última vez', () => {
    const ordenInicial = { columnId: 'sueldo', direction: 'desc' };
    crear({ ordenInicial, persistenceKey: 'prueba' });
    expect(fixture.componentInstance.sortedRows[0].id).toBe(30);
    fixture.componentInstance.ordenarPor({ columnId: 'nombre', direction: 'asc', label: '' });
    pintar();
    fixture.nativeElement.remove();
    crear({ ordenInicial, persistenceKey: 'prueba' });
    expect(fixture.componentInstance.sortedRows[0].id).toBe(1);
  });

  it('marca la fila abierta y va a su página', () => {
    crear({ trackBy, maxItems: 10 });
    fixture.componentRef.setInput('filaAbierta', 25);
    fixture.detectChanges();
    expect(uno('tr[data-fila-abierta]')!.textContent).toContain('Persona 25');
    expect(uno('.data-grid-footer__summary')!.textContent).toContain('21–30 de 30');
    fixture.componentRef.setInput('filaAbierta', null);
    fixture.detectChanges();
    expect(uno('[data-fila-abierta]')).toBeNull();
  });
});

describe('Modo servidor', () => {
  it('no cuenta ni propone filtros, y consulta con los valores del panel', () => {
    crear({
      serverSide: true,
      totalRowCount: 3000,
      filters: [{ ...filtros[1], options: CARGOS }, filtros[2]],
    });
    const consulta = vi.fn();
    fixture.componentInstance.serverQueryChange.subscribe(consulta);
    pulsar(boton('Filtros'));
    expect(uno('.detalle .casilla em')).toBeNull();
    pulsar(opcion('Chofer').querySelector('input')!);
    expect(consulta.mock.lastCall![0].filterValues).toEqual({ cargo: ['Chofer'] });
    expect(boton('Ordenar')).toBeUndefined();

    fixture.componentRef.setInput('rows', []);
    fixture.componentRef.setInput('totalRowCount', 0);
    fixture.detectChanges();
    expect(recuadro()).toContain('Nadie cumple este filtro');
    expect(recuadro()).not.toContain('vuelve');
  });

  it('quien deja de cumplir el filtro al recargar sale de la selección', () => {
    crear({ selectable: true, trackBy: (_: number, fila: Persona) => fila.id });
    const grilla = fixture.componentInstance;
    grilla.filterValues = { cargo: ['Chofer'] };
    pintar();
    grilla.togglePageSelection({ target: { checked: true } } as unknown as Event);
    const antes = grilla.selectedRows.length;
    expect(antes).toBeGreaterThan(1);

    const corregido = grilla.selectedRows[0].id;
    fixture.componentRef.setInput(
      'rows',
      personas.map((p) => (p.id === corregido ? { ...p, cargo: 'Contadora' } : p)),
    );
    pintar();

    expect(grilla.selectedRows).toHaveLength(antes - 1);
    expect(grilla.selectedRows.map(({ id }) => id)).not.toContain(corregido);
  });

  it('la búsqueda va antes que las vistas y los filtros para el teclado', () => {
    crear({ title: 'Personas' });
    const partes = [...uno('.data-grid-bar')!.children].map((e) => e.className);
    expect(partes[0]).toContain('data-grid-bar__tools');
    expect(partes[1]).toContain('data-grid-bar__lead');
  });
});

describe('Modo servidor con resumen', () => {
  const trackBy = (_: number, fila: Persona) => fila.id;
  const resumen = (over: Partial<DataGridResumenServidor> = {}): DataGridResumenServidor => ({
    claves: personas.map(({ id }) => id),
    cuentas: { cargo: { Chofer: 700 } },
    fueraSoloPor: {},
    sinFiltros: 30,
    sinFilas: false,
    totales: { sueldo: '$99' },
    actualizando: false,
    ...over,
  });
  /** Como la pantalla real: al pedir otra página llegan solo sus filas. */
  function crearPaginada(entradas: Record<string, unknown> = {}): DataGridServerQuery[] {
    crear({
      serverSide: true,
      totalRowCount: 30,
      rows: personas.slice(0, 10),
      maxItems: 10,
      selectable: true,
      trackBy,
      resumenServidor: resumen(),
      filters: [{ ...filtros[1], options: CARGOS }],
      columns: columnas.map((c) => (c.id === 'sueldo' ? { ...c, total: () => 'local' } : c)),
      ...entradas,
    });
    const consultas: DataGridServerQuery[] = [];
    fixture.componentInstance.serverQueryChange.subscribe((c) => consultas.push(c));
    return consultas;
  }
  function poner(entradas: Record<string, unknown>): void {
    for (const [clave, valor] of Object.entries(entradas)) {
      fixture.componentRef.setInput(clave, valor);
    }
    fixture.detectChanges();
  }
  const elegir = (fila: Persona) =>
    fixture.componentInstance.toggleRowSelection(fila, {
      target: { checked: true },
    } as unknown as Event);
  const elegidos = () => fixture.componentInstance.selectedRows.map(({ id }) => id);

  it('muestra las cantidades y los totales que contó el servidor', () => {
    crearPaginada();
    expect(host().textContent).toContain('$99');
    expect(host().textContent).not.toContain('local');
    pulsar(boton('Filtros'));
    expect(opcion('Chofer').textContent).toContain('700');
  });

  it('ordenar pide el orden al servidor desde la primera página', () => {
    const consultas = crearPaginada();
    fixture.componentInstance.goToPage(2);
    fixture.componentInstance.toggleSort(fixture.componentInstance.visibleColumns[1]);
    expect(consultas.at(-1)).toMatchObject({
      page: 1,
      orden: { columnId: 'cargo', direction: 'asc' },
    });
  });

  it('la selección sigue entre páginas y suelta a quien salió del resultado', () => {
    crearPaginada();
    elegir(personas[0]);
    fixture.componentInstance.goToPage(2);
    poner({ rows: personas.slice(10, 20) });
    elegir(personas[10]);
    expect(elegidos()).toEqual([1, 11]);

    poner({ resumenServidor: resumen({ claves: [11, 12] }) });
    expect(elegidos()).toEqual([11]);
  });

  it('va a la página de la fila abierta aunque aún no haya llegado', () => {
    const consultas = crearPaginada();
    poner({ filaAbierta: 25 });
    expect(consultas.at(-1)?.page).toBe(3);
    poner({ rows: personas.slice(20) });
    expect(uno('tr[data-fila-abierta]')!.textContent).toContain('Persona 25');
  });

  it('sin filas propone quitar el filtro que devuelve más', () => {
    crearPaginada({
      rows: [],
      totalRowCount: 0,
      resumenServidor: resumen({ claves: [], fueraSoloPor: { cargo: 12 } }),
    });
    fixture.componentInstance.filterValues = { cargo: ['Chofer'] };
    pintar();
    expect(recuadro()).toContain('12');
  });

  it('mientras llega la página conserva las filas y avisa que está ocupada', () => {
    crearPaginada({ resumenServidor: resumen({ actualizando: true }) });
    expect(uno('[aria-busy="true"]')).not.toBeNull();
    expect(host().textContent).toContain('Persona 01');
  });
});
