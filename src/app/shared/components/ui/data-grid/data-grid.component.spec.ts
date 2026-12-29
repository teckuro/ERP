import { Component, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GridPestanasComponent } from './data-grid-piezas';
import { DataGridComponent } from './data-grid.component';
import { DataGridRowDetailDirective } from './data-grid.directives';
import type { DataGridColumn, DataGridFilter } from './data-grid.types';

interface TestRow {
  id: number;
  name: string;
}

const columns: DataGridColumn<TestRow>[] = [
  { id: 'name', header: 'Nombre', field: 'name' },
];

const rows: TestRow[] = Array.from({ length: 30 }, (_item, index) => ({
  id: index + 1,
  name: `Item ${index + 1}`,
}));

describe('DataGridComponent orden accesible', () => {
  it('informa el orden en el encabezado y no en el botón', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentRef.setInput('columns', [
      { id: 'name', header: 'Nombre', field: 'name', sortable: true },
      { id: 'acciones', header: '', sortable: false },
    ]);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();

    const [nombre, acciones] = (fixture.nativeElement as HTMLElement).querySelectorAll('thead th.data-grid-head-cell');
    const boton = nombre.querySelector('button')!;
    expect(nombre.getAttribute('aria-sort')).toBe('none');
    expect(acciones.hasAttribute('aria-sort')).toBe(false);
    expect(boton.hasAttribute('aria-sort')).toBe(false);

    boton.click();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(nombre.getAttribute('aria-sort')).toBe('ascending');
  });
});

describe('DataGridComponent dato principal fijo en tableta', () => {
  const fijas = (...destacadas: boolean[]) => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const cols = destacadas.map((destacada, i): DataGridColumn<TestRow> => ({
      id: `c${i}`,
      header: `C${i}`,
      width: '120px',
      destacada,
    }));
    fixture.componentRef.setInput('columns', cols);
    fixture.componentRef.setInput('rows', rows.slice(0, 1));
    fixture.detectChanges();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody td')].map((td) =>
      td.classList.contains('data-grid-fija--1') ? 1 : td.classList.contains('data-grid-fija--2') ? 2 : 0,
    );
  };

  it('fija la destacada, o las dos si son dos', () => {
    expect(fijas(false, true, false)).toEqual([0, 1, 0]);
    expect(fijas(false, true, true)).toEqual([0, 2, 1]);
  });

  it('con tres fija solo la última y sin destacadas, ninguna', () => {
    expect(fijas(true, true, true, false)).toEqual([0, 0, 1, 0]);
    expect(fijas(false, false)).toEqual([0, 0]);
  });
});

describe('DataGridComponent columna Acciones fija', () => {
  function celdasFijas(cols: DataGridColumn<TestRow>[]): { th: string[]; td: number } {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentRef.setInput('columns', cols);
    fixture.componentRef.setInput('rows', rows.slice(0, 2));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      th: [...el.querySelectorAll('thead th.data-grid-actions-cell')].map((th) => th.textContent!.trim()),
      td: el.querySelectorAll('tbody td.data-grid-actions-cell').length,
    };
  }
  const acciones: DataGridColumn<TestRow> = { id: 'acciones', header: 'Acciones', sortable: false };

  it('fija la columna Acciones cuando es la última', () => {
    expect(celdasFijas([...columns, acciones])).toEqual({ th: ['Acciones'], td: 2 });
  });

  it('no fija nada si Acciones no es la última o no existe', () => {
    expect(celdasFijas([acciones, ...columns])).toEqual({ th: [], td: 0 });
    expect(celdasFijas(columns)).toEqual({ th: [], td: 0 });
  });
});

