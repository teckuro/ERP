import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import type { VistaContrato } from '../../models/contrato-documento.model';
import { ContratosDocumentoService } from '../../services/contratos-documento.service';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import {
  contratoEmitidoDePrueba,
  datosContratoDePrueba,
  hojaContratoDePrueba,
  vistaContratoDePrueba,
} from '../../testing/contrato-documento.fixture';
import { ContratoContainer } from './contrato-container';

describe('ContratoContainer', () => {
  const servicio = {
    delContrato: vi.fn(),
    hoja: vi.fn(),
    vista: vi.fn(),
    emitir: vi.fn(),
    anular: vi.fn(),
    guardarFirmada: vi.fn(),
  };
  const documentos = { revisarArchivo: vi.fn(), enlace: vi.fn() };
  let fixture: ComponentFixture<ContratoContainer>;
  let pantalla: ContratoContainer;
  const host = () => fixture.nativeElement as HTMLElement;
  const uno = (testid: string) => host().querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  const ver = async () => {
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
  };

  async function abrir(soloConsulta = false, parametros = { id: '7', idContrato: '9' }) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: ContratosDocumentoService, useValue: servicio },
        { provide: DocumentosTrabajadorService, useValue: documentos },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(parametros), fragment: null } },
        },
      ],
    });
    fixture = TestBed.createComponent(ContratoContainer);
    pantalla = fixture.componentInstance;
    await fixture.whenStable();
    await ver();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    servicio.delContrato.mockResolvedValue(null);
    servicio.vista.mockResolvedValue(vistaContratoDePrueba());
    servicio.hoja.mockResolvedValue(hojaContratoDePrueba());
    documentos.revisarArchivo.mockResolvedValue('');
  });
  afterEach(() => vi.useRealTimers());

  it('sin contrato emitido abre el formulario con lo que propone la base', async () => {
    await abrir();
    expect(servicio.vista).toHaveBeenCalledWith(9, null);
    expect(host().querySelector<HTMLTextAreaElement>('#contrato-funciones')?.value).toBe(
      'Atender clientes',
    );
    expect(uno('contrato-hoja')?.textContent).toContain('[Funciones]');
    expect(uno('contrato-hoja')?.textContent).toContain('PRIMERO.');
    expect(uno('contrato-horas')?.textContent).toContain('42 horas');
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(false);
  });

  it('lo que solo va si corresponde viaja a la base con el resto', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await abrir();
    const zona = host().querySelector<HTMLTextAreaElement>('#contrato-zona')!;
    zona.value = 'Región Metropolitana';
    zona.dispatchEvent(new Event('input'));
    const documentos = host().querySelector<HTMLSelectElement>('#contrato-documentos')!;
    expect(documentos.value).toBe('protocolo');
    documentos.value = 'reglamento';
    documentos.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(servicio.vista).toHaveBeenLastCalledWith(
      9,
      datosContratoDePrueba({ zona: 'Región Metropolitana', documentos: 'reglamento' }),
    );
  });

  it('solo consulta no crea: no pide la vista previa', async () => {
    await abrir(true);
    expect(servicio.vista).not.toHaveBeenCalled();
    expect(host().textContent).toContain('todavía no tiene un contrato emitido');
  });

  it('un enlace mal escrito no consulta nada', async () => {
    await abrir(false, { id: 'x', idContrato: '9' });
    expect(servicio.delContrato).not.toHaveBeenCalled();
    expect(host().textContent).toContain('El enlace no corresponde');
  });

  it('si no carga, lo dice sin texto técnico y se puede reintentar', async () => {
    servicio.vista.mockRejectedValueOnce(new Error('Failed to fetch'));
    await abrir();
    expect(host().textContent).not.toContain('Failed to fetch');
    await pantalla.cargar();
    await ver();
    expect(uno('contrato-emitir')).not.toBeNull();
  });

  it('al escribir espera, pide la vista una vez y avisa que hay algo sin guardar', async () => {
    await abrir();
    vi.useFakeTimers();
    servicio.vista.mockClear();
    pantalla.escribir(datosContratoDePrueba({ funciones: 'A' }));
    vi.advanceTimersByTime(300);
    const datos = datosContratoDePrueba({ funciones: 'Ab' });
    pantalla.escribir(datos);
    vi.advanceTimersByTime(400);
    expect(servicio.vista).toHaveBeenCalledOnce();
    expect(servicio.vista).toHaveBeenCalledWith(9, datos);
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(true);
  });

  it('descarta la vista previa que llega tarde', async () => {
    await abrir();
    let tarde: (vista: VistaContrato) => void = () => undefined;
    servicio.vista
      .mockReturnValueOnce(new Promise((resolver) => (tarde = resolver)))
      .mockResolvedValueOnce(vistaContratoDePrueba({ horas: '40' }));
    const primera = pantalla.actualizarVista();
    expect(await pantalla.actualizarVista()).toBe(true);
    tarde(vistaContratoDePrueba({ horas: '10' }));
    expect(await primera).toBe(false);
    expect(pantalla.vista()?.horas).toBe('40');
  });

  it('con datos que faltan no emite: marca cada campo y resume', async () => {
    servicio.vista.mockResolvedValue(
      vistaContratoDePrueba({
        faltan: [
          { campo: 'funciones', en: 'datos', texto: 'Describa las funciones' },
          { campo: 'diaPago', en: 'datos', texto: 'Elija el día de pago' },
          { campo: 'representante', en: 'empresa', texto: 'Falta el representante legal' },
        ],
      }),
    );
    await abrir();
    // Antes de intentarlo solo se avisa lo que se corrige en otra pantalla.
    expect(uno('contrato-errores')).toBeNull();
    expect(uno('contrato-falta-fuera')?.textContent).toContain('representante legal');
    await pantalla.emitir();
    await ver();
    expect(servicio.emitir).not.toHaveBeenCalled();
    expect(uno('contrato-errores')?.textContent).toContain('Faltan 2 datos');
    expect(host().querySelector('#contrato-funciones')?.getAttribute('aria-invalid')).toBe('true');
    expect(host().querySelector('#contrato-funciones-error')?.textContent).toBe(
      'Describa las funciones.',
    );
  });

  it('emite lo que se está viendo y pasa a los tres pasos', async () => {
    await abrir();
    const datos = datosContratoDePrueba({ funciones: 'Vender' });
    pantalla.escribir(datos);
    servicio.delContrato.mockResolvedValue(contratoEmitidoDePrueba());
    await pantalla.emitir();
    await ver();
    expect(servicio.emitir).toHaveBeenCalledWith(9, datos);
    expect(host().textContent).toContain('Contrato N° 14');
    expect(host().textContent).toContain('De Ana Prueba.');
    expect(uno('contrato-imprimir')).not.toBeNull();
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(false);
  });

  it('si la vista previa falla no emite, y lo escrito queda', async () => {
    await abrir();
    pantalla.escribir(datosContratoDePrueba({ funciones: 'Vender' }));
    servicio.vista.mockRejectedValue(new Error('Failed to fetch'));
    await pantalla.emitir();
    await ver();
    expect(servicio.emitir).not.toHaveBeenCalled();
    expect(pantalla.errorAccion()).toBeTruthy();
    expect(pantalla.errorAccion()).not.toContain('Failed');
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(true);
  });

  it('si la base rechaza la emisión muestra su motivo', async () => {
    await abrir();
    servicio.emitir.mockRejectedValue(new Error('Esta persona ya tiene un contrato emitido.'));
    await pantalla.emitir();
    await ver();
    expect(host().textContent).toContain('ya tiene un contrato emitido');
    expect(uno('contrato-emitir')).not.toBeNull();
  });

  it('desde el documento lleva al campo que lo escribe', async () => {
    await abrir();
    pantalla.parte.set('hoja');
    host().querySelector<HTMLElement>('[data-dato="diaPago"]')?.click();
    await ver();
    expect(pantalla.parte()).toBe('datos');
    expect(document.activeElement?.id).toBe('contrato-diaPago');
  });

  it('un día va en un solo horario', async () => {
    await abrir();
    uno('contrato-otro-horario')?.click();
    await ver();
    const viernes = () =>
      [...host().querySelectorAll<HTMLInputElement>('[aria-label="Viernes"]')].map(
        ({ checked }) => checked,
      );
    host().querySelectorAll<HTMLInputElement>('[aria-label="Viernes"]')[1].click();
    await ver();
    expect(viernes()).toEqual([false, true]);
  });

  describe('ya emitido', () => {
    beforeEach(() => servicio.delContrato.mockResolvedValue(contratoEmitidoDePrueba()));

    it('muestra el texto guardado, sin campos', async () => {
      await abrir();
      expect(servicio.vista).not.toHaveBeenCalled();
      expect(servicio.hoja).toHaveBeenCalledWith(3);
      expect(host().querySelector('[data-dato]')).toBeNull();
      expect(uno('contrato-copia')).not.toBeNull();
    });

    it('solo consulta lo ve e imprime, sin subir ni anular', async () => {
      await abrir(true);
      expect(uno('contrato-imprimir')).not.toBeNull();
      expect(uno('contrato-copia')).toBeNull();
      expect(uno('contrato-anular')).toBeNull();
    });

    it('guarda la copia firmada y queda firmado, sin anular', async () => {
      await abrir();
      const archivo = new File(['%PDF-1.7'], 'x.pdf');
      servicio.delContrato.mockResolvedValue(contratoEmitidoDePrueba({ rutaFirmado: 'x' }));
      await pantalla.guardarFirmada(archivo);
      await ver();
      expect(servicio.guardarFirmada).toHaveBeenCalledWith(contratoEmitidoDePrueba(), archivo);
      expect(uno('contrato-ver-firmado')).not.toBeNull();
      expect(uno('contrato-anular')).toBeNull();
    });

    it('un archivo que no sirve no se sube', async () => {
      await abrir();
      documentos.revisarArchivo.mockResolvedValue('Elija un PDF, JPG o PNG.');
      await pantalla.guardarFirmada(new File(['x'], 'x.txt'));
      await ver();
      expect(servicio.guardarFirmada).not.toHaveBeenCalled();
      expect(host().textContent).toContain('Elija un PDF, JPG o PNG.');
    });

    it('anular pregunta antes y vuelve al formulario', async () => {
      await abrir();
      uno('contrato-anular')?.click();
      await ver();
      expect(servicio.anular).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain('¿Anular este contrato?');
      servicio.delContrato.mockResolvedValue(null);
      await pantalla.anular();
      await ver();
      expect(servicio.anular).toHaveBeenCalledWith(3);
      expect(uno('contrato-emitir')).not.toBeNull();
    });
  });
});
