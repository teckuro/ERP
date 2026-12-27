import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';

import type { DocumentoCertificado } from '../../presenters/certificados-vista.presenter';

const CLASE_IMPRIMIENDO = 'imprimiendo-certificado';

/**
 * Hoja del certificado. No se ve en pantalla: al crearse abre la ventana de impresión del
 * navegador, igual que la del finiquito.
 */
@Component({
  selector: 'app-hoja-certificado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Hay que ocultar el resto de la página al imprimir.
  encapsulation: ViewEncapsulation.None,
  styleUrl: './hoja-certificado.component.css',
  template: `
    @let datos = documento();
    <header>
      <p>
        <strong>{{ datos.empresa.razonSocial }}</strong>
      </p>
      <p>RUT {{ datos.empresa.rut }}</p>
    </header>
    <p>Certificado N° {{ datos.numero }}</p>
    <h1>{{ datos.titulo }}</h1>
    <p>{{ datos.parrafo }}</p>
    @if (datos.lineas.length) {
      <table>
        <tbody>
          @for (linea of datos.lineas; track linea.titulo) {
            <tr>
              <th>
                {{ linea.titulo }}<br /><small>{{ linea.detalle }}</small>
              </th>
              <td>{{ linea.valor }}</td>
            </tr>
          }
          @if (datos.total; as total) {
            <tr class="hoja-certificado__total">
              <th>{{ total.titulo }}</th>
              <td>{{ total.valor }}</td>
            </tr>
          }
        </tbody>
      </table>
    }
    <p>{{ datos.cierre }}</p>
    <p>{{ datos.lugar }}.</p>
    <p class="hoja-certificado__firma">
      @if (datos.empresa.representante) {
        {{ datos.empresa.representante }}<br />
      }
      Representante legal<br />
      {{ datos.empresa.razonSocial }}
    </p>
  `,
})
export class HojaCertificadoComponent {
  readonly documento = input.required<DocumentoCertificado>();
  readonly terminado = output<void>();

  constructor() {
    const documento = inject(DOCUMENT);
    const anfitrion = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const ventana = documento.defaultView;
    const tituloOriginal = documento.title;
    const alTerminar = () => this.terminado.emit();

    afterNextRender(() => {
      // Hijo directo de `body`: así la impresión puede ocultar todo lo demás.
      documento.body.appendChild(anfitrion);
      if (!ventana) return;
      documento.body.classList.add(CLASE_IMPRIMIENDO);
      // Nombre que propone el navegador al guardar el PDF: sin datos de personas.
      documento.title = 'certificado';
      ventana.addEventListener('afterprint', alTerminar, { once: true });
      ventana.print();
    });

    inject(DestroyRef).onDestroy(() => {
      ventana?.removeEventListener('afterprint', alTerminar);
      documento.body.classList.remove(CLASE_IMPRIMIENDO);
      documento.title = tituloOriginal;
      anfitrion.remove();
    });
  }
}