describe('DataGridComponent toolbar operativa', () => {
  it('pagina solo en el pie: total, página y registros por página', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentInstance.columns = columns;
    fixture.componentInstance.rows = rows;
    fixture.componentInstance.toolbarLayout = 'operativa';
    fixture.componentInstance.maxItems = 10;
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const pie = el.querySelector('.data-grid-footer')!;
    expect(el.querySelectorAll('.data-grid-footer')).toHaveLength(1);
    expect(pie.textContent).toContain('de 30');
    expect(pie.querySelector('.data-grid-footer__page-input')).not.toBeNull();
    expect(pie.querySelector('.data-grid-footer__page-size-select')).not.toBeNull();
  });

  it('modo default conserva footer de paginacion', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentInstance.columns = columns;
    fixture.componentInstance.rows = rows;
    fixture.componentInstance.toolbarLayout = 'default';
    fixture.componentInstance.maxItems = 10;
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.data-grid-toolbar--operativa')).toBeNull();
    expect(el.querySelector('.data-grid-footer')).not.toBeNull();
  });

  it('firstPage y lastPage navegan al inicio y al final', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows;
    component.toolbarLayout = 'operativa';
    component.maxItems = 10;
    fixture.detectChanges();

    component.goToPage(3);
    expect(component.currentPage).toBe(3);

    component.firstPage();
    expect(component.currentPage).toBe(1);

    component.lastPage();
    expect(component.currentPage).toBe(3);
  });

  it('modo servidor usa totalRowCount para paginar sin recortar filas', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows.slice(0, 5);
    component.serverSide = true;
    component.totalRowCount = 120;
    component.toolbarLayout = 'operativa';
    component.maxItems = 10;
    fixture.detectChanges();

    expect(component.pagedRows.length).toBe(5);
    expect(component.totalPages).toBe(12);
    expect(component.rangeEnd).toBe(10);
  });

  it('modo servidor emite serverQueryChange al cambiar de página', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows.slice(0, 10);
    component.serverSide = true;
    component.totalRowCount = 120;
    component.maxItems = 10;
    fixture.detectChanges();

    const emitted: unknown[] = [];
    component.serverQueryChange.subscribe((query) => emitted.push(query));

    component.nextPage();

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({ page: 2, pageSize: 10 });
  });
});

// ---------------------------------------------------------------------------
// Filas expandibles (opt-in)
// ---------------------------------------------------------------------------

@Component({
  standalone: true,
  imports: [DataGridComponent, DataGridRowDetailDirective],
  template: `
    <app-data-grid
      [columns]="columns"
      [rows]="rows"
      [expandableRows]="true"
      [rowExpansionKey]="rowKeyFn"
    >
      <ng-template appDataGridRowDetail let-row let-i="index">
        <div class="detalle-test" [attr.data-row-id]="row.id">
          Detalle de {{ row.name }} (índice {{ i }})
        </div>
      </ng-template>
    </app-data-grid>
  `,
})
class HostExpandableComponent {
  columns = columns;
  rows = rows.slice(0, 5);
  rowKeyFn = (row: TestRow) => row.id;
  @ViewChild(DataGridComponent) grid!: DataGridComponent<TestRow>;
}

