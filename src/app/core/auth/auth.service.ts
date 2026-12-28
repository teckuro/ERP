import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import {
  AuthChangeEvent,
  isAuthRetryableFetchError,
  Session,
  Subscription,
  User,
} from '@supabase/supabase-js';

import { injectSupabase } from '../services/supabase.service';
import {
  anotarCierre,
  anotarFallo,
  borrarCierre,
  borrarFallos,
  huboCierreDesde,
  leerFallos,
  MAXIMO_INTENTOS,
} from './sesion-almacen';

export function tienePasswordTemporal(user: Pick<User, 'app_metadata'> | null | undefined): boolean {
  return user?.app_metadata?.['debe_cambiar_password'] === true;
}

export type MotivoRechazo =
  | 'no-coincide'
  | 'bloqueo'
  | 'sin-conexion'
  | 'igual-anterior'
  | 'debil'
  | 'otro';

/** Motivo del rechazo ya redactado para quien ingresa. */
export class ErrorIngreso extends Error {
  constructor(
    mensaje: string,
    readonly motivo: MotivoRechazo = 'otro',
  ) {
    super(mensaje);
  }
}

const SIN_CONEXION = 'No pudimos conectarnos. Revise su conexión a internet e intente nuevamente.';

/** Aquí no hay nada escrito que proteger: si la sesión termina, se vacía sin más. */
const PANTALLAS_DE_ACCESO = [
  '/login',
  '/recuperar-contrasena',
  '/actualizar-contrasena',
  '/usar-demo',
  '/abrir-demo',
];

function enPantallaDeAcceso(): boolean {
  const ruta = globalThis.location?.pathname ?? '';
  return PANTALLAS_DE_ACCESO.some((acceso) => ruta === acceso || ruta.startsWith(`${acceso}/`));
}

