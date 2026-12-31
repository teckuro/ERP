import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { DocumentosTrabajadorRepository } from '../data-access/documentos-trabajador.repository';
import { documentoDePrueba } from '../testing/documento-trabajador.fixture';
import { DocumentosTrabajadorService } from './documentos-trabajador.service';

describe('DocumentosTrabajadorService', () => {
  const pasos: string[] = [];
  const paso = (nombre: string) => vi.fn(async (..._args: unknown[]) => void pasos.push(nombre));
  const repository = {
    subir: paso('subir'),
    registrar: paso('registrar'),
    borrarArchivo: paso('borrarArchivo'),
    eliminarRegistro: paso('eliminarRegistro'),
  };
  const empresa = vi.fn();
  let servicio: DocumentosTrabajadorService;
  const nuevo = (contenido = '%PDF-1.7', nombre = 'Contrato Ana Pérez.pdf') => ({
    archivo: new File([contenido], nombre),
    tipo: 'contrato' as const,
    detalle: '',
    venceEl: null,
  });

  beforeEach(() => {
    pasos.length = 0;
    vi.clearAllMocks();
    empresa.mockReturnValue(1);
    TestBed.configureTestingModule({
      providers: [
        { provide: DocumentosTrabajadorRepository, useValue: repository },
        { provide: EmpresaActivaService, useValue: { resolverIdEmpresaDesdeJwt: empresa } },
      ],
    });
    servicio = TestBed.inject(DocumentosTrabajadorService);
  });

  it('sube y después registra, en una ruta sin el nombre del archivo', async () => {
    const guardado = await servicio.agregar(7, nuevo());
    expect(pasos).toEqual(['subir', 'registrar']);
    const [ruta, , formato] = repository.subir.mock.calls[0];
    expect(ruta).toMatch(/^1\/7\/[0-9a-f-]{36}\.pdf$/);
    expect(formato).toBe('application/pdf');
    expect(repository.registrar.mock.calls[0][0]).toBe(ruta);
    expect(guardado.ruta).toBe(ruta);
  });

  it('si no se registra, borra el archivo y conserva el motivo', async () => {
    repository.registrar.mockRejectedValueOnce(new Error('Motivo'));
    repository.borrarArchivo.mockRejectedValueOnce(new Error('red'));
    await expect(servicio.agregar(7, nuevo())).rejects.toThrow('Motivo');
    expect(repository.borrarArchivo).toHaveBeenCalledWith(repository.subir.mock.calls[0][0]);
  });

  it('no sube lo que no es PDF, JPG ni PNG, diga lo que diga su nombre', async () => {
    await expect(servicio.agregar(7, nuevo('<html>'))).rejects.toThrow('PDF, JPG o PNG');
    expect(await servicio.revisarArchivo(nuevo('').archivo)).toContain('vacío');
    expect(pasos).toEqual([]);
  });

  it('sin empresa en la sesión no sube nada', async () => {
    empresa.mockReturnValue(null);
    await expect(servicio.agregar(7, nuevo())).rejects.toThrow('empresa');
    expect(pasos).toEqual([]);
  });

  it('elimina primero el archivo; si falla, el registro queda', async () => {
    await servicio.eliminar(documentoDePrueba());
    expect(pasos).toEqual(['borrarArchivo', 'eliminarRegistro']);
    repository.eliminarRegistro.mockClear();
    repository.borrarArchivo.mockRejectedValueOnce(new Error('red'));
    await expect(servicio.eliminar(documentoDePrueba())).rejects.toThrow('red');
    expect(repository.eliminarRegistro).not.toHaveBeenCalled();
  });
});
