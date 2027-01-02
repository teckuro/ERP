import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../../../core/auth/erp-permisos-remuneraciones.service';
import { CambiosMesService } from '../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../core/services/periodo-activo.service';
import { LicenciasMedicasService } from '../../licencias-medicas/services/licencias-medicas.service';
import { LreExportService } from '../../lre/services/lre-export.service';
import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { NovedadesMensualesService } from '../../nomina-mensual/novedades/services/novedades-mensuales.service';
import { NominaPeriodoService } from '../../nomina-mensual/services/nomina-periodo.service';
import { DatosEmpresaParametrosService } from '../../parametros-generales/services/datos-empresa-parametros.service';
import { crearVista } from '../../parametros-generales/testing/parametros.fixtures';
import { PreviredExportService } from '../../previred/services/previred-export.service';
import { AvanceMesService } from './avance-mes.service';
import { LiquidacionesMesService } from './liquidaciones-mes.service';

const MODULOS = ['parametros', 'movimientos', 'licencias', 'nominas', 'liquidaciones'] as const;
const exportaciones = (envio: object | null, tablaDesplegada = true) => ({
  envio,
  tablaDesplegada,
});

describe('AvanceMesService', () => {
  const parametros = { cargarEstado: vi.fn() };
  const novedades = { listarNovedadesPeriodo: vi.fn() };
  const licencias = { listar: vi.fn() };
  const nominas = { listarResumenes: vi.fn() };
  const liquidaciones = { vigente: vi.fn(), filas: vi.fn() };
  const previred = { obtenerExportaciones: vi.fn() };
  const libro = { obtenerExportaciones: vi.fn() };
  const usuario = signal({ id: 'ana' });
  const errorCarga = signal(false);
  const modulos = signal<Record<string, { ver: boolean }>>({});
  let servicio: AvanceMesService;
  let periodo: PeriodoActivoService;

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    usuario.set({ id: 'ana' });
    errorCarga.set(false);
    modulos.set(Object.fromEntries(MODULOS.map((m) => [m, { ver: true }])));
    parametros.cargarEstado.mockResolvedValue(crearVista());
    novedades.listarNovedadesPeriodo.mockResolvedValue([
      { estado: 'aprobada' },
      { estado: 'pendiente_revision' },
      { estado: 'anulada' },
    ]);
    licencias.listar.mockResolvedValue([]);
    nominas.listarResumenes.mockResolvedValue([
      crearNominaResumen({
        id: 'may',
        periodo: '2026-05',
        estado: 'liquidada',
        tipo: 'mensual',
        naturaleza: 'liquidacion_legal',
      }),
    ]);
    liquidaciones.vigente.mockResolvedValue({ idLiquidacionPeriodo: 4, version: 2 });
    liquidaciones.filas.mockResolvedValue([
      { saldada: true, estado: 'autorizar' },
      { saldada: false, estado: 'autorizar' },
      { saldada: false, estado: 'pagar' },
    ]);
    previred.obtenerExportaciones.mockResolvedValue(exportaciones({ folio: '1' }));
    libro.obtenerExportaciones.mockResolvedValue(exportaciones(null));
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: usuario } },
        {
          provide: ErpPermisosRemuneracionesService,
          useValue: {
            asegurarPermisosPerfil: () => Promise.resolve(),
            permisosModulos: modulos,
            errorCarga,
          },
        },
        { provide: DatosEmpresaParametrosService, useValue: parametros },
        { provide: NovedadesMensualesService, useValue: novedades },
        { provide: LicenciasMedicasService, useValue: licencias },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: LiquidacionesMesService, useValue: liquidaciones },
        { provide: PreviredExportService, useValue: previred },
        { provide: LreExportService, useValue: libro },
      ],
    });
    periodo = TestBed.inject(PeriodoActivoService);
    periodo.setPeriodoYm('2026-05');
    servicio = TestBed.inject(AvanceMesService);
  });

  const nota = (id: string) => servicio.avance()?.etapas.find((x) => x.id === id)?.nota;

  it('cuenta lo que falta; lo pagado con una versión anterior no se reclama', async () => {
    await servicio.asegurar();
    expect(nota('movimientos')).toBe('1 por autorizar');
    expect(nota('liquidaciones')).toBe('1 por autorizar');
    expect(nota('pagos')).toBe('Faltan 2 de 3');
    expect(nota('declaraciones')).toBe('Falta el Libro');
  });

  it('da el avance de otro mes sin tocar el del mes activo', async () => {
    await servicio.asegurar();
    nominas.listarResumenes.mockClear();
    const junio = await servicio.delMes('2026-06');
    expect(junio?.etapas.find(({ id }) => id === 'nomina')?.nota).toBe('Por crear');
    expect(novedades.listarNovedadesPeriodo).toHaveBeenLastCalledWith('2026-06');
    expect(nota('liquidaciones')).toBe('1 por autorizar');

    // El mes activo comparte la consulta que ya se hizo.
    nominas.listarResumenes.mockClear();
    expect(await servicio.delMes('2026-05')).toBe(servicio.avance());
    expect(nominas.listarResumenes).not.toHaveBeenCalled();
  });

  it('tras rectificar mira el envío del Libro de la rectificación (M20)', async () => {
    const [legal] = await nominas.listarResumenes();
    nominas.listarResumenes.mockResolvedValue([
      legal,
      {
        ...legal,
        id: 'rect',
        naturaleza: 'rectificacion',
        nominaOrigenId: 'may',
        evidenciaCalculo: { idCalculoPeriodo: 2 },
      },
    ]);
    liquidaciones.vigente.mockImplementation(({ id }: { id: string }) =>
      Promise.resolve({ idLiquidacionPeriodo: id === 'rect' ? 9 : 4, version: 1 }),
    );
    libro.obtenerExportaciones.mockImplementation((id: number) =>
      Promise.resolve(exportaciones(id === 9 ? { folio: '2' } : null)),
    );
    await servicio.asegurar();
    expect(nota('declaraciones')).not.toBe('Falta el Libro');
    expect(previred.obtenerExportaciones).toHaveBeenCalledWith(4);
  });

  it('dos pantallas a la vez comparten la consulta, y la siguiente la reusa', async () => {
    await Promise.all([servicio.asegurar(), servicio.asegurar()]);
    await servicio.asegurar();
    expect(nominas.listarResumenes).toHaveBeenCalledTimes(1);
  });

  it('vuelve a consultar si alguien guardó algo, sin borrar lo que se ve', async () => {
    await servicio.asegurar();
    TestBed.inject(CambiosMesService).avisar();
    expect(servicio.avance()).not.toBeNull();
    await servicio.asegurar();
    expect(nominas.listarResumenes).toHaveBeenCalledTimes(2);
  });

  it('no muestra lo de otro mes ni lo de otra persona', async () => {
    await servicio.asegurar();
    periodo.setPeriodoYm('2026-06');
    expect(servicio.avance()).toBeNull();
    periodo.setPeriodoYm('2026-05');
    expect(servicio.avance()).not.toBeNull();
    usuario.set({ id: 'otra' });
    expect(servicio.avance()).toBeNull();
  });

  it('descarta la respuesta de un mes que ya no es el pedido', async () => {
    const mayo = servicio.asegurar();
    periodo.setPeriodoYm('2026-06');
    await Promise.all([mayo, servicio.asegurar()]);
    expect(nota('nomina')).toBe('Por crear');
  });

  it('ir a otro mes y volver antes de que responda conserva el avance', async () => {
    await servicio.asegurar();
    periodo.setPeriodoYm('2026-06');
    const junio = servicio.asegurar();
    periodo.setPeriodoYm('2026-05');
    await Promise.all([junio, servicio.asegurar()]);
    expect(nota('nomina')).toBe('Falta cerrar');
  });

  it('si no se pudo leer el perfil no dice «Sin acceso» y lo reintenta', async () => {
    const conPermisos = modulos();
    errorCarga.set(true);
    modulos.set(Object.fromEntries(MODULOS.map((m) => [m, { ver: false }])));
    await servicio.asegurar();
    expect(nota('pagos')).toBe('Sin datos');
    errorCarga.set(false);
    modulos.set(conPermisos);
    await servicio.asegurar();
    expect(nota('pagos')).toBe('Faltan 2 de 3');
  });

  it('si una fuente falla, solo esa etapa queda sin datos y se reintenta', async () => {
    nominas.listarResumenes.mockRejectedValueOnce(new Error('red'));
    await servicio.asegurar();
    expect(nota('nomina')).toBe('Sin datos');
    expect(nota('movimientos')).toBe('1 por autorizar');
    await servicio.asegurar();
    expect(nota('nomina')).toBe('Falta cerrar');
  });

  it('sin el historial de envíos no afirma que falte declarar', async () => {
    previred.obtenerExportaciones.mockResolvedValue(exportaciones(null, false));
    await servicio.asegurar();
    expect(nota('declaraciones')).toBe('Sin datos');
  });

  it('sin «Ver» no pide la fuente y lo dice', async () => {
    modulos.update((m) => ({ ...m, liquidaciones: { ver: false }, movimientos: { ver: false } }));
    await servicio.asegurar();
    expect(liquidaciones.vigente).not.toHaveBeenCalled();
    expect(novedades.listarNovedadesPeriodo).not.toHaveBeenCalled();
    expect(nota('pagos')).toBe('Sin acceso');
    expect(nota('movimientos')).toBe('Sin acceso');
  });
});