@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
  private static readonly RECOVERY_FLAG_KEY = 'angular-erp-password-recovery';

  private readonly supabase = injectSupabase();
  private readonly sessionState = signal<Session | null>(null);
  private readonly readyState = signal(false);
  private readonly passwordRecoveryState = signal(this.readRecoveryFlag());
  private readonly vencidaState = signal(false);
  private readonly cierreAjenoState = signal(false);
  private readonly subscription: Subscription | null;
  private cerrando = false;
  /** Sube con cada cierre: un ingreso que termina después ya no vale. */
  private cierres = 0;
  private inicioSesion = Infinity;

  readonly currentUser = computed<User | null>(() => this.sessionState()?.user ?? null);
  readonly currentEmail = computed(() => this.currentUser()?.email ?? null);
  readonly isAuthenticated = computed(() => this.currentUser() != null);
  readonly isReady = computed(() => this.readyState());
  /** SEC-13: ingresó con la contraseña temporal; la base no le entrega datos hasta cambiarla. */
  readonly debeCambiarPassword = computed(() => tienePasswordTemporal(this.currentUser()));
  readonly isPasswordRecovery = computed(() => this.passwordRecoveryState());

  /**
   * La sesión terminó sin que la persona la cerrara. `currentUser` se conserva para no
   * borrar lo que hay en pantalla; la base ya no entrega ni recibe datos.
   */
  readonly sesionVencida = this.vencidaState.asReadonly();
  /** En otra pestaña se cerró la sesión o ingresó otra persona: esta pantalla debe dejarse. */
  readonly cierreEnOtraPestana = this.cierreAjenoState.asReadonly();

  constructor() {
    void this.refreshSession();

    const { data } = this.supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      this.alCambiarAuth(event, session);
    });
    this.subscription = data.subscription;
  }

  async login(email: string, password: string): Promise<void> {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      throw new ErrorIngreso('Escriba su correo y su contraseña.');
    }

    const session = await this.ingresarConClave(normalizedEmail, password);
    this.markPasswordRecovery(false);
    this.aplicarSesion(session);
  }

  /** Ingreso a una demo con el pase de un solo uso que entrega el servidor (DEMO-01). */
  async ingresarConPase(pase: string): Promise<void> {
    const { data, error } = await this.supabase.auth.verifyOtp({
      type: 'magiclink',
      token_hash: pase,
    });
    if (isAuthRetryableFetchError(error)) throw new ErrorIngreso(SIN_CONEXION, 'sin-conexion');
    if (error || !data.session) {
      throw new ErrorIngreso('No fue posible abrir la demo. Intente nuevamente.');
    }
    borrarFallos();
    borrarCierre();
    this.cierreAjenoState.set(false);
    this.markPasswordRecovery(false);
    this.aplicarSesion(data.session);
  }

  /** Retoma la sesión vencida con el mismo correo, sin cambiar de usuario. */
  async reingresar(password: string): Promise<void> {
    const session = await this.ingresarConClave(this.currentEmail() ?? '', password);
    this.markPasswordRecovery(false);
    this.aplicarSesion(session);
  }

  /**
   * Cambia la contraseña con la sesión abierta y cierra las otras sesiones.
   * Devuelve `false` si se guardó, pero las otras sesiones no se pudieron cerrar.
   */
  async cambiarContrasena(actual: string, nueva: string): Promise<boolean> {
    const cierres = this.cierres;
    this.aplicarSesion(await this.ingresarConClave(this.currentEmail() ?? '', actual));

    const { data, error } = await this.supabase.auth.updateUser({ password: nueva });
    await this.descartarSiSeCerro(cierres);
    if (error?.code === 'same_password') {
      throw new ErrorIngreso('Use una distinta de la anterior.', 'igual-anterior');
    }
    if (error?.code === 'weak_password') {
      throw new ErrorIngreso('Es fácil de adivinar. Use otra.', 'debil');
    }
    if (isAuthRetryableFetchError(error)) throw new ErrorIngreso(SIN_CONEXION, 'sin-conexion');
    if (error || !data.user) {
      throw new ErrorIngreso('No fue posible guardar la contraseña. Intente nuevamente.');
    }

    try {
      return !(await this.supabase.auth.signOut({ scope: 'others' })).error;
    } catch {
      return false;
    }
  }

  /** Intentos que quedan antes del bloqueo (0 = bloqueado). */
  intentosRestantes(): number {
    const { failures, lockedUntil } = leerFallos();
    return lockedUntil ? 0 : MAXIMO_INTENTOS - failures;
  }

  /** Ya se dejó la pantalla: no hay que volver a salir. */
  atenderCierreEnOtraPestana(): void {
    this.cierreAjenoState.set(false);
  }

  /** Segundos restantes de cooldown UX tras fallos de login (0 = libre). */
  loginCooldownRemainingSec(): number {
    const { lockedUntil } = leerFallos();
    return lockedUntil ? Math.ceil((lockedUntil - Date.now()) / 1000) : 0;
  }

  async solicitarRecuperacionContrasena(email: string): Promise<void> {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      throw new Error('Ingrese el correo registrado para recuperar la contraseña.');
    }

    const { error } = await this.supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: this.passwordRecoveryRedirectUrl(),
    });

    if (error) {
      throw new Error(
        error.status === 429
          ? 'Ya se pidieron varios enlaces. Espere unos minutos e intente nuevamente.'
          : 'No fue posible enviar el correo de recuperación. Intente nuevamente.',
      );
    }
  }

  async actualizarContrasena(password: string): Promise<void> {
    if (password.length < 8) {
      throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
    }

    if (this.debeCambiarPassword()) {
      await this.reemplazarPasswordTemporal(password);
      return;
    }

    if (!this.tieneSesionRecuperacion()) {
      throw new Error('El enlace de recuperación no está activo o ya expiró. Solicite uno nuevo.');
    }

    const { data, error } = await this.supabase.auth.updateUser({ password });

    if (error?.code === 'same_password') {
      throw new Error('La nueva contraseña debe ser distinta de la anterior.');
    }
    if (error || !data.user) {
      throw new Error('No fue posible actualizar la contraseña. Solicite un nuevo enlace.');
    }

    this.aplicarSesion(await this.getSession());
  }

  /** En el servidor: solo él puede quitar la marca de contraseña temporal. */
  private async reemplazarPasswordTemporal(password: string): Promise<void> {
    const { data, error } = await this.supabase.functions.invoke<{ ok?: boolean }>(
      'admin-usuarios',
      { body: { accion: 'cambiar_password_inicial', password } },
    );
    if (!error && data?.ok) return;

    const respuesta: unknown = (error as { context?: unknown } | null)?.context;
    let motivo: string | null = null;
    if (respuesta instanceof Response) {
      const cuerpo = (await respuesta.json().catch(() => null)) as { error?: unknown } | null;
      motivo = typeof cuerpo?.error === 'string' ? cuerpo.error : null;
    }
    throw new Error(motivo ?? 'No fue posible actualizar la contraseña. Intente nuevamente.');
  }

  async logout(): Promise<void> {
    // Crear la contraseña desde el correo también termina aquí, pero no es un cierre a
    // propósito: la pestaña que quedó con la sesión vencida conserva lo escrito.
    if (!(this.passwordRecoveryState() && enPantallaDeAcceso())) anotarCierre();

    this.cierres++;
    this.cerrando = true;
    try {
      const { error } = await this.supabase.auth.signOut();
      // Sin conexión no se puede avisar al servidor: se cierra al menos en este equipo.
      if (error) await this.supabase.auth.signOut({ scope: 'local' });
    } catch {
      throw new Error('No se pudo cerrar la sesión. Intente nuevamente.');
    } finally {
      this.cerrando = false;
      this.markPasswordRecovery(false);
      this.aplicarSesion(null);
    }
  }

  async getSession(): Promise<Session | null> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) return null;
    this.aplicarSesion(data.session ?? null);
    return data.session ?? null;
  }

  /**
   * Espera a que el cliente Auth termine de hidratar la sesion
   * (incluido detectSessionInUrl del enlace de recuperacion).
   */
  async esperarSesionRecuperacion(timeoutMs = 8000, graciaMs = 1000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    let finGracia = Infinity;

    while (Date.now() < deadline) {
      if (this.tieneSesionRecuperacion()) {
        return true;
      }

      if (!this.readyState()) {
        await this.delay(50);
        continue;
      }

      // Auth listo pero el evento PASSWORD_RECOVERY puede llegar justo despues
      // de getSession inicial (tokens en URL / PKCE): sin sesión se espera solo una gracia.
      if (this.sessionState()?.user) {
        finGracia = Infinity;
      } else {
        finGracia = Math.min(finGracia, Date.now() + graciaMs);
        if (Date.now() >= finGracia) return false;
      }

      await this.delay(50);
    }

    if (!this.readyState()) {
      await this.getSession();
    }

    return this.tieneSesionRecuperacion();
  }

  tieneSesionRecuperacion(): boolean {
    return (
      this.sessionState()?.user != null &&
      (this.passwordRecoveryState() || this.debeCambiarPassword())
    );
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  private alCambiarAuth(event: AuthChangeEvent, session: Session | null): void {
    if (event === 'SIGNED_OUT') {
      this.alTerminarSesion();
      return;
    }

    const anterior = this.currentUser();
    if (this.vencidaState()) {
      // Crear la contraseña en otra pestaña abre y cierra su propia sesión: aquí solo cuenta
      // volver a ingresar. Lo demás se ignora y la ventana sigue esperando.
      if (!session || (event !== 'SIGNED_IN' && event !== 'TOKEN_REFRESHED')) return;
    }
    // Entró otra persona en otra pestaña: lo que quedó en pantalla no es suyo.
    if (session && anterior && session.user.id !== anterior.id && !enPantallaDeAcceso()) {
      this.cierres++;
      this.cierreAjenoState.set(true);
    }

    this.aplicarSesion(session);
    // Flujo oficial Supabase: el enlace de correo emite PASSWORD_RECOVERY. Llega a todas
    // las pestañas; las que ya tenían sesión siguen en lo suyo.
    if (event === 'PASSWORD_RECOVERY' && (!anterior || enPantallaDeAcceso())) {
      this.markPasswordRecovery(true);
    }
  }

  private alTerminarSesion(): void {
    this.markPasswordRecovery(false);
    if (this.currentUser() && !this.cerrando && !enPantallaDeAcceso()) {
      if (!huboCierreDesde(this.inicioSesion)) {
        this.vencidaState.set(true);
        return;
      }
      this.cierres++;
      this.cierreAjenoState.set(true);
    }
    this.aplicarSesion(null);
  }

  private aplicarSesion(session: Session | null): void {
    if (session && (this.vencidaState() || session.user.id !== this.currentUser()?.id)) {
      this.inicioSesion = Date.now();
    }
    this.sessionState.set(session);
    this.vencidaState.set(false);
    this.readyState.set(true);
  }

  /** Respeta el bloqueo, cuenta los fallos y traduce el rechazo. */
  private async ingresarConClave(email: string, password: string): Promise<Session> {
    const espera = this.loginCooldownRemainingSec();
    if (espera > 0) {
      throw new ErrorIngreso(
        `Demasiados intentos fallidos. Espere ${espera} segundos e intente nuevamente.`,
        'bloqueo',
      );
    }

    const cierres = this.cierres;
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    await this.descartarSiSeCerro(cierres);
    // Sin red o servicio caído: no es un intento fallido.
    if (isAuthRetryableFetchError(error)) throw new ErrorIngreso(SIN_CONEXION, 'sin-conexion');
    // Servidor saturado o con fallas: tampoco dice nada de la contraseña.
    if (error?.status && (error.status === 429 || error.status >= 500)) {
      throw new ErrorIngreso('El servicio no responde. Intente nuevamente en unos minutos.');
    }
    if (error || !data.session) {
      anotarFallo();
      throw new ErrorIngreso(
        'El correo o la contraseña no coinciden. Revise ambos o recupere su contraseña.',
        'no-coincide',
      );
    }

    borrarFallos();
    borrarCierre();
    this.cierreAjenoState.set(false);
    return data.session;
  }

  /** La respuesta llegó después de cerrar: la librería ya guardó la sesión y hay que borrarla. */
  private async descartarSiSeCerro(cierres: number): Promise<void> {
    if (cierres === this.cierres) return;
    this.cerrando = true;
    try {
      await this.supabase.auth.signOut({ scope: 'local' });
    } finally {
      this.cerrando = false;
      this.aplicarSesion(null);
    }
    throw new ErrorIngreso('La sesión se cerró. Ingrese nuevamente.');
  }

  private async refreshSession(): Promise<void> {
    await this.getSession();
  }

  private passwordRecoveryRedirectUrl(): string {
    return `${globalThis.location.origin}/actualizar-contrasena`;
  }

  private markPasswordRecovery(active: boolean): void {
    this.passwordRecoveryState.set(active);
    try {
      if (active) {
        sessionStorage.setItem(AuthService.RECOVERY_FLAG_KEY, '1');
      } else {
        sessionStorage.removeItem(AuthService.RECOVERY_FLAG_KEY);
      }
    } catch {
      // sessionStorage puede fallar en modo privado; el signal en memoria sigue activo.
    }
  }

  private readRecoveryFlag(): boolean {
    try {
      return sessionStorage.getItem(AuthService.RECOVERY_FLAG_KEY) === '1';
    } catch {
      return false;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
