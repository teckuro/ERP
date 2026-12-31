import { Location } from '@angular/common';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { ContratosAnexoService } from '../../services/contratos-anexo.service';
import { DocumentosTrabajadorService } from '../../services/documentos-trabajador.service';
import {
  anexoEmitidoDePrueba,
  datosAnexoDePrueba,
  vistaAnexoDePrueba,
} from '../../testing/contrato-anexo.fixture';
import { hojaContratoDePrueba } from '../../testing/contrato-documento.fixture';
import { AnexoContainer } from './anexo-container';

describe('AnexoContainer', () => {
  const servicio = {
    buscar: vi.fn(),
    hoja: vi.fn(),
    vista: vi.fn(),
    emitir: vi.fn(),
    anular: vi.fn(),
    registrar: vi.fn(),
    guardarFirmada: vi.fn(),
  };
  const documentos = { revisarArchivo: vi.fn(), enlace: vi.fn() };
  let fixture: ComponentFixture<AnexoContainer>;
  let pantalla: AnexoContainer;
  const host = () => fixture.nativeElement as HTMLElement;
  const uno = <T extends HTMLElement>(testid: string) =>
    host().querySelector<T>(`[data-testid="${testid}"]`);
  const ver = async () => {
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
  };

  async function abrir(idAnexo?: string, soloConsulta = false) {
    const parametros = { id: '7', idContrato: '9', ...(idAnexo ? { idAnexo } : {}) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: ContratosAnexoService, useValue: servicio },
        { provide: DocumentosTrabajadorService, useValue: documentos },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(parametros), fragment: null } },
        },
      ],
    });
    fixture = TestBed.createComponent(AnexoContainer);
    pantalla = fixture.componentInstance;
    await fixture.whenStable();
    await ver();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    servicio.vista.mockResolvedValue(vistaAnexoDePrueba());
    servicio.hoja.mockResolvedValue(hojaContratoDePrueba());
    servicio.buscar.mockResolvedValue(anexoEmitidoDePrueba());
    documentos.revisarArchivo.mockResolvedValue('');
  });

  it('parte con lo que propone la base y compara lo firmado con la ficha', async () => {
    await abrir();
    expect(servicio.vista).toHaveBeenCalledWith(9, null);
    expect(uno<HTMLInputElement>('anexo-tema-sueldo')?.checked).toBe(true);
    expect(uno('anexo-cambio-sueldo')?.textContent).toMatch(/Antes\s*\$900\.000/);
    expect(uno('anexo-cambio-sueldo')?.textContent).toMatch(/En la ficha\s*\$950\.000/);
    expect(uno('anexo-cambio-cargo')).toBeNull();
    expect(uno('anexo-tema-variable')).toBeNull();
    expect(host().querySelector('#anexo-contratoFecha')).toBeNull();
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(false);
  });

  it('la ficha se abre en otra pestaña desde un ícono con nombre', async () => {
    await abrir();
    const enlace = uno<HTMLAnchorElement>('contrato-abrir-ficha');
    expect(enlace?.getAttribute('aria-label')).toBe('Abrir la ficha en otra pestaña');
    expect(enlace?.target).toBe('_blank');
    expect(enlace?.getAttribute('href')).toBe('/empleados/7');
  });

  it('un contrato firmado fuera del sistema pide su fecha', async () => {
    servicio.vista.mockResolvedValue(vistaAnexoDePrueba({ contrato: null }));
    await abrir();
    expect(host().textContent).toContain('fuera del sistema');
    expect(host().querySelector('[data-campo="contratoFecha"]')).not.toBeNull();
  });

  it('al marcar un tema aparecen sus campos y viaja con el resto', async () => {
    await abrir();
    expect(host().querySelector('#anexo-lugar')).toBeNull();
    uno('anexo-tema-lugar')?.click();
    await ver();
    expect(host().querySelector('#anexo-lugar')).not.toBeNull();
    await pantalla.actualizarVista();
    expect(servicio.vista).toHaveBeenLastCalledWith(
      9,
      datosAnexoDePrueba({ temas: ['sueldo', 'lugar'] }),
    );
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(true);
  });

  it('si la ficha no cambió, no emite y dice dónde corregirlo', async () => {
    servicio.vista.mockResolvedValue(
      vistaAnexoDePrueba({
        faltan: [{ campo: 'sueldo', en: 'ficha', texto: 'La ficha tiene el mismo sueldo' }],
      }),
    );
    await abrir();
    expect(uno('contrato-falta-fuera')?.querySelector('a')?.textContent).toContain('Ir a la ficha');
    await pantalla.emitir();
    expect(servicio.emitir).not.toHaveBeenCalled();
  });

  it('sin elegir nada, lo pide junto a los temas', async () => {
    servicio.vista.mockResolvedValue(
      vistaAnexoDePrueba({
        datos: datosAnexoDePrueba({ temas: [] }),
        faltan: [{ campo: 'temas', en: 'datos', texto: 'Elija qué cambia' }],
      }),
    );
    await abrir();
    await pantalla.emitir();
    await ver();
    expect(host().querySelector('#anexo-temas-error')?.textContent).toBe('Elija qué cambia.');
    expect(document.activeElement?.closest('#anexo-temas')).not.toBeNull();
  });

  it('al emitir pasa a los pasos y a la dirección del anexo', async () => {
    await abrir();
    servicio.emitir.mockResolvedValue(5);
    await pantalla.emitir();
    await ver();
    expect(servicio.emitir).toHaveBeenCalledWith(9, datosAnexoDePrueba());
    expect(servicio.buscar).toHaveBeenCalledWith(7, 9, 5);
    expect(host().textContent).toContain('Anexo N° 2');
    expect(TestBed.inject(Location).path()).toBe('/empleados/7/contrato/9/anexo/5');
  });

  it('si la base no deja crear otro, muestra su motivo', async () => {
    servicio.vista.mockRejectedValue(new Error('Esta persona tiene un anexo por firmar.'));
    await abrir();
    expect(host().querySelector('[role="alert"]')?.textContent).toContain('un anexo por firmar');
  });

  it('un enlace mal escrito no consulta nada', async () => {
    await abrir('x');
    expect(servicio.buscar).not.toHaveBeenCalled();
    expect(host().textContent).toContain('no corresponde a un anexo');
  });

  it('solo consulta: no crea, y el emitido lo ve sin subir ni anular', async () => {
    await abrir(undefined, true);
    expect(servicio.vista).not.toHaveBeenCalled();
    expect(host().textContent).toContain('no puede crear anexos');
    TestBed.resetTestingModule();
    await abrir('5', true);
    expect(uno('contrato-imprimir')).not.toBeNull();
    expect(uno('contrato-copia')).toBeNull();
    expect(uno('contrato-anular')).toBeNull();
  });

  it('emitido: guarda la copia, y para registrar recuerda que el contrato va primero', async () => {
    await abrir('5');
    const archivo = new File(['%PDF-1.7'], 'x.pdf');
    servicio.buscar.mockResolvedValue(anexoEmitidoDePrueba({ rutaFirmado: 'x', seFirmo: true }));
    await pantalla.guardarFirmada(archivo);
    await ver();
    expect(servicio.guardarFirmada).toHaveBeenCalledWith(anexoEmitidoDePrueba(), archivo);
    expect(host().textContent).toContain('el contrato ya registrado');
    expect(uno('contrato-anular')).toBeNull();
    uno('contrato-registrar')?.click();
    await ver();
    expect(servicio.registrar).toHaveBeenCalledWith(5, true);
  });

  it('anular pregunta antes y vuelve a la ficha', async () => {
    await abrir('5');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    uno('contrato-anular')?.click();
    await ver();
    expect(document.body.textContent).toContain('¿Anular este anexo?');
    await pantalla.anular();
    expect(servicio.anular).toHaveBeenCalledWith(5, '');
    expect(navegar).toHaveBeenCalledWith(['/empleados', 7], {
      queryParams: { pestana: 'documentos' },
    });
  });

  it('firmado no se corrige ni se anula: se crea otro anexo', async () => {
    servicio.buscar.mockResolvedValue(anexoEmitidoDePrueba({ rutaFirmado: '1/7/copia.pdf' }));
    await abrir('5');
    expect(uno('contrato-corregir')).toBeNull();
    expect(uno('contrato-anular')).toBeNull();
    uno('contrato-cambiar')?.click();
    await ver();
    expect(servicio.anular).not.toHaveBeenCalled();
    expect(servicio.vista).toHaveBeenCalledWith(9, null);
    expect(uno('anexo-emitir')).not.toBeNull();
    expect(TestBed.inject(Location).path()).toBe('/empleados/7/contrato/9/anexo');
  });

  it('corregir pregunta antes, anula y abre otro con los mismos datos', async () => {
    await abrir('5');
    uno('contrato-corregir')?.click();
    await ver();
    expect(servicio.anular).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('¿Corregir este anexo?');
    await pantalla.anular();
    await ver();
    expect(servicio.anular).toHaveBeenCalledWith(5, '');
    expect(uno('anexo-emitir')).not.toBeNull();
    expect(TestBed.inject(Location).path()).toBe('/empleados/7/contrato/9/anexo');
  });
});
