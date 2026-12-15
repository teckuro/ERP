import { describe, expect, it } from 'vitest';

import {
  buildParametrosConfirmarAbandonarEdicionDialog,
  buildParametrosDecisionConfigClienteDialog,
  buildParametrosErrorCargaDialog,
  buildParametrosErrorClienteConfigDialog,
  buildParametrosExitoClienteConfigDialog,
  buildParametrosFormularioInvalidoDialog,
  buildParametrosReconciliacionDiferenciasDialog,
  buildParametrosSinOficialesPeriodoDialog,
  detalleDiferenciasOficialesCliente,
  etiquetaCampoParametro,
} from './parametros-dialog.rules';

describe('parametros-dialog.rules', () => {
  it('describe origen de configuración cliente desde referencia con periodo formateado', () => {
    expect(buildParametrosExitoClienteConfigDialog('2026-05', 'referencia', '2026-04').detail).toBe(
      'Base utilizada: referencia de Abril 2026.',
    );
  });

  it('la última configuración es el botón principal y crear desde cero queda como alternativa', () => {
    const dialog = buildParametrosDecisionConfigClienteDialog('2026-05', [
      { label: 'Usar oficiales', action: 'usar-oficiales' },
      { label: 'Usar última configuración', action: 'usar-ultima-config' },
    ]);

    expect(dialog.primaryLabel).toBe('Usar última configuración');
    expect(dialog.primaryAction).toBe('usar-ultima-config');
    expect(dialog.secondaryAction).toBe('usar-oficiales');
    expect(dialog.tertiaryAction).toBe('crear-desde-cero');
    expect(dialog.fourthAction).toBeUndefined();
  });

  it('sin configuración anterior, crear desde cero es el botón principal', () => {
    const dialog = buildParametrosDecisionConfigClienteDialog('2026-05', [
      { label: 'Usar oficiales', action: 'usar-oficiales' },
    ]);

    expect(dialog.primaryLabel).toBe('Crear desde cero');
    expect(dialog.primaryAction).toBe('crear-desde-cero');
    expect(dialog.secondaryAction).toBe('usar-oficiales');
    expect(dialog.tertiaryAction).toBeUndefined();
  });

  it('un error ya traducido se muestra tal cual, sin código técnico', () => {
    const permiso = buildParametrosErrorClienteConfigDialog(
      'No tiene permisos para consultar o guardar los parámetros.',
    );
    expect(permiso.message).toBe('No tiene permisos para consultar o guardar los parámetros.');
    expect(permiso.detail).toBeUndefined();
    expect(JSON.stringify(permiso)).not.toContain('Código técnico');
  });

  it('un error técnico de la base no llega al usuario', () => {
    const tecnico = buildParametrosErrorCargaDialog('permission denied for table parametros_generales_cliente (42501)', '2026-05');
    expect(tecnico.message).toContain('No se pudieron cargar los parámetros de Mayo 2026');
    expect(JSON.stringify(tecnico)).not.toContain('42501');
    expect(tecnico.primaryLabel).toBe('Cerrar');
  });

  it('expone acciones de reconciliación sin mutar datos', () => {
    expect(
      buildParametrosReconciliacionDiferenciasDialog('2026-05', [{ campo: 'uf', oficial: 38000, cliente: 40000 }]),
    ).toMatchObject({
      kind: 'reconciliacion-diferencias',
      title: 'Diferencias con los datos oficiales',
      message: expect.stringContaining('No se actualizará nada automáticamente'),
      detail: expect.stringContaining('UF'),
      secondaryAction: 'actualizar-con-oficiales',
      tertiaryAction: 'revisar-despues',
    });
  });

  it('detalle de diferencias usa etiqueta RRHH para tope AFP en UF', () => {
    const detalle = detalleDiferenciasOficialesCliente('2026-05', [
      { campo: 'topeAfpUf', oficial: 87.8, cliente: 99 },
    ]);

    expect(detalle).toContain('Tope AFP (UF)');
    expect(detalle).not.toContain('topeAfpUf');
  });

  it('detalle advierte desviacion extrema respecto al valor oficial', () => {
    const detalle = detalleDiferenciasOficialesCliente('2026-05', [
      { campo: 'uf', oficial: 38000, cliente: 6_000_000 },
    ]);

    expect(detalle).toContain('El valor guardado se aparta mucho del oficial del mes');
    expect(detalle).toContain('UF');
  });

  it('detalle indica comparacion con referencia de otro periodo formateado', () => {
    const detalle = detalleDiferenciasOficialesCliente(
      '2026-05',
      [{ campo: 'uf', oficial: 38000, cliente: 40000 }],
      { periodoReferenciaOficial: '2026-04' },
    );

    expect(detalle).toContain('Comparación con referencia del período Abril 2026');
  });

  it('form inválido lista campos pendientes cuando se le pasan', () => {
    const dialog = buildParametrosFormularioInvalidoDialog(['UF', 'UTM']);
    expect(dialog.detail).toBe('Campos por corregir: UF, UTM.');
  });

  it('form inválido sin lista muestra mensaje genérico', () => {
    const dialog = buildParametrosFormularioInvalidoDialog();
    expect(dialog.detail).toContain('campos obligatorios');
  });

  it('error de carga no muestra el código técnico y conserva el período', () => {
    const dialog = buildParametrosErrorCargaDialog('PGRST116: violates RLS policy', '2026-05');
    expect(JSON.stringify(dialog)).not.toContain('PGRST116');
    expect(dialog.detail).toBe('Período seleccionado: Mayo 2026.');
  });

  it('confirmar abandono de edición ofrece descartar o seguir editando', () => {
    const dialog = buildParametrosConfirmarAbandonarEdicionDialog();
    expect(dialog).toMatchObject({
      kind: 'confirmar-abandonar-edicion',
      variant: 'confirm',
      title: 'Cambios sin guardar',
      primaryLabel: 'Descartar y cambiar',
      secondaryLabel: 'Seguir editando',
    });
  });

  it('confirmar abandono al cancelar no habla de cambiar de período', () => {
    const dialog = buildParametrosConfirmarAbandonarEdicionDialog('cancelar');
    expect(dialog.primaryLabel).toBe('Descartar cambios');
    expect(dialog.message).not.toContain('período');
  });

  it('detalle de diferencias muestra cifras con formato y unidad', () => {
    const detalle = detalleDiferenciasOficialesCliente('2026-11', [
      { campo: 'uf', oficial: 41439.89, cliente: 41000 },
      { campo: 'topeAfpUf', oficial: 90, cliente: 87.8 },
      { campo: 'sis', oficial: 1.79, cliente: 1.5 },
      { campo: 'saludCcaf', oficial: 4.2, cliente: 4 },
    ]);

    expect(detalle).toContain('UF: $41.439,89 oficial, $41.000,00 en su configuración');
    expect(detalle).toContain('Tope AFP (UF): 90 UF oficial, 87,8 UF en su configuración');
    expect(detalle).toContain('SIS: 1,79 % oficial, 1,5 % en su configuración');
    expect(detalle).toContain('Salud CCAF');
    expect(detalle).not.toContain('saludCcaf');
  });
});

