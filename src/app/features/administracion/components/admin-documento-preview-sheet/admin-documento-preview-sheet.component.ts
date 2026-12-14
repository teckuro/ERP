import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  input,
  OnDestroy,
  output,
  ViewEncapsulation,
} from '@angular/core';

import type { VistaPreviaDocumentoLiquidacion } from '../../rules/administracion.rules';
import {
  buildLiquidacionDocumentoSheetEjemplo,
  ERP_DOC_SHEET_PRINTING_CLASS,
  LiquidacionDocumentoSheetComponent,
  PARAMETROS_EJEMPLO_RESPALDO,
  type ParametrosLiquidacionEjemplo,
} from '../../../../shared/components/documento-liquidacion-sheet';

@Component({
  selector: 'app-admin-documento-preview-sheet',
  standalone: true,
  imports: [CommonModule, LiquidacionDocumentoSheetComponent],
  template: `
    <app-liquidacion-documento-sheet
      [vista]="vistaSheet()"
      [logoRoto]="logoRoto()"
      (logoError)="logoError.emit()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AdminDocumentoPreviewSheetComponent implements OnDestroy {
  readonly vista = input.required<VistaPreviaDocumentoLiquidacion>();
  readonly logoRoto = input(false);
  /** Indicadores vigentes con que se calcula el ejemplo. */
  readonly parametros = input<ParametrosLiquidacionEjemplo>(PARAMETROS_EJEMPLO_RESPALDO);

  readonly logoError = output<void>();

  readonly vistaSheet = computed(() => 
    buildLiquidacionDocumentoSheetEjemplo(this.vista(), this.parametros()),
  );

  @HostListener('window:beforeprint')
  onBeforePrint(): void {
    document.body.classList.add(ERP_DOC_SHEET_PRINTING_CLASS);
  }

  @HostListener('window:afterprint')
  onAfterPrint(): void {
    document.body.classList.remove(ERP_DOC_SHEET_PRINTING_CLASS);
  }

  ngOnDestroy(): void {
    document.body.classList.remove(ERP_DOC_SHEET_PRINTING_CLASS);
  }
}
