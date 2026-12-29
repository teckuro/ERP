// @ts-expect-error El proyecto no incluye los tipos de Node: aquí solo se leen dos archivos.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { bloqueDeFaltante } from '../mappers/empleado-listado-pagina.mapper';

/**
 * La base repite la regla de la ficha para poder filtrar por lo que falta (EMP-03). Si un dato
 * obligatorio se agrega o se quita en un solo lado, la lista y la ficha dirían cosas distintas.
 */
const leer = (ruta: string): string => String(readFileSync(ruta, 'utf8')).replace(/\r\n/g, '\n');
const REGLA = leer('src/app/features/empleados/rules/empleado-ficha-validacion.rules.ts');
const MIGRACION = leer('supabase/migrations/20270104120000_emp04_motivo_sin_prevision.sql');

/** El estado de la ficha, no un dato que falte: la base lo trae en `paso_alta` y `estado`. */
const DE_ESTADO = ['alta.basica', 'alta.avanzada', 'employee.status'];
/** Nunca pueden faltar en una ficha guardada: la columna es obligatoria o no se evalúa. */
const IMPOSIBLES = ['profile-laboral.valid-from', 'profile-laboral.observation-length'];

const items = REGLA.split(/\n\s*add\(\{/)
  .slice(1)
  .flatMap((texto) => {
    // «esHonorarios ? 'honorarios.amount' : 'contract.salary'» son dos datos de la misma línea.
    const ids = [.../\bid: (.+),/.exec(texto)![1].matchAll(/'([^']+)'/g)].map(([, id]) => id);
    const bloque = /tabFicha: '([^']+)'/.exec(texto)?.[1];
    const obligatorio = !/blocking: false/.test(texto);
    return ids.map((id) => ({ id, bloque, obligatorio }));
  });
const obligatorios = items.filter(
  ({ id, obligatorio }) => obligatorio && !DE_ESTADO.includes(id) && !IMPOSIBLES.includes(id),
);

describe('EMP-03: la regla de la ficha en la base', () => {
  it('pide los mismos datos obligatorios que la aplicación', () => {
    const faltan = MIGRACION.slice(
      MIGRACION.indexOf("'personal.identity'"),
      MIGRACION.indexOf('AS faltan'),
    );
    const enLaBase = new Set(
      [
        ...faltan.matchAll(
          /'((?:personal|contact|contract|honorarios|profile-laboral|prevision|bank)\.[a-z0-9.-]+)'/g,
        ),
      ].map(([, id]) => id),
    );
    expect(obligatorios.length).toBeGreaterThan(40);
    expect([...enLaBase].sort()).toEqual(obligatorios.map(({ id }) => id).sort());
  });

  it('cada dato se completa en el mismo bloque que indica la ficha', () => {
    const conBloque = obligatorios.filter(({ bloque }) => bloque);
    expect(conBloque.map(({ id }) => [id, bloqueDeFaltante(id)])).toEqual(
      conBloque.map(({ id, bloque }) => [id, bloque]),
    );
  });
});
