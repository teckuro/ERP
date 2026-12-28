import { inject, Injectable } from '@angular/core';

import { ErpPermisosRemuneracionesService } from '../../../core/auth/erp-permisos-remuneraciones.service';
import type {
  CargaNotificaciones,
  FuenteNotificaciones,
} from '../../../layout/shell-notificaciones';
import { hoyEnSantiago } from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { presentarNotificaciones } from '../presenters/notificaciones.presenter';
import { textoFallos } from '../presenters/vencimientos-vista.presenter';
import { accesoVencimientos, construirVencimientos } from '../rules/vencimientos.rules';
import { VencimientosService } from './vencimientos.service';

/** Notificaciones de la campana: los mismos plazos y permisos de la pantalla Vencimientos. */
@Injectable({ providedIn: 'root' })
export class NotificacionesVencimientosService implements FuenteNotificaciones {
  private readonly vencimientos = inject(VencimientosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);

  async cargar(): Promise<CargaNotificaciones> {
    await this.permisos.asegurarPermisosPerfil();
    if (this.permisos.errorCarga()) throw new Error('Sin permisos leídos.');
    const hoy = hoyEnSantiago(new Date());
    const carga = await this.vencimientos.cargar(
      hoy,
      accesoVencimientos(this.permisos.permisosModulos()),
    );
    if (carga.todoFallo) throw new Error('Ninguna fuente respondió.');
    return {
      notificaciones: presentarNotificaciones(construirVencimientos(carga.entrada), hoy),
      avisoFallos: textoFallos(carga.fallos),
    };
  }
}
