import { PlanEmpresaStore } from '../../../../core/plan-empresa/plan-empresa.store';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { ContratosAnexoService } from '../../services/contratos-anexo.service';
import { ContratosDocumentoService } from '../../services/contratos-documento.service';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import { anexoEmitidoDePrueba } from '../../testing/contrato-anexo.fixture';
import { contratoEmitidoDePrueba } from '../../testing/contrato-documento.fixture';
import { documentoDePrueba } from '../../testing/documento-trabajador.fixture';
import { FichaDocumentosContainer } from './ficha-documentos-container';

describe('FichaDocumentosContainer', () => {
  const servicio = {
    listar: vi.fn(),
    historico: vi.fn(),
    enlace: vi.fn(),
    revisarArchivo: vi.fn(),
    agregar: vi.fn(),
    eliminar: vi.fn(),
  };
  const contratos = { listar: vi.fn(), hoja: vi.fn() };
  const anexos = { listar: vi.fn(), hoja: vi.fn() };
  let fixture: ComponentFixture<FichaDocumentosContainer>;
  let componente: FichaDocumentosContainer;
  const host = () => fixture.nativeElement as HTMLElement;
  const uno = (testid: string) => host().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const ver = async () => {
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
  };

  async function abrir(soloConsulta = false, idContrato: number | null = null): Promise<void> {
    TestBed.configureTestingModule({
      imports: [FichaDocumentosContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: ContratosAnexoService, useValue: anexos },
        { provide: ContratosDocumentoService, useValue: contratos },
        { provide: DocumentosTrabajadorService, useValue: servicio },
      ],
    });
    fixture = TestBed.createComponent(FichaDocumentosContainer);
    fixture.componentRef.setInput('idPersona', 7);
    fixture.componentRef.setInput('idContrato', idContrato);
    componente = fixture.componentInstance;
    await fixture.whenStable();
    await ver();
  }

  async function elegir(archivo = new File(['%PDF-1.7'], 'contrato.pdf')): Promise<void> {
    componente.abrirFormulario();
    await ver();
    const target = { files: [archivo], value: 'x' };
    await componente.elegirArchivo({ target } as unknown as Event);
    await ver();
  }

  beforeEach(() => {
    Object.values(servicio).forEach((fn) => fn.mockReset());
    servicio.listar.mockResolvedValue([documentoDePrueba()]);
    servicio.historico.mockResolvedValue([]);
    servicio.revisarArchivo.mockResolvedValue('');
    contratos.listar.mockReset().mockResolvedValue([]);
    anexos.listar.mockReset().mockResolvedValue([]);
    anexos.hoja.mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  it('sin contrato emitido ofrece crearlo; a honorarios o en solo consulta, no', async () => {
    await abrir(false, 9);
    expect(uno('contrato-crear')?.getAttribute('href')).toBe('/empleados/7/contrato/9');
    TestBed.resetTestingModule();
    await abrir(false, null);
    expect(uno('contrato-crear')).toBeNull();
    TestBed.resetTestingModule();
    await abrir(true, 9);
    expect(uno('contrato-crear')).toBeNull();
  });

  it('el contrato emitido dice cómo va y no se ofrece crear otro', async () => {
    contratos.listar.mockResolvedValue([contratoEmitidoDePrueba()]);
    await abrir(false, 9);
    expect(uno('contrato-crear')).toBeNull();
    expect(uno('contrato-emitido')?.textContent).toContain('Contrato de trabajo N° 14');
    expect(uno('contrato-emitido')?.textContent).toContain('Por firmar');
    expect(host().querySelector('[title="Guardar la copia firmada"]')).not.toBeNull();
  });

  it('el anexo se crea con el contrato ya firmado, y de a uno', async () => {
    servicio.listar.mockResolvedValue([]);
    contratos.listar.mockResolvedValue([contratoEmitidoDePrueba()]);
    await abrir(false, 9);
    expect(uno('anexo-crear')).toBeNull();

    TestBed.resetTestingModule();
    contratos.listar.mockResolvedValue([contratoEmitidoDePrueba({ rutaFirmado: 'x' })]);
    await abrir(false, 9);
    expect(uno('anexo-crear')?.getAttribute('href')).toBe('/empleados/7/contrato/9/anexo');

    TestBed.resetTestingModule();
    await abrir(true, 9);
    expect(uno('anexo-crear')).toBeNull();

    TestBed.resetTestingModule();
    anexos.listar.mockResolvedValue([anexoEmitidoDePrueba()]);
    await abrir(false, 9);
    expect(uno('anexo-crear')).toBeNull();
    expect(uno('anexo-emitido')?.textContent).toContain('Anexo N° 2');
    expect(uno('anexo-emitido')?.querySelector('a')?.getAttribute('href')).toBe(
      '/empleados/7/contrato/9/anexo/5',
    );
  });

  it('también con un contrato firmado fuera del sistema, si su copia está guardada', async () => {
    await abrir(false, 9);
    expect(uno('anexo-crear')).not.toBeNull();
    TestBed.resetTestingModule();
    servicio.listar.mockResolvedValue([]);
    await abrir(false, 9);
    expect(uno('anexo-crear')).toBeNull();
  });

  it('si los contratos no cargan, los documentos se ven y no se ofrece crear', async () => {
    contratos.listar.mockRejectedValue(new Error('Failed to fetch'));
    await abrir(false, 9);
    expect(uno('documento')).not.toBeNull();
    expect(uno('contrato-crear')).toBeNull();
    expect(host().textContent).not.toContain('Failed');
  });

  it('lista los documentos de la persona', async () => {
    await abrir();
    expect(servicio.listar).toHaveBeenCalledWith(7);
    expect(uno('documento')?.textContent).toContain('Contrato de trabajo');
    expect(uno('documento-agregar')).not.toBeNull();
  });

  it('sin documentos dice para qué sirve', async () => {
    servicio.listar.mockResolvedValue([]);
    await abrir();
    expect(host().textContent).toContain('Sin documentos guardados');
  });

  it('muestra los últimos cinco cambios y el resto a pedido', async () => {
    servicio.historico.mockResolvedValue(
      [7, 6, 5, 4, 3, 2, 1].map((id) => ({
        id,
        eliminado: id === 7,
        datos: { tipo: 'anexo' },
        fecha: '2027-01-04T15:00:00Z',
        usuario: 'Rosa Soto',
      })),
    );
    await abrir();
    const cambios = () => [...host().querySelectorAll('[data-testid="documento-cambio"]')];
    expect(cambios()).toHaveLength(5);
    expect(cambios()[0].textContent).toContain('Eliminado');
    uno('historico-todo')?.click();
    await ver();
    expect(cambios()).toHaveLength(7);
    expect(uno('historico-todo')).toBeNull();
  });

  it('si solo falla el histórico, los documentos se ven igual', async () => {
    servicio.historico.mockRejectedValueOnce(new Error('Failed to fetch'));
    await abrir();
    expect(uno('documento')).not.toBeNull();
    expect(uno('documentos-historico')?.textContent).toContain('No hay conexión');
    await componente.cargarHistorico();
    await ver();
    expect(uno('documentos-historico')).toBeNull();
  });

  it('solo consulta puede ver, no agregar ni eliminar', async () => {
    await abrir(true);
    expect(uno('documento-agregar')).toBeNull();
    expect([...host().querySelectorAll('button')].map((b) => b.title)).toEqual(['Ver documento']);
  });

  it('si no carga lo dice y deja reintentar', async () => {
    servicio.listar.mockRejectedValueOnce(new Error('Failed to fetch'));
    await abrir();
    expect(host().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión');
    await componente.cargar();
    await ver();
    expect(uno('documento')).not.toBeNull();
  });

  it('pide archivo y tipo antes de guardar', async () => {
    await abrir();
    componente.abrirFormulario();
    await componente.guardar();
    await ver();
    expect(host().textContent).toContain('Elija el archivo.');
    expect(host().textContent).toContain('Elija el tipo de documento.');
    expect(servicio.agregar).not.toHaveBeenCalled();
  });

  it('no guarda un archivo con problemas', async () => {
    await abrir();
    servicio.revisarArchivo.mockResolvedValue('El archivo pesa más de 10 MB.');
    await elegir();
    componente.tipo.set('contrato');
    await componente.guardar();
    await ver();
    expect(host().textContent).toContain('El archivo pesa más de 10 MB.');
    expect(servicio.agregar).not.toHaveBeenCalled();
  });

  it('guarda, avisa y vuelve a leer la lista', async () => {
    await abrir();
    const cambio = vi.fn();
    componente.cambio.subscribe(cambio);
    await elegir();
    componente.tipo.set('anexo');
    componente.venceEl.set('2027-03-01');
    await componente.guardar();
    await ver();
    expect(servicio.agregar).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ tipo: 'anexo', venceEl: '2027-03-01' }),
    );
    expect(host().textContent).toContain('Documento guardado.');
    expect(componente.agregando()).toBe(false);
    expect(cambio).toHaveBeenCalledOnce();
    expect(servicio.listar).toHaveBeenCalledTimes(2);
  });

  it('si falla conserva lo escrito y no repite con un doble clic', async () => {
    await abrir();
    await elegir();
    componente.tipo.set('anexo');
    componente.detalle.set('Marzo');
    let fallar!: (error: Error) => void;
    servicio.agregar.mockReturnValue(new Promise((_, rechazar) => (fallar = rechazar)));
    const primero = componente.guardar();
    await componente.guardar();
    fallar(new Error('Failed to fetch'));
    await primero;
    await ver();
    expect(servicio.agregar).toHaveBeenCalledOnce();
    expect(host().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión');
    expect(componente.detalle()).toBe('Marzo');
    expect(componente.archivo()).not.toBeNull();
  });

  it('un documento a medio agregar cuenta como cambio sin guardar', async () => {
    await abrir();
    const cambios = TestBed.inject(CambiosSinGuardarService);
    componente.abrirFormulario();
    expect(cambios.hayCambios()).toBe(false);
    componente.detalle.set('Marzo');
    expect(cambios.hayCambios()).toBe(true);
    componente.cancelar();
    expect(cambios.hayCambios()).toBe(false);
  });

  it('elimina solo después de confirmar', async () => {
    await abrir();
    host().querySelector<HTMLElement>('[title="Eliminar documento"]')?.click();
    await ver();
    expect(host().textContent).toContain('se borra para siempre');
    expect(servicio.eliminar).not.toHaveBeenCalled();
    servicio.listar.mockResolvedValue([]);
    await componente.eliminar();
    await ver();
    expect(servicio.eliminar).toHaveBeenCalledWith(documentoDePrueba());
    expect(host().textContent).toContain('Documento eliminado.');
  });

  it('abre la ventana antes de pedir el enlace, y la cierra si falla', async () => {
    await abrir();
    const ventana = { opener: {}, close: vi.fn(), location: { replace: vi.fn() } };
    vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window);
    servicio.enlace.mockResolvedValueOnce('https://x.test/a');
    await componente.ver(componente.grupos()[0].filas[0]);
    expect(ventana.opener).toBeNull();
    expect(ventana.location.replace).toHaveBeenCalledWith('https://x.test/a');

    servicio.enlace.mockRejectedValueOnce(new Error('Failed to fetch'));
    await componente.ver(componente.grupos()[0].filas[0]);
    expect(ventana.close).toHaveBeenCalledOnce();
    expect(componente.aviso()?.error).toBe(true);
  });

  it('sin documentos en el plan se guardan solo los firmados que pide la ley (PLAN-01)', async () => {
    await abrir();
    expect(componente.tipos().length).toBeGreaterThan(3);
    TestBed.inject(PlanEmpresaStore).plan.set('esencial');
    await ver();
    expect(componente.tipos().map(({ id }) => id)).toEqual(['contrato', 'anexo', 'finiquito']);
    expect(uno('documento-agregar')?.textContent).toContain('Agregar copia firmada');
    expect(uno('documento')).not.toBeNull();
  });
});