describe('DataGridComponent · filas expandibles', () => {
  it('expansionEnabled es false cuando no se proyecta appDataGridRowDetail', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const cmp = fixture.componentInstance;
    cmp.columns = columns;
    cmp.rows = rows.slice(0, 3);
    cmp.expandableRows = true;
    fixture.detectChanges();
    expect(cmp.expansionEnabled).toBe(false);
  });

  it('expansionEnabled es true cuando se habilita el flag Y se proyecta el template', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.grid.expansionEnabled).toBe(true);
  });

  it('toggleRowExpansion alterna estado y emite evento', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    const eventos: Array<{ row: TestRow; expanded: boolean }> = [];
    grid.rowExpandToggle.subscribe((evt) => eventos.push(evt));

    const fila = fixture.componentInstance.rows[0];
    expect(grid.isRowExpanded(fila)).toBe(false);

    grid.toggleRowExpansion(fila);
    expect(grid.isRowExpanded(fila)).toBe(true);
    expect(eventos.at(-1)).toEqual({ row: fila, expanded: true });

    grid.toggleRowExpansion(fila);
    expect(grid.isRowExpanded(fila)).toBe(false);
    expect(eventos.at(-1)).toEqual({ row: fila, expanded: false });
  });

  it('collapseRowExpansion no emite si la fila no estaba expandida', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    const eventos: Array<{ row: TestRow; expanded: boolean }> = [];
    grid.rowExpandToggle.subscribe((evt) => eventos.push(evt));

    grid.collapseRowExpansion(fixture.componentInstance.rows[0]);
    expect(eventos).toHaveLength(0);
  });

  it('collapseAllExpansions vacía el estado para todas las filas', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    const filas = fixture.componentInstance.rows;

    grid.toggleRowExpansion(filas[0]);
    grid.toggleRowExpansion(filas[1]);
    expect(grid.isRowExpanded(filas[0])).toBe(true);
    expect(grid.isRowExpanded(filas[1])).toBe(true);

    grid.collapseAllExpansions();
    expect(grid.isRowExpanded(filas[0])).toBe(false);
    expect(grid.isRowExpanded(filas[1])).toBe(false);
  });

  it('rowExpansionKey personalizada permite preservar expansión entre datasets', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;

    grid.toggleRowExpansion(fixture.componentInstance.rows[2]);
    expect(grid.isRowExpanded(fixture.componentInstance.rows[2])).toBe(true);

    // Otro objeto con el mismo `id` se considera la misma fila gracias a rowExpansionKey: row.id.
    const filaConMismoId: TestRow = { id: 3, name: 'Item 3 (otra ref)' };
    expect(grid.isRowExpanded(filaConMismoId)).toBe(true);
  });

  it('rowDetailContext provee row, índice y closure collapse', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    const fila = fixture.componentInstance.rows[0];

    grid.toggleRowExpansion(fila);
    expect(grid.isRowExpanded(fila)).toBe(true);

    const ctx = grid.rowDetailContext(fila, 0);
    expect(ctx.$implicit).toBe(fila);
    expect(ctx.row).toBe(fila);
    expect(ctx.index).toBe(0);

    ctx.collapse();
    expect(grid.isRowExpanded(fila)).toBe(false);
  });

  it('colspan del detalle considera chevron + columnas', () => {
    const fixture = TestBed.createComponent(HostExpandableComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.grid.rowDetailColspan).toBe(2);
  });
});

@Component({
  standalone: true,
  imports: [DataGridComponent, DataGridRowDetailDirective],
  template: `
    <app-data-grid
      [columns]="columns"
      [rows]="rows"
      [expandableRows]="true"
      [expandAnchorColumnId]="'name'"
      [rowExpansionKey]="rowKeyFn"
      [expandHint]="{ text: 'Hint de prueba', visible: true }"
      (expandHintDismiss)="onHintDismiss()"
    >
      <ng-template appDataGridRowDetail let-row>
        <div class="detalle-test">{{ row.name }}</div>
      </ng-template>
    </app-data-grid>
  `,
})
class HostExpandableMergedComponent {
  columns = columns;
  rows = rows.slice(0, 5);
  rowKeyFn = (row: TestRow) => row.id;
  hintDismissed = false;
  @ViewChild(DataGridComponent) grid!: DataGridComponent<TestRow>;

  onHintDismiss(): void {
    this.hintDismissed = true;
  }
}

