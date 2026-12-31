import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import {
  mensajeErrorAccion,
  mensajeErrorParaUsuario,
} from '../../../../core/errors/erp-supabase-user-message';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { HojaCertificadoComponent } from '../../components/hoja-certificado/hoja-certificado.component';
import { PanelCertificadoComponent } from '../../components/panel-certificado/panel-certificado.component';
import { PanelEmitirComponent } from '../../components/panel-emitir/panel-emitir.component';
import {
  TablaCertificadosComponent,
  type PestanaReportes,
} from '../../components/tabla-certificados/tabla-certificados.component';
import type {
  Certificado,
  CertificadoEmitido,
  PedidoCertificado,
  SaldoCertificado,
  TrabajadorCertificable,
} from '../../models/certificado.model';
import {
  contratoDePersona,
  documentoCertificado,
  filasCertificado,
  numeroCertificado,
  type DocumentoCertificado,
} from '../../presenters/certificados-vista.presenter';
import { CertificadosService } from '../../services/certificados.service';

type PanelAbierto = { tipo: 'emitir'; idContrato: number | null } | { tipo: 'ver'; id: number };

/** Certificados de los trabajadores: emitir, ver e imprimir. */
@Component({
  selector: 'app-certificados-container',
  imports: [
    AvisoBreveComponent,
    HojaCertificadoComponent,
    PanelCertificadoComponent,
    PanelEmitirComponent,
    TablaCertificadosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './certificados-container.html',
  styleUrl: './certificados-container.css',
})
export class CertificadosContainer implements OnInit {
  private readonly servicio = inject(CertificadosService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly parametros = toSignal<Record<string, string | undefined>>(this.ruta.queryParams);

  /** Cuántos reportes hay en la otra pestaña; `null` si no se muestra. */
  readonly totalReportes = input<number | null>(null);
  readonly pestanaCambia = output<PestanaReportes>();

  readonly hoy = hoyEnSantiago(new Date());
  readonly certificados = signal<readonly Certificado[]>([]);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly errorCarga = signal('');
  readonly errorPanel = signal('');
  readonly avisoBreve = signal('');
  readonly panel = signal<PanelAbierto | null>(null);
  readonly trabajadores = signal<readonly TrabajadorCertificable[] | null>(null);
  readonly errorTrabajadores = signal('');
  readonly saldo = signal<SaldoCertificado | null>(null);
  readonly errorSaldo = signal('');
  readonly emitido = signal<CertificadoEmitido | null>(null);
  readonly errorDetalle = signal('');
  readonly imprimiendo = signal<DocumentoCertificado | null>(null);
  /** Solo la respuesta del último pedido sirve. */
  private ultimoSaldo = 0;
  private ultimoDetalle = 0;

  readonly puedeEmitir = computed(() => this.permisos.permisosModulos().empleados.editar);
  readonly conRenta = computed(() => this.permisos.permisosModulos().liquidaciones.ver);
  readonly filas = computed(() => filasCertificado(this.certificados()));
  private readonly fila = computed(() => {
    const panel = this.panel();
    return panel?.tipo === 'ver' ? this.filas().find((f) => f.id === panel.id) : undefined;
  });
  readonly numero = computed(() => {
    const numero = this.emitido()?.numero ?? this.fila()?.numero;
    return numero ? numeroCertificado(numero) : '';
  });
  readonly nombre = computed(() => this.emitido()?.nombre ?? this.fila()?.nombre ?? '');
  readonly documento = computed(() => {
    const emitido = this.emitido();
    return emitido ? documentoCertificado(emitido) : null;
  });

  constructor() {
    // `?emitir=` abre el panel con esa persona y sale de la dirección.
    effect(() => {
      const persona = Number(this.parametros()?.['emitir']);
      if (!persona || this.cargando()) return;
      untracked(() => {
        this.quitarEnlace();
        void this.nuevo(persona);
      });
    });
  }

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    await this.permisos.asegurarPermisosPerfil();
    await this.leer();
    this.cargando.set(false);
  }

  async nuevo(idPersona: number | null = null): Promise<void> {
    if (!this.puedeEmitir() || this.guardando()) return;
    this.abrir({ tipo: 'emitir', idContrato: null });
    this.trabajadores.set(null);
    this.errorTrabajadores.set('');
    try {
      const trabajadores = await this.servicio.trabajadores(this.hoy);
      const panel = this.panel();
      if (panel?.tipo !== 'emitir') return;
      if (idPersona !== null) {
        const idContrato = contratoDePersona(trabajadores, idPersona);
        this.panel.set({ tipo: 'emitir', idContrato });
        if (idContrato === null) {
          this.errorPanel.set(
            'Esta persona no tiene un contrato de trabajo ya iniciado con su ficha completa.',
          );
        }
      }
      this.trabajadores.set(trabajadores);
    } catch (error: unknown) {
      this.errorTrabajadores.set(mensajeErrorParaUsuario(error, 'cargar los trabajadores'));
    }
  }

  async leerSaldo(idContrato: number): Promise<void> {
    const turno = ++this.ultimoSaldo;
    this.saldo.set(null);
    this.errorSaldo.set('');
    try {
      const saldo = await this.servicio.saldo(idContrato, this.hoy);
      if (turno === this.ultimoSaldo) this.saldo.set(saldo);
    } catch (error: unknown) {
      if (turno === this.ultimoSaldo) {
        this.errorSaldo.set(mensajeErrorParaUsuario(error, 'calcular el saldo de vacaciones'));
      }
    }
  }

  async emitir(pedido: PedidoCertificado): Promise<void> {
    if (this.guardando() || !this.puedeEmitir()) return;
    this.guardando.set(true);
    this.errorPanel.set('');
    try {
      const id = await this.servicio.emitir(pedido);
      await this.leer();
      this.ver(id);
      this.avisoBreve.set('Certificado emitido');
    } catch (error: unknown) {
      this.errorPanel.set(mensajeErrorAccion(error, 'emitir el certificado'));
    } finally {
      this.guardando.set(false);
    }
  }

  ver(id: number): void {
    this.abrir({ tipo: 'ver', id });
    void this.leerDetalle(id);
  }

  imprimir(): void {
    this.imprimiendo.set(this.documento());
  }

  cerrarPanel(): void {
    if (!this.guardando()) this.panel.set(null);
  }

  private abrir(panel: PanelAbierto): void {
    this.ultimoSaldo++;
    this.ultimoDetalle++;
    this.saldo.set(null);
    this.errorSaldo.set('');
    this.emitido.set(null);
    this.errorDetalle.set('');
    this.errorPanel.set('');
    this.avisoBreve.set('');
    this.panel.set(panel);
  }

  private async leer(): Promise<void> {
    try {
      this.certificados.set(await this.servicio.listar());
      this.errorCarga.set('');
    } catch (error: unknown) {
      this.errorCarga.set(mensajeErrorParaUsuario(error, 'cargar los certificados'));
    }
  }

  private async leerDetalle(id: number): Promise<void> {
    const turno = this.ultimoDetalle;
    try {
      const emitido = await this.servicio.obtener(id);
      if (turno === this.ultimoDetalle) this.emitido.set(emitido);
    } catch (error: unknown) {
      if (turno === this.ultimoDetalle) {
        this.errorDetalle.set(mensajeErrorParaUsuario(error, 'cargar el certificado'));
      }
    }
  }

  private quitarEnlace(): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { emitir: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
