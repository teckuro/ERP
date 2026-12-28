/** Lo que un cliente escribe para pedir su demo. */
export interface FormularioDemo {
  readonly nombre: string;
  readonly empresa: string;
  readonly correo: string;
  readonly telefono: string;
  readonly acepta: boolean;
}
