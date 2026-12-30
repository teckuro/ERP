/** Demo recién pedida, cuando el enlace se muestra en pantalla en vez de enviarse por correo. */
export interface DemoCreada {
  readonly enlace: string;
  /** Código personal para volver a entrar con el correo. */
  readonly codigo: string | null;
}

/** Lo que un cliente escribe para pedir su demo. */
export interface FormularioDemo {
  readonly nombre: string;
  readonly empresa: string;
  readonly correo: string;
  readonly telefono: string;
  readonly acepta: boolean;
}