describe('DataGridComponent · expand anclado e hint', () => {
  it('expandColumnMerged oculta columna dedicada y reduce colspan', () => {
    const fixture = TestBed.createComponent(HostExpandableMergedComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    expect(grid.expandColumnMerged).toBe(true);
    expect(grid.expandColumnDedicated).toBe(false);
    expect(grid.rowDetailColspan).toBe(1);
  });

  it('expandHintDismiss emite al cerrar el callout', () => {
    const fixture = TestBed.createComponent(HostExpandableMergedComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    grid.onExpandHintDismiss(new Event('click'));
    expect(fixture.componentInstance.hintDismissed).toBe(true);
  });

  it('shouldShowExpandHint solo en la primera fila', () => {
    const fixture = TestBed.createComponent(HostExpandableMergedComponent);
    fixture.detectChanges();
    const grid = fixture.componentInstance.grid;
    expect(grid.shouldShowExpandHint(0)).toBe(true);
    expect(grid.shouldShowExpandHint(1)).toBe(false);
  });

  it('expandHint renderiza un solo callout con chevron anclado en varias filas', () => {
    const fixture = TestBed.createComponent(HostExpandableMergedComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const hints = root.querySelectorAll('.data-grid-table-view .data-grid-expand-hint');
    expect(hints.length).toBe(1);
  });
});

describe('DataGridComponent selección bloqueada (opt-in)', () => {
  interface Row {
    id: number;
    locked: boolean;
  }

  const columns: DataGridColumn<Row>[] = [{ id: 'id', header: 'Id', field: 'id' }];
  const rows: Row[] = [
    { id: 1, locked: false },
    { id: 2, locked: true },
  ];

  it('no permite seleccionar filas bloqueadas y las muestra marcadas', () => {
    const fixture = TestBed.createComponent(DataGridComponent<Row>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows;
    component.selectable = true;
    component.isRowSelectionDisabled = (row) => row.locked;
    component.isRowSelectionLockedChecked = (row) => row.locked;
    fixture.detectChanges();

    const locked = rows[1]!;
    const enabled = rows[0]!;

    expect(component.isRowSelectionCheckboxChecked(locked)).toBe(true);
    expect(component.isRowSelectionCheckboxDisabled(locked)).toBe(true);

    component.toggleRowSelection(locked, { target: { checked: false } } as unknown as Event);
    expect(component.isRowSelected(locked)).toBe(false);
    expect(component.isRowSelectionCheckboxChecked(locked)).toBe(true);

    component.toggleRowSelection(enabled, { target: { checked: true } } as unknown as Event);
    expect(component.selectedRows).toEqual([enabled]);
  });

  it('seleccionar página ignora filas bloqueadas', () => {
    const fixture = TestBed.createComponent(DataGridComponent<Row>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows;
    component.selectable = true;
    component.isRowSelectionDisabled = (row) => row.locked;
    component.isRowSelectionLockedChecked = (row) => row.locked;
    fixture.detectChanges();

    component.togglePageSelection({ target: { checked: true } } as unknown as Event);
    expect(component.selectedRows.map((row) => row.id)).toEqual([1]);
  });
});

describe('DataGridComponent barra masiva', () => {
  interface Row {
    id: number;
  }

  const columns: DataGridColumn<Row>[] = [{ id: 'id', header: 'Id', field: 'id' }];
  const rows: Row[] = [{ id: 1 }, { id: 2 }];

  it('resume selección con copy singular y plural', () => {
    const fixture = TestBed.createComponent(DataGridComponent<Row>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows;
    component.selectable = true;
    component.selectionLabel = 'trabajadores';
    fixture.detectChanges();

    component.toggleRowSelection(rows[0]!, { target: { checked: true } } as unknown as Event);
    expect(component.bulkSelectionSummary).toBe('1 trabajador seleccionado en esta página');

    component.toggleRowSelection(rows[1]!, { target: { checked: true } } as unknown as Event);
    expect(component.bulkSelectionSummary).toBe('2 trabajadores seleccionados en esta página');
  });

  it('adapta las acciones y el resumen a las filas seleccionadas', () => {
    const fixture = TestBed.createComponent(DataGridComponent<Row>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows;
    component.selectable = true;
    component.accionesSeleccion = (filas) => [
      { id: 'autorizar', label: `Autorizar ${filas.length}`, skipConfirm: true },
    ];
    component.resumenSeleccion = (filas) => `${filas.length} elegidas`;
    fixture.detectChanges();

    component.toggleRowSelection(rows[0]!, { target: { checked: true } } as unknown as Event);
    component.toggleRowSelection(rows[1]!, { target: { checked: true } } as unknown as Event);

    expect(component.accionesMasivas.map((accion) => accion.label)).toEqual(['Autorizar 2']);
    expect(component.bulkSelectionSummary).toBe('2 elegidas');
  });

  it('emite bulkAction sin confirmación cuando skipConfirm es true', () => {
    const fixture = TestBed.createComponent(DataGridComponent<Row>);
    const component = fixture.componentInstance;
    component.columns = columns;
    component.rows = rows;
    component.selectable = true;
    component.bulkActions = [
      { id: 'custom', label: 'Asignar', skipConfirm: true },
    ];
    fixture.detectChanges();

    const emitSpy = vi.spyOn(component.bulkAction, 'emit');
    component.toggleRowSelection(rows[0]!, { target: { checked: true } } as unknown as Event);
    component.requestBulkAction({ id: 'custom', label: 'Asignar', skipConfirm: true });

    expect(component.pendingBulkAction).toBeNull();
    expect(emitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'custom',
        rows: [rows[0]],
        label: 'Asignar',
        scope: 'page',
      }),
    );
  });
});

interface FilaMonto {
  id: number;
  nombre: string;
  monto: number;
}

describe('DataGridComponent alineación de cifras', () => {
  const columnasMonto: DataGridColumn<FilaMonto>[] = [
    { id: 'nombre', header: 'Nombre', field: 'nombre', sortable: true },
    { id: 'monto', header: 'Monto', field: 'monto', align: 'right', sortable: true },
  ];

  it('las columnas a la derecha usan tabular-nums y el texto no', () => {
    const fixture = TestBed.createComponent(DataGridComponent<FilaMonto>);
    fixture.componentRef.setInput('columns', columnasMonto);
    fixture.componentRef.setInput('rows', [{ id: 1, nombre: 'Ana', monto: 1000 }]);
    fixture.detectChanges();

    const celdas = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr.data-grid-row td.data-grid-body-cell');
    expect(celdas[0].classList.contains('tabular-nums')).toBe(false);
    expect(celdas[1].classList.contains('tabular-nums')).toBe(true);
    expect(celdas[1].classList.contains('text-right')).toBe(true);
  });

  it('type number también usa tabular-nums sin alinear a la derecha', () => {
    const fixture = TestBed.createComponent(DataGridComponent<FilaMonto>);
    expect(fixture.componentInstance.alignmentCellClass({ id: 'x', header: 'X', type: 'number' })).toBe('text-left tabular-nums');
  });

  it('el encabezado ordenable de una columna a la derecha pone el ícono antes del título', () => {
    const fixture = TestBed.createComponent(DataGridComponent<FilaMonto>);
    fixture.componentRef.setInput('columns', columnasMonto);
    fixture.componentRef.setInput('rows', [{ id: 1, nombre: 'Ana', monto: 1000 }]);
    fixture.detectChanges();

    const botones = (fixture.nativeElement as HTMLElement).querySelectorAll('thead th.data-grid-head-cell button');
    expect(botones[0].classList.contains('flex-row-reverse')).toBe(false);
    expect(botones[1].classList.contains('flex-row-reverse')).toBe(true);
  });
});

describe('DataGridComponent tamaño de página persistido', () => {
  const persistenceKey = 'data-grid.spec.page-size';

  beforeEach(() => {
    localStorage.setItem(persistenceKey, JSON.stringify({ pageSize: 50 }));
  });

  afterEach(() => {
    localStorage.removeItem(persistenceKey);
  });

  function crearGrilla(maxItems: number) {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('persistenceKey', persistenceKey);
    fixture.componentRef.setInput('maxItems', maxItems);
    return fixture;
  }

  it('en la carga inicial el tamaño guardado manda sobre maxItems', () => {
    const fixture = crearGrilla(10);
    fixture.detectChanges();

    expect(fixture.componentInstance.pageSize).toBe(50);
    expect(fixture.componentInstance.pagedRows).toHaveLength(30);
  });

  it('sin tamaño guardado usa maxItems', () => {
    localStorage.setItem(persistenceKey, JSON.stringify({ filterValues: {} }));
    const fixture = crearGrilla(25);
    fixture.detectChanges();

    expect(fixture.componentInstance.pageSize).toBe(25);
  });

  it('un cambio posterior de maxItems se aplica', () => {
    const fixture = crearGrilla(10);
    fixture.detectChanges();
    fixture.componentRef.setInput('maxItems', 25);
    fixture.detectChanges();

    expect(fixture.componentInstance.pageSize).toBe(25);
  });

  it('modo servidor: consulta inicial con el tamaño guardado', async () => {
    const fixture = crearGrilla(10);
    fixture.componentRef.setInput('serverSide', true);
    const emitSpy = vi.spyOn(fixture.componentInstance.serverQueryChange, 'emit');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(emitSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 50 }));
  });
});

describe('DataGridComponent valor mostrado en los select', () => {
  const claveVista = 'data-grid-spec-select-vista';
  const filtroVista: DataGridFilter<TestRow> = {
    id: 'vista',
    field: 'name',
    label: 'Vista operativa',
    type: 'select',
    emptyLabel: 'Todas las nóminas',
    initialValue: 'requiere-accion',
    options: [
      { label: 'Requieren acción', value: 'requiere-accion' },
      { label: 'Cerradas', value: 'cerradas' },
    ],
  };

  function crearGrilla(inputs: Record<string, unknown> = {}): ComponentFixture<DataGridComponent<TestRow>> {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const base = { columns, rows, filters: [filtroVista], filtersEnabled: true };
    Object.entries({ ...base, ...inputs }).forEach(([nombre, valor]) => fixture.componentRef.setInput(nombre, valor));
    fixture.detectChanges();
    return fixture;
  }

  function buscarSelect(fixture: ComponentFixture<DataGridComponent<TestRow>>, selector: string): HTMLSelectElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(selector)!;
  }

  function refrescar(fixture: ComponentFixture<DataGridComponent<TestRow>>): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  afterEach(() => localStorage.removeItem(claveVista));

  it('el filtro muestra su valor inicial', () => {
    const select = buscarSelect(crearGrilla(), 'select.data-grid-filter-control');
    expect(select.value).toBe('requiere-accion');
    expect(select.selectedOptions[0]?.textContent?.trim()).toBe('Requieren acción');
  });

  it('el filtro muestra el valor persistido', () => {
    localStorage.setItem(claveVista, JSON.stringify({ filterValues: { vista: 'cerradas' } }));
    const fixture = crearGrilla({ persistenceKey: claveVista });
    expect(buscarSelect(fixture, 'select.data-grid-filter-control').value).toBe('cerradas');
  });

  it('el filtro muestra su valor aunque las opciones lleguen después', () => {
    const fixture = crearGrilla({ filters: [{ ...filtroVista, options: [] }] });
    fixture.componentRef.setInput('filters', [filtroVista]);
    fixture.detectChanges();
    expect(buscarSelect(fixture, 'select.data-grid-filter-control').value).toBe('requiere-accion');
  });

  it('el filtro sigue el cambio del usuario y vuelve a vacío al limpiar', () => {
    const fixture = crearGrilla();
    const select = buscarSelect(fixture, 'select.data-grid-filter-control');
    select.value = 'cerradas';
    select.dispatchEvent(new Event('change'));
    refrescar(fixture);
    expect(select.value).toBe('cerradas');

    fixture.componentInstance.clearAllFilters();
    refrescar(fixture);
    expect(select.value).toBe('');
    expect(select.selectedOptions[0]?.textContent?.trim()).toBe('Todas las nóminas');
  });

  const selectorPorPagina = 'select.data-grid-footer__page-size-select';

  it.each(['operativa', 'default'])('registros por página muestra el tamaño inicial y el elegido (barra %s)', (toolbarLayout) => {
    const fixture = crearGrilla({ toolbarLayout, maxItems: 25, filters: [] });
    const select = buscarSelect(fixture, selectorPorPagina);
    expect(select.value).toBe('25');

    select.value = '50';
    select.dispatchEvent(new Event('change'));
    refrescar(fixture);
    expect(fixture.componentInstance.pageSize).toBe(50);
    expect(select.value).toBe('50');
  });

  it('registros por página muestra el tamaño persistido', () => {
    localStorage.setItem(claveVista, JSON.stringify({ pageSize: 50 }));
    const fixture = crearGrilla({ toolbarLayout: 'operativa', persistenceKey: claveVista, filters: [] });
    expect(fixture.componentInstance.pageSize).toBe(50);
    expect(buscarSelect(fixture, selectorPorPagina).value).toBe('50');
  });
});

describe('DataGridComponent filtros', () => {
  const filtro = (id: string, extra: Partial<DataGridFilter<TestRow>> = {}): DataGridFilter<TestRow> => ({
    id,
    field: 'name',
    label: id,
    type: 'text',
    ...extra,
  });

  function crear(inputs: Record<string, unknown>): { fixture: ComponentFixture<DataGridComponent<TestRow>>; el: HTMLElement } {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    Object.entries({ columns, rows, filtersEnabled: true, maxItems: 100, ...inputs }).forEach(([nombre, valor]) =>
      fixture.componentRef.setInput(nombre, valor),
    );
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function refrescar(fixture: ComponentFixture<DataGridComponent<TestRow>>): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  const filas = (el: HTMLElement) => el.querySelectorAll('tbody tr').length;

  afterEach(() => vi.useRealTimers());

  it('filtra al dejar de escribir, sin botón Buscar', () => {
    vi.useFakeTimers();
    const { fixture, el } = crear({ filters: [filtro('Nombre')] });
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Buscar')).toBe(false);

    const campo = el.querySelector<HTMLInputElement>('input.data-grid-filter-control')!;
    campo.value = 'Item 30';
    campo.dispatchEvent(new Event('input'));
    refrescar(fixture);
    expect(filas(el)).toBe(30);

    vi.advanceTimersByTime(300);
    refrescar(fixture);
    expect(filas(el)).toBe(1);
  });

  it('las vistas van como pestañas con su conteo y marcan la elegida', () => {
    const vista = filtro('vista', {
      type: 'select',
      presentacion: 'pestanas',
      initialValue: '',
      options: [
        { label: 'Todas', value: '', count: 30 },
        { label: 'Solo el 7', value: 'Item 7', count: 1 },
      ],
    });
    const { fixture, el } = crear({ filters: [vista] });
    const pestanas = () => [...el.querySelectorAll<HTMLButtonElement>('.data-grid-tab')];
    expect(pestanas().map((p) => p.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Todas 30', 'Solo el 7 1']);
    expect(el.querySelector('select.data-grid-filter-control')).toBeNull();

    pestanas()[1].click();
    refrescar(fixture);
    expect(pestanas().map((p) => p.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(filas(el)).toBe(1);
  });

  it('la pestaña inicial no cuenta como filtro y «Limpiar» vuelve a ella', () => {
    const vista = filtro('vista', {
      type: 'select',
      presentacion: 'pestanas',
      initialValue: 'Item',
      operator: 'contains',
      options: [
        { label: 'Todas', value: 'Item' },
        { label: 'Solo el 7', value: 'Item 7' },
      ],
    });
    const { fixture, el } = crear({ filters: [vista] });
    const limpiar = () =>
      [...el.querySelectorAll<HTMLButtonElement>('.data-grid-filter-link')].find((b) => b.textContent?.trim() === 'Limpiar');
    const elegida = () => el.querySelector('.data-grid-tab[aria-pressed="true"]')?.textContent?.trim();
    expect(elegida()).toBe('Todas');
    expect(limpiar()).toBeUndefined();

    el.querySelectorAll<HTMLButtonElement>('.data-grid-tab')[1].click();
    refrescar(fixture);
    limpiar()!.click();
    refrescar(fixture);
    expect(elegida()).toBe('Todas');
  });

  it('con más de cuatro filtros deja el resto tras «Más filtros»', () => {
    const { fixture, el } = crear({
      columns: [{ ...columns[0], filterable: false }],
      filters: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => filtro(id)),
    });
    const campos = () => el.querySelectorAll('.data-grid-filter-field').length;
    expect(campos()).toBe(4);

    const enlace = el.querySelector<HTMLButtonElement>('.data-grid-filter-link')!;
    expect(enlace.textContent).toContain('Más filtros');
    enlace.click();
    refrescar(fixture);
    expect(campos()).toBe(6);
    expect(enlace.textContent).toContain('Menos filtros');
  });

  it('destaca la columna indicada en el encabezado y en cada fila', () => {
    const { el } = crear({ columns: [{ ...columns[0], destacada: true }], rows: rows.slice(0, 2), filters: [] });
    expect(el.querySelectorAll('th.data-grid-destacada')).toHaveLength(1);
    expect(el.querySelectorAll('td.data-grid-destacada')).toHaveLength(2);
  });
});

describe('DataGridComponent total de columna', () => {
  const conTotal: DataGridColumn<TestRow>[] = [
    { id: 'name', header: 'Nombre', field: 'name' },
    { id: 'id', header: 'Monto', field: 'id', total: (filas) => `$${filas.reduce((s, f) => s + f.id, 0)}` },
  ];
  function pie(entradas: Record<string, unknown> = {}): HTMLElement | null {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentRef.setInput('columns', conTotal);
    fixture.componentRef.setInput('rows', rows);
    Object.entries(entradas).forEach(([k, v]) => fixture.componentRef.setInput(k, v));
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('tfoot');
  }

  it('suma todas las filas del filtro, no solo la página', () => {
    const celdas = [...(pie()?.querySelectorAll('td') ?? [])].map((td) => td.textContent?.trim());
    expect(celdas).toEqual(['Total de 30', '$465']);
  });

  it('no aparece sin columnas con total ni en modo servidor, donde solo hay una página', () => {
    expect(pie({ columns })).toBeNull();
    expect(pie({ serverSide: true, totalRowCount: 300 })).toBeNull();
    // Si quien la usa entrega el total de todas las páginas, sí se muestra.
    expect(pie({ serverSide: true, totalRowCount: 300, totalesCompletos: true })).not.toBeNull();
  });
});

describe('DataGridComponent acciones masivas en lista', () => {
  it('con más de dos acciones usa una lista y exige elegir antes de aplicar', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('selectable', true);
    fixture.componentRef.setInput(
      'bulkActions',
      ['Activo', 'Inactivo', 'Suspendido'].map((label) => ({ id: label, label, value: label })),
    );
    const grilla = fixture.componentInstance;
    const pedir = vi.spyOn(grilla, 'requestBulkAction').mockImplementation(() => undefined);

    expect(grilla.accionesMasivasEnLista).toBe(true);
    grilla.aplicarAccionMasivaElegida();
    expect(pedir).not.toHaveBeenCalled();

    grilla.accionMasivaElegida = 'Inactivo';
    grilla.aplicarAccionMasivaElegida();
    expect(pedir).toHaveBeenCalledWith(expect.objectContaining({ id: 'Inactivo' }));
  });
});

describe('DataGridComponent con otra lista en la misma grilla', () => {
  it('al cambiar de clave muestra las columnas de la lista nueva', () => {
    const fixture = TestBed.createComponent(DataGridComponent<TestRow>);
    const encabezados = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('thead th')]
        .map((th) => th.textContent?.trim())
        .join(' ');
    fixture.componentRef.setInput('columns', [{ id: 'a', header: 'Haberes' }]);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('persistenceKey', 'data-grid.spec.lista-a');
    fixture.detectChanges();
    fixture.componentRef.setInput('columns', [
      { id: 'a', header: 'Haberes' },
      { id: 'b', header: 'A pagar' },
    ]);
    fixture.componentRef.setInput('persistenceKey', 'data-grid.spec.lista-b');
    fixture.detectChanges();
    expect(encabezados()).toContain('A pagar');
  });
});

describe('GridPestanasComponent', () => {
  it('junto a la pestaña muestra la nota o la cantidad, también si es cero', () => {
    const fixture = TestBed.createComponent(GridPestanasComponent);
    fixture.componentRef.setInput('opciones', [
      { id: 'a', label: 'Previred', nota: 'enviado' },
      { id: 'b', label: 'Pagadas', count: 0 },
      { id: 'c', label: 'Todas', nota: '' },
    ]);
    fixture.componentRef.setInput('activa', 'a');
    fixture.detectChanges();
    const notas = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].map(
      (boton) => boton.querySelector('.pestana__n')?.textContent ?? null,
    );
    expect(notas).toEqual(['enviado', '0', null]);
  });
});
