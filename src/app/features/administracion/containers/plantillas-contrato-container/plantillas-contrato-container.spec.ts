import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import type { PlantillaContrato } from '../../models/plantilla-contrato.model';
import { PlantillasContratoService } from '../../services/plantillas-contrato.service';
import { PlantillasContratoContainer } from './plantillas-contrato-container';

const plantilla = (datos: Partial<PlantillaContrato> = {}): PlantillaContrato => ({
  tipo: 'INDEFINIDO',
  version: 2,
  revisadaEl: null,
  revisadaPor: null,
  clausulas: [
    { clave: 'a', titulo: 'Funciones', texto: 'Como [Cargo].', cuando: 'siempre' },
    { clave: 'b', titulo: 'Reserva', texto: 'Mantendrá reserva.', cuando: 'opcional' },
  ],
  marcas: ['Cargo'],
  exigidas: [{ marca: 'Cargo', cuando: 'siempre' }],
  ...datos,
});

describe('PlantillasContratoContainer', () => {
  const servicio = {
    listar: vi.fn(),
    guardar: vi.fn(),
    marcarRevisada: vi.fn(),
    exigirRevision: vi.fn(),
  };
  let fixture: ComponentFixture<PlantillasContratoContainer>;
  let pantalla: PlantillasContratoContainer;
  const host = () => fixture.nativeElement as HTMLElement;
  const uno = (testid: string) => host().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const titulos = () => pantalla.filas().map(({ titulo }) => titulo);
  const ver = async () => {
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
  };

  const boton = (nombre: string) =>
    host().querySelector<HTMLButtonElement>(`[aria-label="${nombre}"]`);

  /** jsdom no desplaza la página. */
  const espiarDesplazamiento = () => {
    const llegar = vi.fn();
    HTMLElement.prototype.scrollIntoView = llegar;
    return llegar;
  };

  async function abrir(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [{ provide: PlantillasContratoService, useValue: servicio }],
    });
    fixture = TestBed.createComponent(PlantillasContratoContainer);
    pantalla = fixture.componentInstance;
    await fixture.whenStable();
    await ver();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    servicio.listar.mockResolvedValue({
      exigirRevision: false,
      plantillas: [
        plantilla(),
        plantilla({ tipo: 'PLAZO_FIJO', revisadaEl: '2026-12-22', revisadaPor: 'Laura Pinto' }),
      ],
    });
  });

  it('muestra los textos y cuál está revisada', async () => {
    await abrir();
    expect(uno('plantilla-INDEFINIDO')?.textContent).toContain('Sin revisar');
    expect(uno('plantilla-PLAZO_FIJO')?.textContent).toContain('Revisada el 22-12-2026');
    expect(host().querySelectorAll('[data-testid="clausula"]')).toHaveLength(2);
    expect(uno('plantilla-guardar')).toBeNull();
  });

  it('si no carga, lo dice y se puede reintentar', async () => {
    servicio.listar.mockRejectedValueOnce(new Error('Failed to fetch'));
    await abrir();
    expect(host().textContent).toContain('Reintentar');
    expect(host().textContent).not.toContain('Failed');
  });

  it('ordena y guarda todo junto con la plantilla que se leyó', async () => {
    await abrir();
    pantalla.mover('b', -1);
    await ver();
    expect(titulos()).toEqual(['Reserva', 'Funciones']);
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(true);
    // Con cambios no se puede dar por revisada.
    expect(uno('plantilla-revisar')).toBeNull();
    uno('plantilla-guardar')?.click();
    await ver();
    const [leida, clausulas] = servicio.guardar.mock.calls[0];
    expect(leida.version).toBe(2);
    expect(clausulas.map(({ clave }: { clave: string }) => clave)).toEqual(['b', 'a']);
    expect(servicio.listar).toHaveBeenCalledTimes(2);
    expect(host().textContent).toContain('Plantilla guardada');
  });

  it('volver al orden de antes no cuenta como cambio', async () => {
    await abrir();
    pantalla.mover('b', -1);
    pantalla.mover('b', 1);
    expect(pantalla.modificada()).toBe(false);
  });

  it('un dato que no existe no se guarda y abre su cláusula', async () => {
    await abrir();
    pantalla.escribir('a', { texto: 'Como [Puesto].' });
    await pantalla.guardar();
    await ver();
    expect(servicio.guardar).not.toHaveBeenCalled();
    expect(pantalla.editando()).toBe('a');
    expect(uno('editor-clausula')?.textContent).toContain('[Puesto] no existe');
  });

  it('si la base no la acepta, lo escrito queda con el motivo', async () => {
    await abrir();
    pantalla.escribir('a', { texto: 'Como [Cargo], otra cosa.' });
    servicio.guardar.mockRejectedValue(new Error('Otra persona cambió esta plantilla.'));
    await pantalla.guardar();
    await ver();
    expect(host().textContent).toContain('Otra persona cambió esta plantilla.');
    expect(pantalla.modificada()).toBe(true);
  });

  it('sin un dato que pide la ley, dice cuál falta y no guarda', async () => {
    await abrir();
    expect(uno('plantilla-faltan')).toBeNull();
    pantalla.escribir('a', { texto: 'Sin el cargo.' });
    await pantalla.guardar();
    await ver();
    expect(uno('plantilla-faltan')?.textContent).toContain('Cargo');
    expect(servicio.guardar).not.toHaveBeenCalled();
    expect(host().textContent).toContain('Para guardar falta poner: Cargo.');
  });

  it('con datos de ejemplo se lee como un contrato', async () => {
    await abrir();
    expect(uno('clausula')?.textContent).toContain('PRIMERO: Funciones');
    expect(uno('clausula')?.textContent).toContain('[Cargo]');
    uno('plantilla-ejemplo')?.click();
    await ver();
    expect(uno('clausula')?.textContent).toContain('Ejecutiva de Ventas');
    expect(pantalla.modificada()).toBe(false);
  });

  it('un contrato pegado reemplaza el borrador y se puede descartar', async () => {
    await abrir();
    uno('plantilla-pegar')?.click();
    await ver();
    const texto = host().querySelector<HTMLTextAreaElement>('#pegar-texto')!;
    const boton = () => host().querySelector<HTMLButtonElement>('app-pegar-contrato [type=submit]');
    const escribir = async (valor: string) => {
      texto.value = valor;
      texto.dispatchEvent(new Event('input'));
      await ver();
      boton()?.click();
      await ver();
    };
    await escribir('Sin numerar.');
    expect(host().textContent).toContain('No se encontraron cláusulas');
    expect(pantalla.modificada()).toBe(false);
    texto.value = 'PRIMERO: Jornada. De 42 horas.\nSEGUNDO: Pago. El día 5.';
    texto.dispatchEvent(new Event('input'));
    await ver();
    expect(host().textContent).toContain('2 cláusulas encontradas');
    await escribir('PRIMERO: Jornada. De 42 horas.\nSEGUNDO: Pago. El día 5.');
    expect(titulos()).toEqual(['Jornada', 'Pago']);
    expect(uno('plantilla-faltan')?.textContent).toContain('Cargo');
    uno('plantilla-descartar')?.click();
    await ver();
    expect(titulos()).toEqual(['Funciones', 'Reserva']);
  });

  it('agrega una cláusula propia y la quita', async () => {
    await abrir();
    const llegar = espiarDesplazamiento();
    uno('clausula-agregar')?.click();
    await ver();
    expect(uno('editor-clausula')).not.toBeNull();
    expect(document.activeElement?.id).toBe('clausula-titulo');
    expect(llegar).toHaveBeenCalledWith({ block: 'start' });
    expect(titulos()).toEqual(['Funciones', 'Reserva', 'Cláusula nueva']);
    boton('Quitar Cláusula nueva')?.click();
    await ver();
    expect(pantalla.modificada()).toBe(false);
    expect(uno('clausula-deshacer')).toBeNull();
  });

  it('agrega una cláusula debajo de otra, y si queda en blanco no se agrega', async () => {
    await abrir();
    boton('Agregar una cláusula debajo de Funciones')?.click();
    await ver();
    expect(titulos()).toEqual(['Funciones', 'Cláusula nueva', 'Reserva']);
    uno('clausula-listo')?.click();
    await ver();
    expect(titulos()).toEqual(['Funciones', 'Reserva']);
    expect(pantalla.modificada()).toBe(false);
  });

  it('se quita desde la fila, sin abrir la cláusula ni cerrar la que se edita, y se puede deshacer', async () => {
    await abrir();
    pantalla.alternarEditor('a');
    await ver();
    expect(document.activeElement?.id).toBe('clausula-texto');
    boton('Quitar Reserva')?.click();
    await ver();
    expect(pantalla.editando()).toBe('a');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Editar Funciones');
    expect(titulos()).toEqual(['Funciones']);
    expect(host().textContent).toContain('Quitó «Reserva»');
    uno('clausula-deshacer')?.click();
    await ver();
    expect(titulos()).toEqual(['Funciones', 'Reserva']);
    expect(pantalla.modificada()).toBe(false);
  });

  it('la matriz muestra lo que cambió y deja cada cláusula como estaba', async () => {
    await abrir();
    pantalla.escribir('a', { texto: 'Otro texto.' });
    boton('Quitar Reserva')?.click();
    await ver();
    expect(uno('plantilla-cambios')?.textContent).toContain('Ver 2 cambios');
    uno('plantilla-cambios')?.click();
    await ver();
    expect(uno('matriz-cambios')?.textContent).toContain('Se quitó');
    boton('Dejar como estaba: Reserva')?.click();
    await ver();
    expect(titulos()).toEqual(['Funciones', 'Reserva']);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Dejar como estaba: Funciones');
    boton('Dejar como estaba: Funciones')?.click();
    await ver();
    expect(uno('matriz-cambios')).toBeNull();
    expect(pantalla.modificada()).toBe(false);
  });

  it('al mover, el foco sigue en la cláusula aunque llegue al borde', async () => {
    await abrir();
    boton('Subir Reserva')?.click();
    await ver();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Bajar Reserva');
  });

  it('al guardar sin título, el foco y el motivo van a ese campo', async () => {
    await abrir();
    pantalla.agregar('a');
    pantalla.escribir('propia-1', { texto: 'Algo.' });
    await pantalla.guardar();
    await ver();
    expect(document.activeElement?.id).toBe('clausula-titulo');
    expect(host().querySelector('#clausula-problema-titulo')?.textContent).toBe(
      'Escriba el título.',
    );
    expect(host().querySelector('#clausula-problema-texto')?.textContent).toBe('');
    expect(servicio.guardar).not.toHaveBeenCalled();
  });

  it('inserta un dato en el lugar del cursor', async () => {
    await abrir();
    pantalla.editando.set('b');
    await ver();
    const texto = host().querySelector<HTMLTextAreaElement>('#clausula-texto')!;
    texto.setSelectionRange(0, 0);
    host().querySelector<HTMLButtonElement>('.insertar button')?.click();
    expect(pantalla.filas()[1].clausula.texto).toBe('[Cargo]Mantendrá reserva.');
  });

  it('al cambiar de plantilla con cambios, pregunta', async () => {
    await abrir();
    pantalla.mover('b', -1);
    pantalla.elegirTipo('PLAZO_FIJO');
    expect(pantalla.tipo()).toBe('INDEFINIDO');
    TestBed.inject(CambiosSinGuardarService).descartar();
    expect(pantalla.tipo()).toBe('PLAZO_FIJO');
    expect(pantalla.modificada()).toBe(false);
  });

  it('para darla por revisada pide quién la revisó', async () => {
    await abrir();
    pantalla.abrirRevision();
    await pantalla.guardarRevision();
    await ver();
    expect(servicio.marcarRevisada).not.toHaveBeenCalled();
    expect(host().textContent).toContain('Escriba el nombre de quien la revisó.');
    pantalla.revisor.set('Laura Pinto');
    await pantalla.guardarRevision();
    expect(servicio.marcarRevisada).toHaveBeenCalledWith(plantilla(), 'Laura Pinto');
  });

  it('exigir la revisión se guarda al marcarla y no toca lo escrito', async () => {
    await abrir();
    pantalla.mover('b', -1);
    uno('plantilla-exigir')?.click();
    await ver();
    expect(servicio.exigirRevision).toHaveBeenCalledWith(true);
    expect(pantalla.modificada()).toBe(true);
  });

  it('si no se pudo cambiar, la casilla vuelve a como estaba', async () => {
    await abrir();
    servicio.exigirRevision.mockRejectedValue(new Error('Failed to fetch'));
    const casilla = uno('plantilla-exigir') as HTMLInputElement;
    casilla.click();
    await ver();
    expect(casilla.checked).toBe(false);
  });

  it('en el plan Esencial el texto se lee y se revisa, pero no se cambia (PLAN-01)', async () => {
    await abrir();
    expect(uno('plantilla-pegar')).not.toBeNull();
    TestBed.inject(PlanEmpresaStore).plan.set('esencial');
    await ver();
    expect(uno('plantilla-pegar')).toBeNull();
    expect(uno('clausula-agregar')).toBeNull();
    expect(host().querySelector('[data-editar]')).toBeNull();
    expect(uno('plantilla-revisar')).not.toBeNull();
    expect(uno('plantilla-exigir')).not.toBeNull();
  });
});