describe('etiquetaCampoParametro', () => {
  it('usa la etiqueta de RRHH y nunca el nombre interno', () => {
    expect(etiquetaCampoParametro('sueldoMinimo18a65')).toBe('Sueldo mínimo 18 a 65');
    expect(etiquetaCampoParametro('uf')).toBe('UF');
    expect(etiquetaCampoParametro('immGratificacion')).toBe('IMM gratificación');
  });

  it('separa en palabras un campo sin etiqueta', () => {
    expect(etiquetaCampoParametro('topeNuevoCampo')).toBe('Tope nuevo campo');
  });

  it('no ofrece «Actualizar con oficiales» si el período solo tiene la referencia de otro mes', () => {
    const conPropios = buildParametrosReconciliacionDiferenciasDialog('2026-07', [
      { campo: 'uf', oficial: 40844.79, cliente: 40820.31 },
    ]);
    const conReferencia = buildParametrosReconciliacionDiferenciasDialog(
      '2026-12',
      [{ campo: 'uf', oficial: 41439.89, cliente: 40820.31 }],
      { periodoReferenciaOficial: '2026-11' },
    );
    expect(conPropios.secondaryAction).toBe('actualizar-con-oficiales');
    expect(conReferencia.secondaryAction).toBeUndefined();
    expect(conReferencia.secondaryLabel).toBeUndefined();
  });

  it('explica que faltan los oficiales del período sin pedir reintentar', () => {
    const dialogo = buildParametrosSinOficialesPeriodoDialog('2026-12');
    expect(dialogo.title).toBe('Faltan los datos oficiales del período');
    expect(dialogo.message).toContain('Diciembre 2026');
    expect(dialogo.message).not.toMatch(/reintente/i);
  });
});
