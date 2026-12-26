import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { HaberesDescuentosService } from '../../services/haberes-descuentos.service';
import { codigoFicticio, conceptoFicticio } from '../../testing/conceptos.fixtures';
import { ConceptosRemuneracionContainer } from './conceptos-remuneracion-container';

const SIN_CODIGO = { idCatalogoLre: null, codigoLre: null, nombreLre: null };
const PRESTAMO = conceptoFicticio({
  idConcepto: 2,
  codigo: 'PRESTAMO',
  nombre: 'Préstamo',
  tipo: 'DESCUENTO',
  ...SIN_CODIGO,
});
const GRATIFICACION = conceptoFicticio({
  idConcepto: 3,
  codigo: 'GRATIFICACION',
  nombre: 'Gratificación',
  esSistema: true,
});

describe('ConceptosRemuneracionContainer', () => {
  let fixture: ComponentFixture<ConceptosRemuneracionContainer>;
  const servicio = {
    listarConceptosMantenimiento: vi.fn(),
    listarCatalogoLre: vi.fn(),
    crearConcepto: vi.fn(),
    actualizarConcepto: vi.fn(),
  };

  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };
  const confirmar = (texto: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('app-message-box button')]
      .find((b) => b.textContent?.trim() === texto)!
      .click();

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    servicio.listarConceptosMantenimiento.mockResolvedValue([
      conceptoFicticio(),
      PRESTAMO,
      GRATIFICACION,
    ]);
    servicio.listarCatalogoLre.mockResolvedValue([
      codigoFicticio(3, '2103'),
      codigoFicticio(4, '2301'),
      codigoFicticio(5, '3110'),
    ]);
  });

  afterEach(() => localStorage.clear());

  async function crear(opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [ConceptosRemuneracionContainer],
      providers: [
        provideErpPermisosStub(opciones),
        { provide: HaberesDescuentosService, useValue: servicio },
      ],
    });
    fixture = TestBed.createComponent(ConceptosRemuneracionContainer);
    fixture.detectChanges();
    await esperar();
    await esperar();
    return fixture.componentInstance;
  }

  it('desde el aviso se completa el código que falta', async () => {
    const container = await crear();
    const { aviso } = TestBed.inject(ShellPageContextService).context();
    expect(aviso?.titulo).toBe('1 concepto sin código');
    aviso?.accion?.ejecutar();
    await esperar();
    expect(container.grupo()).toBe('descuento');
    expect(el().textContent).toContain('Falta el código del libro de remuneraciones');

    boton('guardar-concepto')!.click();
    await esperar();
    expect(el().textContent).toContain('Sin él, el libro no se puede enviar.');
    expect(servicio.actualizarConcepto).not.toHaveBeenCalled();

    await container.guardar({
      grupo: 'descuento',
      nombre: 'Préstamo',
      idCatalogoLre: 5,
      imponible: true,
      tributable: true,
      segunDias: false,
      semanaCorrida: false,
      horaExtra: false,
      desde: '',
      hasta: '',
      orden: '100',
    });
    expect(servicio.actualizarConcepto).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ codigo: 'PRESTAMO', idCatalogoLre: 5, tipo: 'DESCUENTO' }),
    );
    expect(container.panel()).toBeNull();
    expect(container.avisoBreve()).toBe('Concepto actualizado');
    expect(servicio.listarConceptosMantenimiento).toHaveBeenCalledTimes(2);
  });

  it('crea uno nuevo; al elegir el código se marcan solas las casillas', async () => {
    const container = await crear();
    container.crear();
    await esperar();
    const nombre = el().querySelector<HTMLInputElement>('#concepto-nombre')!;
    nombre.value = 'Colación';
    nombre.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('#concepto-codigo')!.click();
    fixture.detectChanges();
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((opcion) => opcion.textContent?.includes('2301'))!
      .click();
    await esperar();
    boton('guardar-concepto')!.click();
    await esperar();
    expect(servicio.crearConcepto).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: 'COLACION',
        nombre: 'Colación',
        idCatalogoLre: 4,
        imponible: false,
        tributable: false,
      }),
    );
    expect(container.avisoBreve()).toBe('Concepto creado');
  });

  it('si no se puede guardar, el panel sigue abierto con el motivo', async () => {
    servicio.actualizarConcepto.mockRejectedValue(new TypeError('Failed to fetch'));
    const container = await crear();
    container.abrir(1);
    await esperar();
    boton('guardar-concepto')!.click();
    await esperar();
    expect(container.errorPanel()).toContain('conexión');
    expect(boton('guardar-concepto')!.disabled).toBe(false);
  });

  it('desactivar pide confirmación', async () => {
    const container = await crear();
    container.abrir(1);
    await esperar();
    boton('estado-concepto')!.click();
    fixture.detectChanges();
    expect(servicio.actualizarConcepto).not.toHaveBeenCalled();
    confirmar('Desactivar');
    await esperar();
    expect(servicio.actualizarConcepto).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ vigente: false, nombre: 'Comisiones' }),
    );
    expect(container.avisoBreve()).toBe('Concepto desactivado');
  });

  it('uno del sistema solo se consulta', async () => {
    const container = await crear();
    container.abrir(3);
    await esperar();
    expect(el().textContent).toContain('Lo exige la ley');
    expect(el().querySelector('app-panel-concepto .pie')).toBeNull();
  });

  it('el perfil de consulta no ve botones que escriban', async () => {
    const container = await crear({ soloConsulta: true });
    expect(el().textContent).not.toContain('Nuevo concepto');
    container.abrir(1);
    await esperar();
    expect(el().querySelector('app-panel-concepto dl')).not.toBeNull();
    expect(el().querySelector('app-panel-concepto .pie')).toBeNull();
  });

  it('muestra el error de carga y permite reintentar', async () => {
    servicio.listarConceptosMantenimiento.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const container = await crear();
    expect(container.errorCarga()).toContain('conexión');
    await container.cargar();
    expect(container.errorCarga()).toBe('');
    expect(container.conceptos()).toHaveLength(3);
  });
});
