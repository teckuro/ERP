/**
 * Muestra un teléfono chileno como «+56 9 1234 5678» (móvil o Santiago) o «+56 32 123 4567»
 * (otras áreas). Si no se reconoce el número, se muestra tal como se guardó.
 */
export function formatearTelefonoChile(valor: string | null | undefined): string {
  const texto = String(valor ?? '').trim();
  let digitos = texto.replace(/\D/g, '');
  if (digitos.length === 11 && digitos.startsWith('56')) {
    digitos = digitos.slice(2);
  }
  if (digitos.length !== 9) {
    return texto;
  }
  if (digitos.startsWith('9') || digitos.startsWith('2')) {
    return `+56 ${digitos[0]} ${digitos.slice(1, 5)} ${digitos.slice(5)}`;
  }
  return `+56 ${digitos.slice(0, 2)} ${digitos.slice(2, 5)} ${digitos.slice(5)}`;
}
