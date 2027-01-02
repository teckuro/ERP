import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { VencimientosService, type CargaVencimientos } from '../../services/vencimientos.service';
import { VencimientosContainer } from './vencimientos-container';

function carga(datos: Partial<CargaVencimientos> = {}, licencias = 1): CargaVencimientos {
  return {
    entrada: {
      hoy: '2026-12-10',
      declaraciones: [],
      sueldos: [],
      contratos: [],
      vacaciones: [],
      licencias: Array.from({ length: licencias }, () => ({
        idLicencia: 1,
        nombre: 'Ana Prueba',
        recibidaEl: '2026-12-09',
      })),
    },
    fallos: [],
    todoFallo: false,
    ...datos,
  };
}

describe('VencimientosContainer', () => {
  let fixture: ComponentFixture<VencimientosContainer>;
  const servicio = {
    cargar: vi.fn(),
    crearRecordatorio: vi.fn(),
    marcarRecordatorio: vi.fn(),
    eliminarRecordatorio: vi.fn(),
  };
  const navigate = vi.fn();
  const query = new BehaviorSubject(convertToParamMap({}));
  const el = () => fixture.nativeElement as HTMLElement;
  const contexto = () => TestBed.inject(ShellPageContextService).context();
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    query.next(convertToParamMap({}));
    servicio.cargar.mockResolvedValue(carga());
  });

  async function crear(ajuste?: () => void, soloConsulta = true) {
    TestBed.configureTestingModule({
      imports: [VencimientosContainer],
      providers: [
        provideErpPermisosStub({ soloConsulta }),
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { queryParamMap: query } },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 'u1' }) } },
        { provide: VencimientosService, useValue: servicio },
      ],
    });
    ajuste?.();
    fixture = TestBed.createComponent(VencimientosContainer);
    fixture.detectChanges();
    await esperar();
    await esperar();
    return fixture.componentInstance;
  }

  /** La grilla con las acciones de fila; la pantalla parte en el calendario. */
  async function verLista() {
    contexto()
      .vistas!.find(({ id }) => id === 'lista')!
      .elegir();
    await esperar();
  }

  it('parte en el calendario, con los atrasos y un botón por plazo', async () => {
    await crear();
    expect(el().querySelector('app-calendario-vencimientos')).not.toBeNull();
    expect(el().querySelector('app-cinta-dias')).not.toBeNull();
    expect(contexto().mes?.etiqueta).toBeTruthy();
    const plazo = [
      ...el().querySelectorAll<HTMLButtonElement>('app-calendario-vencimientos button'),
    ].find((b) => b.textContent?.includes('Ana Prueba'))!;
    plazo.click();
    expect(navigate).toHaveBeenCalledWith(['/licencias-medicas'], {
      queryParams: { licencia: '1' },
    });
    expect(contexto().aviso?.sinFranja).toBe(true);
    await verLista();
    expect(contexto().aviso?.sinFranja).toBe(false);
    expect(contexto().mes).toBeUndefined();
    expect(el().querySelector('app-regla-dias')).not.toBeNull();
  });

  it('pide las fuentes según «ver» y resuelve desde la fila', async () => {
    await crear();
    await verLista();
    expect(servicio.cargar).toHaveBeenCalledWith(expect.any(String), {
      nomina: true,
      empleados: true,
      licencias: true,
    });
    el().querySelector<HTMLButtonElement>('[data-testid="resolver"]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/licencias-medicas'], {
      queryParams: { licencia: '1' },
    });
    expect(contexto().aviso?.accion?.label).toBe('Resolver');
    expect(contexto().aviso?.yaEnCampana).toBe(true);
  });

  it('dice qué no se pudo leer y no muestra «al día»', async () => {
    servicio.cargar.mockResolvedValue(carga({ fallos: ['contratos'] }, 0));
    await crear();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('contratos');
    expect(el().textContent).not.toContain('Todo está al día');
  });

  it('muestra el vacío cuando todo respondió', async () => {
    servicio.cargar.mockResolvedValue(carga({}, 0));
    await crear();
    expect(el().textContent).toContain('Todo está al día.');
  });

  it('si fallan todas ofrece Reintentar', async () => {
    servicio.cargar.mockResolvedValue(carga({ fallos: ['licencias'], todoFallo: true }, 0));
    await crear();
    expect(contexto().aviso).toBeUndefined();
    const reintentar = [...el().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Reintentar',
    )!;
    servicio.cargar.mockResolvedValue(carga());
    reintentar.click();
    await esperar();
    expect(el().textContent).toContain('Tramitar la licencia de Ana Prueba');
  });

  it('si no se leen los permisos muestra el error con Reintentar', async () => {
    let errorPermisos!: { set: (v: boolean) => void };
    await crear(() => {
      errorPermisos = TestBed.inject(ErpPermisosRemuneracionesService)
        .errorCarga as unknown as typeof errorPermisos;
      errorPermisos.set(true);
    });
    expect(servicio.cargar).not.toHaveBeenCalled();
    expect(el().textContent).toContain('No se pudieron leer sus permisos');
    expect(el().textContent).toContain('Reintentar');
    expect(el().textContent).not.toContain('Todo está al día');
    expect(contexto().aviso).toBeUndefined();
  });

  it('sin módulos con vencimientos no dice que está al día', async () => {
    servicio.cargar.mockResolvedValue(carga({}, 0));
    await crear(() => {
      const permisos = TestBed.inject(ErpPermisosRemuneracionesService)
        .permisosModulos as unknown as { set: (v: Record<string, unknown>) => void };
      permisos.set(
        Object.fromEntries(
          ['nominas', 'liquidaciones', 'empleados', 'licencias'].map((m) => [m, { ver: false }]),
        ),
      );
    });
    expect(el().textContent).toContain('No tiene plazos que mostrar');
    expect(el().textContent).toContain('Su perfil no incluye los módulos con vencimientos.');
    expect(el().textContent).not.toContain('Todo está al día');
    expect(contexto().aviso).toBeUndefined();
  });

  it('descarta la respuesta vieja que llega tarde', async () => {
    let soltar!: (valor: CargaVencimientos) => void;
    servicio.cargar.mockReturnValueOnce(new Promise((listo) => (soltar = listo)));
    const container = await crear();
    await container.cargar();
    soltar(carga({ fallos: ['contratos'] }, 0));
    await esperar();
    expect(container.filas()).toHaveLength(1);
    expect(container.fallos()).toEqual([]);
  });

  const conRecordatorio = () => {
    const base = carga({}, 0);
    return {
      ...base,
      entrada: {
        ...base.entrada,
        recordatorios: [
          { id: 5, titulo: 'Revisar contratos', fecha: '2027-01-05', detalle: null, listo: false },
        ],
      },
    };
  };
  const pulsar = async (testid: string) => {
    el().querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!.click();
    await esperar();
  };

  it('solo consulta: ve el recordatorio sin poder crearlo ni cambiarlo', async () => {
    servicio.cargar.mockResolvedValue(conRecordatorio());
    await crear();
    expect(contexto().primaryAction).toBeUndefined();
    await verLista();
    await pulsar('resolver');
    expect(navigate).not.toHaveBeenCalled();
    expect(el().textContent).toContain('Sin detalle');
    expect(el().querySelector('[data-testid="marcar-recordatorio"]')).toBeNull();
    expect(el().querySelector('[data-testid="eliminar-recordatorio"]')).toBeNull();
  });

  it('abre el recordatorio que viene de la campana, también si ya estaba en la pantalla', async () => {
    servicio.cargar.mockResolvedValue(conRecordatorio());
    const container = await crear();
    query.next(convertToParamMap({ recordatorio: '5' }));
    await esperar();
    expect(container.panel()).toEqual({ tipo: 'recordatorio', id: 5 });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { recordatorio: null } }),
    );
  });

  it('marca como listo y vuelve a leer', async () => {
    servicio.cargar.mockResolvedValue(conRecordatorio());
    const container = await crear(undefined, false);
    expect(contexto().primaryAction?.label).toBe('Nuevo recordatorio');
    await verLista();
    await pulsar('resolver');
    await pulsar('marcar-recordatorio');
    expect(servicio.marcarRecordatorio).toHaveBeenCalledWith(5, true);
    expect(servicio.cargar).toHaveBeenCalledTimes(2);
    expect(container.panel()).toBeNull();
  });

  it('si no se puede crear, deja el panel abierto con el motivo', async () => {
    servicio.crearRecordatorio.mockRejectedValue(new Error('Indique una fecha desde hoy.'));
    const container = await crear(undefined, false);
    container.nuevo();
    await container.crear({ titulo: 'x', fecha: '2020-01-01', detalle: '' });
    await esperar();
    expect(container.panel()).toEqual({ tipo: 'nuevo' });
    expect(el().textContent).toContain('Indique una fecha desde hoy.');
  });

  it('al crear un recordatorio vuelve al calendario y elige su día', async () => {
    servicio.crearRecordatorio.mockResolvedValue(undefined);
    servicio.cargar.mockResolvedValue(conRecordatorio());
    const container = await crear(undefined, false);
    await verLista();
    container.nuevo();
    await container.crear({ titulo: 'x', fecha: '2027-01-05', detalle: '' });
    await esperar();
    expect(container.pestana()).toBe('calendario');
    expect(container.elegido()).toBe('2027-01-05');
    expect(el().querySelector('[data-columna="dia"]')?.textContent).toContain('Revisar contratos');
  });

  it('mientras vuelve a leer deja el calendario a la vista', async () => {
    const container = await crear();
    servicio.cargar.mockReturnValue(new Promise(() => undefined));
    void container.cargar();
    await esperar();
    expect(el().querySelector('app-calendario-vencimientos')).not.toBeNull();
    expect(contexto().vistas).toHaveLength(2);
  });

  it('varias personas con lo mismo abren sus nombres, y de ahí se resuelve', async () => {
    const base = carga({}, 0);
    const licencias = ['Ana Prueba', 'Luis Prueba'].map((nombre, i) => ({
      idLicencia: i + 1,
      nombre,
      recibidaEl: '2026-12-09',
    }));
    servicio.cargar.mockResolvedValue({ ...base, entrada: { ...base.entrada, licencias } });
    await crear();
    const grupo = [
      ...el().querySelectorAll<HTMLButtonElement>('app-calendario-vencimientos button'),
    ].find((b) => b.textContent?.includes('Tramitar 2 licencias'))!;
    grupo.click();
    await esperar();
    const luis = [...el().querySelectorAll<HTMLButtonElement>('app-panel-plazos button')].find(
      (b) => b.textContent?.includes('Luis Prueba'),
    )!;
    luis.click();
    expect(navigate).toHaveBeenCalledWith(['/licencias-medicas'], {
      queryParams: { licencia: '2' },
    });
  });

  it('quien puede crear recordatorios los crea aunque falle la lectura', async () => {
    servicio.cargar.mockResolvedValue(carga({ fallos: ['licencias'], todoFallo: true }, 0));
    await crear(undefined, false);
    expect(contexto().primaryAction).toMatchObject({
      label: 'Nuevo recordatorio',
      disabled: false,
    });
  });
});
