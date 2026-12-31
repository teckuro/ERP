/**
 * Abre un archivo guardado en otra pestaña. La ventana se abre antes de pedir el enlace: después, el
 * navegador la bloquea como ventana emergente. Devuelve el motivo si quedó bloqueada, o `''`.
 */
export async function abrirEnOtraVentana(pedirEnlace: () => Promise<string>): Promise<string> {
  const ventana = window.open('', '_blank');
  if (ventana) ventana.opener = null;
  try {
    const enlace = await pedirEnlace();
    if (!ventana) {
      return 'El navegador bloqueó la ventana. Permita las ventanas emergentes de este sitio.';
    }
    ventana.location.replace(enlace);
    return '';
  } catch (error: unknown) {
    ventana?.close();
    throw error;
  }
}
