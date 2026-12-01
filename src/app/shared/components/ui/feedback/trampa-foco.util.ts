const ENFOCABLES = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]',
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(',');

/** Modales abiertos, en orden. Solo el último retiene el foco. */
const abiertos: HTMLElement[] = [];

function enfocables(contenedor: HTMLElement): HTMLElement[] {
  return [...contenedor.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
    (el) => !el.closest('[inert], [hidden]') && (el.checkVisibility?.() ?? true),
  );
}

/**
 * Retiene Tab dentro de un modal hasta que se llama a la función devuelta.
 * El contenedor debe poder recibir foco (`tabindex="-1"`) por si no tiene controles.
 *
 * Entre controles actúa el navegador: solo interviene en los bordes o si el foco quedó fuera.
 */
export function retenerFoco(contenedor: HTMLElement): () => void {
  const doc = contenedor.ownerDocument;

  const alPulsar = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab' || event.defaultPrevented || abiertos[abiertos.length - 1] !== contenedor) {
      return;
    }

    const controles = enfocables(contenedor);
    if (controles.length === 0) {
      event.preventDefault();
      contenedor.focus();
      return;
    }

    const primero = controles[0];
    const ultimo = controles[controles.length - 1];
    const activo = doc.activeElement;
    const fuera = !contenedor.contains(activo) || activo === contenedor;

    if (event.shiftKey && (fuera || activo === primero)) {
      event.preventDefault();
      ultimo.focus();
    } else if (!event.shiftKey && (fuera || activo === ultimo)) {
      event.preventDefault();
      primero.focus();
    }
  };

  abiertos.push(contenedor);
  doc.addEventListener('keydown', alPulsar);

  return () => {
    doc.removeEventListener('keydown', alPulsar);
    const indice = abiertos.lastIndexOf(contenedor);
    if (indice >= 0) {
      abiertos.splice(indice, 1);
    }
  };
}
