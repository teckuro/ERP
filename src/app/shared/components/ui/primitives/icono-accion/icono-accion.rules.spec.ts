import {
  Banknote,
  ClipboardPen,
  FileCheck,
  Lock,
  LogOut,
  Save,
  Undo2,
  X,
} from 'lucide-angular/src/icons';
import { describe, expect, it } from 'vitest';

import { iconoDeAccion } from './icono-accion.rules';

describe('iconoDeAccion', () => {
  it('da el mismo ícono a la acción y a su avance', () => {
    expect(iconoDeAccion('Guardar')).toBe(Save);
    expect(iconoDeAccion('Guardando…')).toBe(Save);
    expect(iconoDeAccion('Guardar plantilla')).toBe(Save);
    expect(iconoDeAccion(' Emitir certificado ')).toBe(FileCheck);
  });

  it('distingue las frases que cambian el sentido del verbo', () => {
    expect(iconoDeAccion('Cerrar')).toBe(X);
    expect(iconoDeAccion('Cerrar sesión')).toBe(LogOut);
    expect(iconoDeAccion('Cerrar nómina')).toBe(Lock);
    expect(iconoDeAccion('Registrar envío')).toBe(ClipboardPen);
    expect(iconoDeAccion('Registrar pago')).toBe(Banknote);
    expect(iconoDeAccion('Volver a revisión')).toBe(Undo2);
  });

  it('no inventa un ícono si no conoce el verbo o falta el texto', () => {
    expect(iconoDeAccion('constructor')).toBeNull();
    expect(iconoDeAccion('Trabajadores')).toBeNull();
    expect(iconoDeAccion('')).toBeNull();
    expect(iconoDeAccion(null)).toBeNull();
    expect(iconoDeAccion(undefined)).toBeNull();
  });
});
