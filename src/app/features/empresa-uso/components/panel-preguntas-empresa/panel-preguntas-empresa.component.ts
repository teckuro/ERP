import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  GRUPOS_USO,
  mismasRespuestas,
  PREGUNTAS_USO,
  type RespuestasUso,
  type TemaUso,
} from '../../../../core/empresa-uso/uso-empresa.rules';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { VentanaCentradaComponent } from '../ventana-centrada/ventana-centrada.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Las preguntas sobre la empresa. Con «No», la pantalla deja de mostrar lo que no usa. */
@Component({
  selector: 'app-panel-preguntas-empresa',
  imports: [IconoAccionComponent, AvisoInfoComponent, FormsModule, VentanaCentradaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-preguntas-empresa.component.css',
  ],
  templateUrl: './panel-preguntas-empresa.component.html',
})
export class PanelPreguntasEmpresaComponent {
  /** `null` la primera vez. */
  readonly respuestas = input<RespuestasUso | null>(null);
  readonly soloLectura = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly guardar = output<RespuestasUso>();
  readonly cerrar = output<void>();

  readonly grupos = GRUPOS_USO.map((nombre) => ({
    nombre,
    preguntas: PREGUNTAS_USO.filter(({ grupo }) => grupo === nombre),
  }));
  readonly opciones: readonly { valor: boolean | undefined; texto: string }[] = [
    { valor: true, texto: 'Sí' },
    { valor: false, texto: 'No' },
    { valor: undefined, texto: 'No sé' },
  ];
  readonly elegidas = linkedSignal<RespuestasUso>(() => this.respuestas() ?? {});
  readonly conCambios = computed(
    () => !this.soloLectura() && !mismasRespuestas(this.elegidas(), this.respuestas() ?? {}),
  );

  elegir(tema: TemaUso, valor: boolean | undefined): void {
    this.elegidas.update((actuales) => {
      const { [tema]: _anterior, ...resto } = actuales;
      return valor === undefined ? resto : { ...resto, [tema]: valor };
    });
  }

  enviar(): void {
    if (!this.guardando() && !this.soloLectura()) this.guardar.emit(this.elegidas());
  }
}
