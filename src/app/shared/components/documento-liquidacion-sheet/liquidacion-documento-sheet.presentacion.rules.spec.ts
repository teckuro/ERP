import { describe, expect, it } from 'vitest';

import { sanitizarLiquidacionDocumentoSheetVm } from './liquidacion-documento-sheet.presentacion.rules';
import type { LiquidacionDocumentoSheetVm } from './liquidacion-documento-sheet.model';

function vmBase(parcial: Partial<LiquidacionDocumentoSheetVm> = {}): LiquidacionDocumentoSheetVm {
  return {
    periodoLabel: 'mayo 2026',
    periodoCorto: 'MAY-26',
    fechaPago: null,
    empresa: { razonSocial: 'Empresa Prueba' },
    trabajador: {
      nombre: 'Ana Pérez',
      rut: '12.345.678-9',
      sueldoBase: 0,
      diasTrabajados: 30,
      afp: 'Cuprum',
      tasaAfp: 11.44,
    },
    haberesImponibles: [
      { descripcion: 'Sueldo base', monto: 900_000 },
      { descripcion: 'Línea cero', monto: 0 },
    ],
    haberesNoImponibles: [],
    descuentosLegales: [{ descripcion: 'Previsión', monto: 100_000 }],
    descuentosVoluntarios: [],
    subtotalHaberesImponibles: 900_000,
    subtotalHaberesNoImponibles: 0,
    subtotalDescuentosLegales: 100_000,
    subtotalDescuentosVoluntarios: 0,
    totalHaberes: 900_000,
    totalDescuentos: 100_000,
    baseImponiblePrevisional: 900_000,
    baseTributable: 800_000,
    cotizacionSis: 12_000,
    cotizacionSanna: 0,
    cotizacionLey16744: 0,
    liquidoAPago: 800_000,
    liquidoEnPalabras: 'ochocientos mil pesos',
    ...parcial,
  };
}

describe('sanitizarLiquidacionDocumentoSheetVm', () => {
  it('elimina líneas con monto 0 en haberes', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(vmBase());
    expect(resultado.haberesImponibles).toHaveLength(1);
    expect(resultado.haberesImponibles[0]?.descripcion).toBe('Sueldo base');
  });

  it('mantiene subtotales Gael aunque falten no imponibles', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(vmBase());
    expect(resultado.mostrarSubtotalImponibles).toBe(true);
    expect(resultado.mostrarSubtotalNoImponibles).toBe(true);
    expect(resultado.mostrarDetalle).toBe(true);
  });

  it('informa los aportes del empleador solo cuando existen', () => {
    const conSis = sanitizarLiquidacionDocumentoSheetVm(vmBase());
    expect(conSis.mostrarAportesEmpleador).toBe(true);
    expect(conSis.aporteSis).toBe(12_000);
    expect(conSis.totalAportesEmpleador).toBe(12_000);

    const sinAportes = sanitizarLiquidacionDocumentoSheetVm(vmBase({ cotizacionSis: 0 }));
    expect(sinAportes.mostrarAportesEmpleador).toBe(false);
  });

  it('prepara textos del encabezado formal', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(vmBase({ fechaPago: '2026-05-29' }));
    expect(resultado.periodoTitulo).toBe('Mayo 2026');
    expect(resultado.textoLiquidoEnPalabras).toBe('Ochocientos mil pesos');
    expect(resultado.valorFechaPago).toBe('29-05-2026');
    expect(resultado.valorTextoCopyright).toBe('');
  });

  it('escribe las fechas del contrato como dd-mm-aaaa', () => {
    const base = vmBase();
    const { trabajador } = sanitizarLiquidacionDocumentoSheetVm({
      ...base,
      trabajador: { ...base.trabajador, fechaIngreso: '2024-03-01', fechaTermino: '2026-08-31' },
    });
    expect(trabajador.fechaIngreso).toBe('01-03-2024');
    expect(trabajador.fechaTermino).toBe('31-08-2026');
  });

  it('arma texto AFP con tasa', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(vmBase());
    expect(resultado.textoAfpDetalle).toBe('Cuprum (11,44%)');
    expect(resultado.valorDiasTrabajados).toBe('30');
  });

  it('muestra caja de líquido y totales en columnas', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(vmBase());
    expect(resultado.mostrarCajaLiquido).toBe(true);
    expect(resultado.mostrarLiquidoEnDescuentos).toBe(true);
    expect(resultado.mostrarBonificacionesVacias).toBe(true);
    expect(resultado.valorTextoLegal).toContain('Recibí a plena conformidad');
  });

  it('suma otros descuentos desde voluntarios si no vienen en cierre', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(
      vmBase({
        descuentosVoluntarios: [{ descripcion: 'Anticipo', monto: 50_000 }],
        subtotalDescuentosVoluntarios: 50_000,
        totalDescuentos: 150_000,
      }),
    );
    expect(resultado.montoOtrosDescuentos).toBe(50_000);
    expect(resultado.mostrarBonificacionesVacias).toBe(true);
  });

  it('separa autorizado por quien autorizó y firma del empleador', () => {
    const resultado = sanitizarLiquidacionDocumentoSheetVm(
      vmBase({
        empresa: {
          razonSocial: 'Empresa Prueba',
          nombreFirmaEmpleador: 'Juan Pérez',
        },
        cierre: {
          autorizadoPor: 'María González Rojas',
        },
      }),
    );
    expect(resultado.valorAutorizadoPor).toBe('María González Rojas');
    expect(resultado.valorFirmaEmpleador).toBe('Juan Pérez');
  });
});

describe('aportes de la reforma previsional en la liquidación', () => {
  it('los suma al total de aportes y omite los que van en cero', () => {
    const vm = sanitizarLiquidacionDocumentoSheetVm(
      vmBase({
        cotizacionSis: 100,
        cotizacionSanna: 0,
        cotizacionLey16744: 0,
        cotizacionRentabilidadProtegida: 90,
        cotizacionExpectativaVida: 72,
        cotizacionCuentaIndividualEmpleador: 0,
        cotizacionTrabajoPesadoEmpleador: 20,
      }),
    );
    expect(vm.aporteRentabilidadProtegida).toBe(90);
    expect(vm.aporteExpectativaVida).toBe(72);
    expect(vm.aporteCuentaIndividual).toBeNull();
    expect(vm.aporteTrabajoPesado).toBe(20);
    expect(vm.totalAportesEmpleador).toBe(282);
  });
});
