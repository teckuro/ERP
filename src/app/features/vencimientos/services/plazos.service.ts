import { inject, Injectable } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../../../core/auth/erp-permisos-remuneraciones.service';
import { CambiosMesService } from '../../../core/services/cambios-mes.service';
import { hoyEnSantiago } from '../../vacaciones/presenters/vacaciones-vista.presenter';
import type { AccesoVencimientos, Vencimiento } from '../models/vencimiento.model';
import { accesoVencimientos, construirVencimientos } from '../rules/vencimientos.rules';
import { type CargaVencimientos, VencimientosService } from './vencimientos.service';

/** Al pasar de una pantalla a otra se reusa la lectura, salvo que alguien haya guardado algo. */
const VIGENCIA_MS = 60_000;

export interface PlazosLeidos {
  hoy: string;
  vencimientos: readonly Vencimiento[];
  /** El perfil ve los sueldos y declaraciones, y se pudieron leer. */
  conNomina: boolean;
}

/** Qué lectura anterior sirve: una de hace menos de un minuto, solo la que está en curso, o ninguna. */
export type ReusoPlazos = 'reciente' | 'en-curso' | 'ninguna';

interface Lectura {
  clave: string;
  en: number;
  enCurso: boolean;
  promesa: Promise<CargaVencimientos>;
}

/**
 * Una sola lectura de los plazos para la campana, Vencimientos y las pantallas con calendario.
 * Son decenas de consultas: sin compartirla, cada pantalla las repetía dos o tres veces.
 */
@Injectable({ providedIn: 'root' })
export class PlazosService {
  private readonly vencimientos = inject(VencimientosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly auth = inject(AuthService);
  private readonly cambios = inject(CambiosMesService);
  private lectura: Lectura | null = null;

  /** La lectura completa, con las fuentes que fallaron. */
  cargar(hoy: string, acceso: AccesoVencimientos, reuso: ReusoPlazos): Promise<CargaVencimientos> {
    const usuario = this.auth.currentUser()?.id ?? '';
    const clave = JSON.stringify([usuario, this.cambios.version(), hoy, acceso]);
    const actual = this.lectura;
    if (reuso !== 'ninguna' && actual?.clave === clave) {
      const reciente = reuso === 'reciente' && Date.now() - actual.en < VIGENCIA_MS;
      if (actual.enCurso || reciente) return actual.promesa;
    }
    const promesa = this.vencimientos.cargar(hoy, acceso);
    const lectura: Lectura = { clave, en: Date.now(), enCurso: true, promesa };
    this.lectura = lectura;
    // Una lectura incompleta no se guarda: la próxima pantalla lo intenta de nuevo.
    const olvidar = () => {
      if (this.lectura === lectura) this.lectura = null;
    };
    promesa.then((carga) => {
      lectura.enCurso = false;
      if (carga.fallos.length) olvidar();
    }, olvidar);
    return promesa;
  }

  /** Los plazos para el calendario. Falla si falta alguna fuente. */
  async leer(desdeCero = false): Promise<PlazosLeidos> {
    await this.permisos.asegurarPermisosPerfil();
    if (this.permisos.errorCarga()) throw new Error('Sin permisos leídos.');
    const hoy = hoyEnSantiago(new Date());
    const acceso = accesoVencimientos(this.permisos.permisosModulos());
    const { entrada, fallos } = await this.cargar(hoy, acceso, desdeCero ? 'ninguna' : 'reciente');
    // Con una fuente caída el calendario mostraría menos plazos de los que hay.
    if (fallos.length) throw new Error('No se leyeron todos los plazos.');
    return { hoy, vencimientos: construirVencimientos(entrada), conNomina: acceso.nomina };
  }
}
