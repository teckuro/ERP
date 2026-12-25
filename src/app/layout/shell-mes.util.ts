import type { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { desplazarPeriodo, esPeriodoRemuneracionValido } from '../shared/dominio/periodo';
import type { ShellMes } from './shell-page-context.service';

/**
 * Mes de trabajo en la ruta de la cabecera, con flechas para cambiarlo. El cambio vale
 * para todo el ERP. `bloqueado` apaga las flechas mientras la pantalla guarda.
 */
export function mesDeTrabajo(
  periodoActivo: Pick<PeriodoActivoService, 'periodoYm' | 'etiqueta' | 'setPeriodoYm'>,
  bloqueado = false,
): ShellMes {
  const ir = (meses: number) => {
    const destino = desplazarPeriodo(periodoActivo.periodoYm(), meses);
    return esPeriodoRemuneracionValido(destino) && !bloqueado
      ? () => periodoActivo.setPeriodoYm(destino)
      : null;
  };
  return { etiqueta: periodoActivo.etiqueta(), anterior: ir(-1), siguiente: ir(1) };
}
