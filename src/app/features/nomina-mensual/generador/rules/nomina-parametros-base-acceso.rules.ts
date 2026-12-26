import type { EstadoNomina } from '../../models/nomina-periodo.models';
import type {
  AccionPrincipalShellParametros,
  PermisosRecargaBaseParametros,
} from '../models/nomina-parametros-base-acceso.models';
import type { OrigenBaseParametrosAlAvanzar } from '../models/nomina-parametros-base.models';

export function resolverPermisosRecargaBase(esAdmin: boolean): PermisosRecargaBaseParametros {
  const puedeRecargarBase = esAdmin;
  return {
    puedeRecargarBase,
    puedeActualizarBaseEnDiferencias: puedeRecargarBase,
  };
}

/** Etiqueta y estado del CTA del shell en el paso Parámetros. */
export function resolverAccionPrincipalShellParametros(input: {
  hayBaseGuardada: boolean;
  validando: boolean;
  loading: boolean;
  hayDiferencias?: boolean;
}): AccionPrincipalShellParametros {
  if (input.validando) {
    return { label: 'Confirmar parámetros', disabled: true };
  }
  if (input.loading) {
    return { label: 'Confirmar parámetros', disabled: true };
  }
  if (input.hayBaseGuardada) {
    if (input.hayDiferencias) {
      return { label: 'Revisar y continuar', disabled: false };
    }
    return { label: 'Continuar a dotación', disabled: false };
  }
  return { label: 'Confirmar parámetros', disabled: false };
}

/** Con las liquidaciones emitidas, los parámetros de la nómina ya no se cambian. */
export function parametrosYaNoCambian(estado: EstadoNomina | null | undefined): boolean {
  return estado === 'liquidada' || estado === 'cerrada' || estado === 'anulada';
}

/**
 * Si al salir de Parámetros hay que confirmarlos o basta con ir al otro paso. Quien solo
 * consulta, o vuelve a una nómina que ya los confirmó, está mirando: no se le pregunta nada.
 */
export function debeConfirmarParametrosAlSalir(input: {
  estado: EstadoNomina | null | undefined;
  yaConfirmados: boolean;
  puedeEscribir: boolean;
}): boolean {
  return input.puedeEscribir && !input.yaConfirmados && !parametrosYaNoCambian(input.estado);
}

/**
 * La nómina vuelve a borrador solo si se guardaron parámetros nuevos. Mantener los que ya tenía
 * no puede deshacer su cálculo ni su aprobación.
 */
export function vuelveABorradorTrasParametros(
  estado: EstadoNomina | null | undefined,
  origen: OrigenBaseParametrosAlAvanzar | null,
): boolean {
  if (parametrosYaNoCambian(estado)) return false;
  return origen === 'recienGuardada' || origen === 'actualizadaExplicitamente';
}

export function ayudaAvanceParametrosConBase(input: {
  esAdmin: boolean;
  hayDiferencias: boolean;
}): string {
  if (input.hayDiferencias) {
    return input.esAdmin
      ? 'Hay diferencias con la configuración guardada. Puede mantenerla o actualizarla con los valores actuales.'
      : 'Hay diferencias con la configuración guardada. Puede mantenerla para continuar. Actualizarla requiere administración.';
  }
  return 'La configuración del período está preparada. Use «Continuar a dotación» para seguir.';
}
