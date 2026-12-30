import { CommonModule, DOCUMENT } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  Injector,
  OnDestroy,
  Output,
  ViewChild,
  afterNextRender,
  forwardRef,
  inject,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { Check, ChevronDown, Search, X } from 'lucide-angular/src/icons';

import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size,
} from '@floating-ui/dom';

/** Enfoca sin `scrollIntoView` implícito (evita saltos del scroll del contenedor o de la página). */
function focusWithoutScroll(element: HTMLElement | null): void {
  element?.focus({ preventScroll: true });
}

export type SearchSelectValue = string | number | null;

export interface SearchSelectOption<T extends SearchSelectValue = SearchSelectValue> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

@Component({
  selector: 'app-search-select',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  /* El id va solo en el disparador: repetido en el host, `<label for>` apuntaría al host. */
  host: { '[attr.id]': 'null' },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div
      class="select-root"
      [class.is-disabled]="disabled"
      [attr.data-field-path]="fieldPath || null"
    >
      <div class="select-control" [class.has-clear]="puedeLimpiar">
        <button
          #selectField
          type="button"
          class="select-field"
          role="combobox"
          aria-haspopup="listbox"
          [id]="id"
          autocomplete="off"
          [class.is-invalid]="invalid"
          [class.has-value]="selectedOption"
          [class.is-open]="open"
          [disabled]="disabled"
          [attr.aria-expanded]="open"
          [attr.aria-controls]="open ? panelDomId : null"
          [attr.aria-label]="nombreAccesible"
          [attr.aria-invalid]="invalid ? 'true' : null"
          [attr.aria-describedby]="ariaDescribedby || null"
          (click)="togglePanel()"
          (keydown)="handleTriggerKeydown($event)"
        >
          <span class="select-value">{{ selectedOption?.label || placeholder }}</span>
          <lucide-icon class="select-chevron" [img]="chevronIcon" aria-hidden="true"></lucide-icon>
        </button>
        @if (puedeLimpiar) {
          <button
            type="button"
            class="select-icon-button"
            aria-label="Limpiar selección"
            title="Limpiar selección"
            (click)="clearSelection($event)"
          >
            <lucide-icon [img]="clearIcon" aria-hidden="true"></lucide-icon>
          </button>
        }
      </div>

      @if (open) {
        <div
          #selectPanel
          class="select-panel"
          [id]="panelDomId"
          [class.opens-above]="panelOpenAbove"
          role="listbox"
          [attr.aria-label]="ariaLabel || placeholder"
          [style.visibility]="floatingLayoutDone ? 'visible' : 'hidden'"
        >
          <div class="select-search">
            <lucide-icon [img]="searchIcon"></lucide-icon>
            <input
              #searchInput
              [id]="searchInputDomId"
              type="text"
              autocomplete="new-password"
              autocapitalize="off"
              autocorrect="off"
              aria-autocomplete="none"
              data-1p-ignore="true"
              data-form-type="other"
              data-lpignore="true"
              spellcheck="false"
              role="searchbox"
              [attr.name]="searchInputName || searchInputDomName"
              [attr.placeholder]="searchPlaceholder"
              [value]="searchTerm"
              (input)="updateSearch($event)"
              (keydown)="handleSearchKeydown($event)"
            />
          </div>

          <div class="select-panel-meta">
            <span>{{ filteredOptions.length }} resultado{{ filteredOptions.length === 1 ? '' : 's' }}</span>
            @if (selectedOption) {
              <span class="select-panel-current">{{ selectedOption.label }}</span>
            }
          </div>

          <div class="select-options">
            @for (option of filteredOptions; track option.value) {
              <button
                type="button"
                role="option"
                class="select-option"
                [class.is-active]="isActiveOption(option)"
                [class.is-selected]="isSelected(option)"
                [disabled]="option.disabled"
                [attr.aria-selected]="isSelected(option)"
                (mouseenter)="setActiveOption(option)"
                (click)="selectOption(option)"
              >
                <span class="select-option-marker" aria-hidden="true"></span>
                <span class="select-option-text">
                  <span>{{ option.label }}</span>
                  @if (option.description) {
                    <small>{{ option.description }}</small>
                  }
                </span>
                @if (isSelected(option)) {
                  <lucide-icon class="select-check" [img]="checkIcon"></lucide-icon>
                }
              </button>
            } @empty {
              <div class="select-empty" role="status">
                <span>Sin coincidencias</span>
                <small>{{ emptyText }}</small>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      /*
       * Tokens ERP (docs/codex/ui-form-guidelines.md): respaldo si el arbol no hereda :root;
       * alineacion con inputs/calendar (~21px alto).
       */
      :host {
        display: block;
        box-sizing: border-box;
        width: 100%;
        font-family: var(--erp-font-sans, inherit);
        /* Hereda --erp-control-height de :root / padre (21px). */
        --erp-field-min-width: 190px;
        --erp-text-sm: 14px;
        --erp-select-panel-z: 11060;
        --erp-select-host-z-open: 120;
      }

      /**
       * Al abrir, el host sube en el stacking context (encima de celdas vecinas / filas del grid)
       * sin depender del panel (que va con position:fixed controlada por Floating UI).
       */
      :host.select-panel-host-open {
        isolation: isolate;
        z-index: var(--erp-select-host-z-open);
      }

      .select-root {
        width: 100%;
      }

      .select-control {
        position: relative;
        width: 100%;
      }

      .select-field {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        width: 100%;
        height: var(--erp-control-height, 21px);
        min-height: var(--erp-control-height, 21px);
        border: 1px solid var(--erp-control-border, var(--erp-linea));
        border-radius: 6px;
        background: #ffffff;
        padding: 0 9px 0 10px;
        color: var(--erp-tinta-3);
        font: inherit;
        font-size: var(--erp-letra-14);
        font-weight: 400;
        text-align: left;
        transition: border-color 160ms ease, box-shadow 160ms ease;
      }

      @media (max-width: 767px) {
        .select-field,
        .select-search input {
          font-size: var(--erp-letra-16);
        }
      }

      .select-field:hover {
        border-color: var(--erp-tinta-3);
      }

      .select-field:focus,
      .select-field.is-open {
        border-color: var(--erp-primary);
        box-shadow: 0 0 0 2px rgba(15, 96, 104, 0.14);
        outline: none;
      }

      .select-field.is-invalid {
        border-color: var(--erp-error);
      }

      .select-field.is-invalid:focus {
        box-shadow: 0 0 0 2px var(--erp-error-fondo);
      }

      .select-field.has-value {
        color: var(--erp-tinta);
      }

      .select-value {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 20px;
      }

      .select-control.has-clear .select-value {
        padding-right: calc(var(--erp-control-height, 21px) - 2px);
      }

      .select-chevron {
        transition: transform 160ms ease;
      }

      .select-field.is-open .select-chevron {
        transform: rotate(180deg);
        color: var(--erp-primary);
      }

      .select-icon-button,
      .select-chevron {
        display: inline-flex;
        width: calc(var(--erp-control-height, 21px) - 2px);
        height: calc(var(--erp-control-height, 21px) - 2px);
        align-items: center;
        justify-content: center;
        border-radius: 5px;
        color: var(--erp-tinta-3);
      }

      /* Sobre el campo, a la izquierda del chevron (16px + 9px de padding + 1px de borde). */
      .select-icon-button {
        position: absolute;
        top: 50%;
        right: 26px;
        border: 0;
        background: transparent;
        padding: 0;
        cursor: pointer;
        transform: translateY(-50%);
      }

      /* Amplía el objetivo de clic a 24px o más sin agrandar el ícono. */
      .select-icon-button::after {
        position: absolute;
        inset: -3px;
        content: '';
      }

      .select-icon-button:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: 1px;
      }

      .select-icon-button:hover {
        background: var(--erp-fondo-suave);
        color: var(--erp-tinta);
      }

      .select-icon-button lucide-icon,
      .select-chevron,
      .select-check {
        width: 16px;
        height: 16px;
      }

      .select-panel {
        box-sizing: border-box;
        min-width: 0;
        overflow: hidden;
        pointer-events: auto;
        z-index: var(--erp-select-panel-z);
        transition: none;
        animation: none;
        border: 1px solid var(--erp-linea-fuerte);
        border-radius: 0 0 6px 6px;
        background: #ffffff;
        padding: 6px;
        box-shadow: 0 10px 24px rgba(13, 40, 46, 0.1);
      }

      .select-panel.opens-above {
        border-radius: 6px 6px 0 0;
        box-shadow: 0 10px 24px rgba(13, 40, 46, 0.1);
      }

      .select-search {
        display: grid;
        grid-template-columns: 18px minmax(0, 1fr);
        align-items: center;
        height: calc(var(--erp-control-height, 21px) + 6px);
        border: 1px solid var(--erp-linea);
        border-radius: 5px;
        background: #ffffff;
        padding: 0 8px;
        color: var(--erp-tinta-3);
      }

      .select-search lucide-icon {
        display: inline-flex;
        width: 14px;
        height: 14px;
        align-items: center;
        justify-content: center;
        justify-self: center;
        line-height: 0;
      }

      .select-search:focus-within {
        border-color: var(--erp-primary);
        box-shadow: 0 0 0 2px rgba(15, 96, 104, 0.14);
      }

      .select-search input {
        min-width: 0;
        height: 100%;
        border: 0;
        background: transparent;
        padding: 0 0 0 8px;
        color: var(--erp-tinta);
        font: inherit;
        font-size: var(--erp-letra-14);
        font-weight: 400;
        outline: none;
      }

      .select-panel-meta {
        display: flex;
        min-height: 28px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        border-bottom: 1px solid var(--erp-linea-suave);
        padding: 0 2px;
        color: var(--erp-tinta-3);
        font-size: var(--erp-letra-13);
        font-weight: 500;
      }

      .select-panel-current {
        min-width: 0;
        overflow: hidden;
        color: var(--erp-tinta);
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .select-options {
        max-height: 216px;
        overflow: auto;
        padding-top: 4px;
        scrollbar-color: var(--erp-linea-fuerte) var(--erp-linea-suave);
        scrollbar-width: thin;
      }

      .select-option {
        display: grid;
        grid-template-columns: 3px minmax(0, 1fr) auto;
        width: 100%;
        align-items: center;
        gap: 8px;
        min-height: calc(var(--erp-control-height, 21px) + 6px);
        border: 0;
        border-radius: 5px;
        background: transparent;
        padding: 6px 8px;
        color: var(--erp-tinta);
        text-align: left;
      }

      .select-option:hover:not(:disabled),
      .select-option.is-active {
        background: var(--erp-fondo-suave);
      }

      .select-option.is-selected {
        background: var(--erp-primary-soft);
        color: var(--erp-primary-hover);
      }

      .select-option-marker {
        width: 3px;
        height: 18px;
        border-radius: 999px;
        background: transparent;
      }

      .select-option.is-active .select-option-marker {
        background: var(--erp-linea-fuerte);
      }

      .select-option.is-selected .select-option-marker {
        background: var(--erp-primary);
      }

      .select-option:disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }

      .select-option-text {
        display: grid;
        min-width: 0;
        gap: 2px;
        font-size: var(--erp-letra-14);
        font-weight: 500;
      }

      .select-option-text span,
      .select-option-text small {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .select-option-text small {
        color: var(--erp-tinta-3);
        font-size: var(--erp-letra-13);
        font-weight: 600;
      }

      .select-check {
        display: inline-flex;
        width: 18px;
        height: 18px;
        align-items: center;
        justify-content: center;
        color: var(--erp-primary);
      }

      .select-check ::ng-deep svg {
        width: 14px;
        height: 14px;
      }

      .select-empty {
        display: grid;
        gap: 3px;
        margin: 4px 0 0;
        border: 1px solid var(--erp-linea);
        border-radius: 6px;
        background: var(--erp-fondo-suave);
        padding: 10px 8px;
        color: var(--erp-tinta-3);
        text-align: center;
      }

      .select-empty span {
        color: var(--erp-tinta);
        font-size: var(--erp-letra-14);
        font-weight: 650;
        line-height: 1.2;
      }

      .select-empty small {
        color: var(--erp-tinta-3);
        font-size: var(--erp-letra-13);
        font-weight: 500;
        line-height: 1.3;
      }

      .is-disabled {
        opacity: 0.72;
      }
    `,
  ],
})
export class SearchSelectComponent implements ControlValueAccessor, OnDestroy {
  private static nextInputId = 0;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly inputId = SearchSelectComponent.nextInputId++;

  @HostBinding('class.select-panel-host-open')
  protected get selectPanelHostOpen(): boolean {
    return this.open;
  }

  @ViewChild('searchInput')
  private readonly searchInput?: ElementRef<HTMLInputElement>;

  @ViewChild('selectField', { read: ElementRef })
  private readonly selectFieldRef?: ElementRef<HTMLElement>;

  @ViewChild('selectPanel', { read: ElementRef })
  private readonly selectPanelRef?: ElementRef<HTMLElement>;

  @Input() id = '';
  /** Ruta estable para foco en alta avanzada (`data-field-path`). */
  @Input() fieldPath = '';
  /** Nombre accesible. Solo hace falta si el campo no tiene un `<label>` asociado. */
  @Input() ariaLabel = '';
  /** Id del mensaje de error o de ayuda del campo. */
  @Input() ariaDescribedby = '';
  @Input() placeholder = 'Seleccione una opción';
  @Input() searchPlaceholder = 'Buscar...';
  @Input() searchInputName = '';
  @Input() emptyText = 'Sin resultados';
  @Input() invalid = false;
  @Input() clearable = false;
  @Input() options: ReadonlyArray<SearchSelectOption> = [];
  @Input() disabled = false;
  @Output() readonly valueChange = new EventEmitter<SearchSelectValue>();

  readonly checkIcon = Check;
  readonly chevronIcon = ChevronDown;
  readonly clearIcon = X;
  readonly searchIcon = Search;
  readonly searchInputDomId = `search-select-search-${this.inputId}`;
  readonly panelDomId = `search-select-panel-${this.inputId}`;
  readonly searchInputDomName = `search-select-${this.inputId}-no-autofill`;

  /** Reservado visual arriba de la zona scroll (búsqueda + meta): coherente con panelChrome histórico. */
  private static readonly PANEL_ABOVE_OPTIONS_RESERVED_PX = 90;

  value: SearchSelectValue = null;
  searchTerm = '';
  open = false;
  activeIndex = 0;
  /** Oculta el panel hasta que la primera corrida de Floating UI fije ancho/posicion (evita flash y desalineacion). */
  floatingLayoutDone = false;
  panelOpenAbove = false;

  /** El disparador tiene un `<label>` propio (por `for` o por envolverlo). */
  private tieneLabel = true;

  private onChange: (value: SearchSelectValue) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  /** Limpieza devuelta por `autoUpdate` de Floating UI (scroll/resize/animaciones). */
  private floatingDispose?: () => void;
  private floatingOriginalParent?: Node;
  private floatingOriginalNextSibling?: Node | null;

  /** Coalesce reflows al filtrar (evita ráfagas ResizeObserver ↔ autoUpdate). */
  private searchLayoutFrameId = 0;

  constructor() {
    afterNextRender(() => {
      const labels = (this.selectFieldRef?.nativeElement as HTMLButtonElement | undefined)?.labels;
      this.tieneLabel = (labels?.length ?? 0) > 0;
      this.cdr.markForCheck();
    });
  }

  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: MouseEvent): void {
    const target = event.target;

    if (!(target instanceof Node)) {
      this.closePanel();
      return;
    }

    const floating = this.getFloatingEl();
    if (this.host.nativeElement.contains(target) || floating?.contains(target)) {
      return;
    }

    this.closePanel();
  }

  ngOnDestroy(): void {
    this.cancelQueuedSearchLayout();
    this.detachFloatingUi();
  }

  private cancelQueuedSearchLayout(): void {
    if (this.searchLayoutFrameId !== 0) {
      cancelAnimationFrame(this.searchLayoutFrameId);
      this.searchLayoutFrameId = 0;
    }
  }

  private getReferenceEl(): HTMLElement | null {
    return (
      this.selectFieldRef?.nativeElement ??
      (this.host.nativeElement.querySelector('.select-field') as HTMLElement | null)
    );
  }

  private getFloatingEl(): HTMLElement | null {
    return (
      this.selectPanelRef?.nativeElement ??
      (this.host.nativeElement.querySelector('.select-panel') as HTMLElement | null)
    );
  }

  /**
   * Iguala el ancho del panel al boton disparador *antes* de flip/shift.
   * Si el panel sigue con ancho "natural" o 100% del host, shift/flip miden mal y el panel queda desfasado.
   */
  private syncFloatingWidthToMatchReference(reference: HTMLElement, floating: HTMLElement): void {
    const rw = reference.getBoundingClientRect().width;
    const wCss = `${rw}px`;
    floating.style.boxSizing = 'border-box';
    floating.style.width = wCss;
    floating.style.minWidth = wCss;
    floating.style.maxWidth = wCss;
  }

  get selectedOption(): SearchSelectOption | null {
    return this.options.find((option) => option.value === this.value) ?? null;
  }

  get puedeLimpiar(): boolean {
    return this.clearable && this.value !== null && !this.disabled;
  }

  /** `aria-label` le gana al `<label>`: el placeholder solo se usa si no hay otro nombre. */
  get nombreAccesible(): string | null {
    return this.ariaLabel || (this.tieneLabel ? null : this.placeholder);
  }

  get filteredOptions(): SearchSelectOption[] {
    const term = this.normalizeText(this.searchTerm);

    if (!term) {
      return [...this.options];
    }

    return this.options.filter((option) =>
      this.normalizeText(`${option.label} ${option.description ?? ''}`).includes(term),
    );
  }

  writeValue(value: SearchSelectValue): void {
    this.value = value ?? null;
  }

  registerOnChange(fn: (value: SearchSelectValue) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
  }

  togglePanel(): void {
    if (this.disabled) {
      return;
    }

    this.open ? this.closePanel() : this.openPanel('click');
  }

  /**
   * @param origin Clic en el campo: no enfocamos la búsqueda (evita scroll de la página / contenedor).
   * Desde teclado (Enter/flechas): enfocamos con `preventScroll` para escritura rápida.
   */
  openPanel(origin: 'click' | 'keyboard' = 'keyboard'): void {
    if (this.disabled) {
      return;
    }

    this.open = true;
    this.floatingLayoutDone = false;
    this.searchTerm = '';
    this.activeIndex = Math.max(
      0,
      this.filteredOptions.findIndex((option) => option.value === this.value),
    );

    this.cdr.detectChanges();

    afterNextRender(
      () => {
        if (!this.open || this.disabled) {
          return;
        }
        this.attachFloatingUi();

        if (origin === 'keyboard') {
          requestAnimationFrame(() => focusWithoutScroll(this.searchInput?.nativeElement ?? null));
        }
      },
      { injector: this.injector },
    );
  }

  closePanel(): void {
    if (!this.open) {
      return;
    }

    this.cancelQueuedSearchLayout();
    this.detachFloatingUi();

    this.open = false;
    this.floatingLayoutDone = false;
    this.panelOpenAbove = false;
    this.searchTerm = '';
    this.onTouched();
  }

  /** Cierra la lista. Si el foco estaba en ella, lo devuelve al campo en vez de perderlo en `body`. */
  private cerrarYVolverAlCampo(): void {
    const activo = this.document.activeElement;
    const enLaLista = !activo || activo === this.document.body || !!this.getFloatingEl()?.contains(activo);

    this.closePanel();
    /* Quita la lista ya: al cerrarse vuelve a quedar junto al campo y Tab caería dentro de ella. */
    this.cdr.detectChanges();
    if (enLaLista) {
      focusWithoutScroll(this.getReferenceEl());
    }
  }

  updateSearch(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.activeIndex = 0;
    this.cancelQueuedSearchLayout();
    this.searchLayoutFrameId = requestAnimationFrame(() => {
      this.searchLayoutFrameId = 0;
      void this.runFloatingUpdate();
    });
  }

  selectOption(option: SearchSelectOption): void {
    if (option.disabled) {
      return;
    }

    this.value = option.value;
    this.onChange(this.value);
    this.valueChange.emit(this.value);
    this.cerrarYVolverAlCampo();
  }

  clearSelection(event: Event): void {
    event.stopPropagation();
    this.value = null;
    this.onChange(null);
    this.valueChange.emit(null);
    this.onTouched();
    /* El botón de limpiar desaparece: sin esto el foco se pierde. */
    focusWithoutScroll(this.getReferenceEl());
  }

  handleTriggerKeydown(event: KeyboardEvent): void {
    if (this.open && event.key === 'Escape') {
      /* Sin esto también se cerraría el modal que contiene al campo. */
      event.preventDefault();
      event.stopPropagation();
      this.closePanel();
      return;
    }

    if (this.open && event.key === 'Tab') {
      this.cerrarYVolverAlCampo();
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openPanel('keyboard');
    }
  }

  handleSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.cerrarYVolverAlCampo();
      return;
    }

    if (event.key === 'Tab') {
      /* La lista vive en `body`: se vuelve al campo y el navegador salta desde ahí. */
      this.cerrarYVolverAlCampo();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.moveActiveOption(1);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.moveActiveOption(-1);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const option = this.filteredOptions[this.activeIndex];

      if (option) {
        this.selectOption(option);
      }
    }
  }

  isSelected(option: SearchSelectOption): boolean {
    return option.value === this.value;
  }

  isActiveOption(option: SearchSelectOption): boolean {
    return this.filteredOptions[this.activeIndex]?.value === option.value;
  }

  setActiveOption(option: SearchSelectOption): void {
    this.activeIndex = Math.max(
      0,
      this.filteredOptions.findIndex((item) => item.value === option.value),
    );
  }

  private moveActiveOption(step: number): void {
    const options = this.filteredOptions.filter((option) => !option.disabled);

    if (options.length === 0) {
      this.activeIndex = 0;
      return;
    }

    const activeOption = this.filteredOptions[this.activeIndex];
    const activeEnabledIndex = Math.max(
      0,
      options.findIndex((option) => option.value === activeOption?.value),
    );
    const nextEnabledIndex = (activeEnabledIndex + step + options.length) % options.length;
    this.setActiveOption(options[nextEnabledIndex]);
  }

  private attachFloatingUi(): void {
    this.detachFloatingUi();

    const reference = this.getReferenceEl();
    const floating = this.getFloatingEl();

    if (!reference || !floating || !this.open) {
      return;
    }

    /** Ancho estable desde el primer frame (luego `size.apply` lo mantiene alineado a `rects.reference`). */
    this.syncFloatingWidthToMatchReference(reference, floating);
    this.portalFloatingElement(floating);

    this.floatingDispose = autoUpdate(
      reference,
      floating,
      () => {
        void this.runFloatingUpdate();
      },
      {
        ancestorScroll: true,
        ancestorResize: true,
        elementResize: true,
        layoutShift: false,
        animationFrame: false,
      },
    );
  }

  private detachFloatingUi(): void {
    this.floatingDispose?.();
    this.floatingDispose = undefined;
    this.restoreFloatingElement();
  }

  private portalFloatingElement(floating: HTMLElement): void {
    if (floating.parentNode === this.document.body) {
      return;
    }

    this.floatingOriginalParent = floating.parentNode ?? undefined;
    this.floatingOriginalNextSibling = floating.nextSibling;

    const hostStyles = getComputedStyle(this.host.nativeElement);
    for (const token of ['--erp-control-height', '--erp-text-sm', '--erp-select-panel-z']) {
      const value = hostStyles.getPropertyValue(token).trim();
      if (value) {
        floating.style.setProperty(token, value);
      }
    }
    floating.style.fontFamily = hostStyles.fontFamily;
    floating.style.zIndex = hostStyles.getPropertyValue('--erp-select-panel-z').trim() || '11060';

    this.document.body.appendChild(floating);
  }

  private restoreFloatingElement(): void {
    const floating = this.getFloatingEl();
    const parent = this.floatingOriginalParent;

    if (floating && parent && floating.parentNode === this.document.body) {
      parent.insertBefore(floating, this.floatingOriginalNextSibling ?? null);
    }

    this.floatingOriginalParent = undefined;
    this.floatingOriginalNextSibling = undefined;
  }

  private async runFloatingUpdate(): Promise<void> {
    if (!this.open) {
      return;
    }

    const reference = this.getReferenceEl();
    const floating = this.getFloatingEl();

    if (!reference || !floating) {
      return;
    }

    this.syncFloatingWidthToMatchReference(reference, floating);

    const reserved = SearchSelectComponent.PANEL_ABOVE_OPTIONS_RESERVED_PX;
    const result = await computePosition(reference, floating, {
      placement: 'bottom-start',
      strategy: 'fixed',
      middleware: [
        offset(0),
        flip({
          fallbackPlacements: ['top-start'],
        }),
        shift({ padding: 8 }),
        size({
          padding: { top: 8, bottom: 8 },
          apply({ availableHeight, elements, rects }) {
            const wCss = `${rects.reference.width}px`;
            const f = elements.floating;
            f.style.boxSizing = 'border-box';
            f.style.width = wCss;
            f.style.minWidth = wCss;
            f.style.maxWidth = wCss;

            const scrollArea = f.querySelector('.select-options') as HTMLElement | null;

            if (scrollArea && typeof availableHeight === 'number') {
              const forOptions = Math.max(availableHeight - reserved, 0);
              const mh = `${Math.max(96, Math.min(216, forOptions))}px`;
              if (scrollArea.style.maxHeight !== mh) {
                scrollArea.style.maxHeight = mh;
              }
            }
          },
        }),
      ],
    });

    const x = Math.round(result.x);
    const y = Math.round(result.y);

    const next = {
      position: result.strategy,
      transform: 'none',
      left: `${x}px`,
      top: `${y}px`,
      right: 'auto',
      bottom: 'auto',
    } as const;

    let mutated = false;

    if (
      floating.style.position !== next.position ||
      floating.style.transform !== next.transform ||
      floating.style.left !== next.left ||
      floating.style.top !== next.top ||
      floating.style.right !== next.right ||
      floating.style.bottom !== next.bottom
    ) {
      floating.style.position = next.position;
      floating.style.transform = next.transform;
      floating.style.left = next.left;
      floating.style.top = next.top;
      floating.style.right = next.right;
      floating.style.bottom = next.bottom;
      mutated = true;
    }

    const openAboveNext = result.placement.startsWith('top');
    if (this.panelOpenAbove !== openAboveNext) {
      this.panelOpenAbove = openAboveNext;
      mutated = true;
    }

    if (!this.floatingLayoutDone) {
      this.floatingLayoutDone = true;
      mutated = true;
    }

    if (mutated) {
      this.cdr.markForCheck();
    }
  }

  private normalizeText(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
}
