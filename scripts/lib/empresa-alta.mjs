// Reglas puras del alta de empresas (sin base de datos). Las usa scripts/crear-empresa.mjs.

/** Dígito verificador de un RUT (módulo 11). */
export function calcularDv(cuerpo) {
  let suma = 0;
  let factor = 2;
  for (const digito of [...String(cuerpo)].reverse()) {
    suma += Number(digito) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  return resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);
}

/** «76.123.456-0» → { rut: '76123456', dv: '0' }, o null si no es válido. */
export function parseRut(valor) {
  const texto = String(valor ?? '').trim().toUpperCase();
  if (!/^[\d.]+-?[\dK]$/.test(texto)) return null;
  const limpio = texto.replace(/[.-]/g, '');
  const rut = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d{7,9}$/.test(rut) || calcularDv(rut) !== dv) return null;
  return { rut, dv };
}

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Campo del JSON → columna de public.empresa, con su largo máximo (null = text). */
const TEXTOS = {
  nombreFantasia: 'nombre_fantasia',
  giro: 'giro',
  actividadEconomica: 'actividad_economica',
  emailContacto: 'email_contacto',
  telefonoContacto: 'telefono_contacto',
  direccion: 'direccion_linea_1',
  direccion2: 'direccion_linea_2',
  comuna: 'comuna',
  ciudad: 'ciudad',
  region: 'region',
  codigoPostal: 'codigo_postal',
};

const CLAVES = new Set(['razonSocial', 'rut', ...Object.keys(TEXTOS), 'representanteLegal', 'mutual', 'sucursal', 'departamento', 'administradorEmail', 'administradorNombre']);

function texto(valor) {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

/** Valida el JSON y lo normaliza para el SQL. Devuelve { errores, datos }. */
export function prepararAltaEmpresa(entrada) {
  const errores = [];
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    return { errores: ['El archivo debe contener un objeto JSON.'], datos: null };
  }

  for (const clave of Object.keys(entrada)) {
    if (!CLAVES.has(clave)) errores.push(`Campo desconocido: ${clave}.`);
  }

  const razonSocial = texto(entrada.razonSocial);
  if (!razonSocial) errores.push('Falta razonSocial.');

  const rut = parseRut(entrada.rut);
  if (!rut) errores.push('El rut de la empresa no es válido (revise el dígito verificador).');

  const administradorEmail = texto(entrada.administradorEmail)?.toLowerCase() ?? null;
  if (!administradorEmail || !RE_EMAIL.test(administradorEmail)) {
    errores.push('Falta administradorEmail: una empresa no se crea sin su administrador.');
  }

  const empresa = { razon_social: razonSocial, rut: rut?.rut ?? null, dv: rut?.dv ?? null };
  for (const [clave, columna] of Object.entries(TEXTOS)) {
    if (entrada[clave] != null && typeof entrada[clave] !== 'string') errores.push(`${clave} debe ser texto.`);
    empresa[columna] = texto(entrada[clave]);
  }
  if (empresa.email_contacto && !RE_EMAIL.test(empresa.email_contacto)) errores.push('emailContacto no es válido.');

  const rep = entrada.representanteLegal;
  if (rep) {
    const rutRep = rep.rut ? parseRut(rep.rut) : null;
    if (rep.rut && !rutRep) errores.push('El rut del representante legal no es válido.');
    if (texto(rep.email) && !RE_EMAIL.test(rep.email.trim())) errores.push('El email del representante legal no es válido.');
    empresa.representante_legal_nombre = texto(rep.nombre);
    empresa.representante_legal_rut = rutRep?.rut ?? null;
    empresa.representante_legal_dv = rutRep?.dv ?? null;
    empresa.representante_legal_email = texto(rep.email);
    empresa.representante_legal_telefono = texto(rep.telefono);
  }

  const mutual = entrada.mutual;
  empresa.aplica_ley_16744 = !!mutual;
  if (mutual) {
    if (!Number.isInteger(mutual.idOrganismo) || mutual.idOrganismo < 1) {
      errores.push('mutual.idOrganismo es obligatorio cuando hay mutual.');
    }
    const tasa = mutual.tasaAdicional ?? null;
    if (tasa !== null && (typeof tasa !== 'number' || !(tasa >= 0))) {
      errores.push('mutual.tasaAdicional debe ser un número mayor o igual a 0.');
    }
    for (const campo of ['vigenciaInicio', 'vigenciaFin']) {
      const valor = mutual[campo];
      if (valor != null && (!RE_FECHA.test(valor) || Number.isNaN(Date.parse(valor)))) {
        errores.push(`mutual.${campo} debe tener formato AAAA-MM-DD.`);
      }
    }
    if (mutual.vigenciaInicio && mutual.vigenciaFin && mutual.vigenciaFin < mutual.vigenciaInicio) {
      errores.push('La vigencia de la mutual no puede terminar antes de empezar.');
    }
    empresa.id_organismo_administrador_ley_16744 = mutual.idOrganismo ?? null;
    empresa.tasa_adicional_diferenciada = tasa;
    empresa.vigencia_inicio = mutual.vigenciaInicio ?? null;
    empresa.vigencia_fin = mutual.vigenciaFin ?? null;
  }

  const datos = {
    empresa,
    sucursal: {
      codigo: texto(entrada.sucursal?.codigo) ?? 'MAT',
      nombre: texto(entrada.sucursal?.nombre) ?? 'Casa Matriz',
    },
    departamento: {
      codigo: texto(entrada.departamento?.codigo) ?? 'ADM',
      nombre: texto(entrada.departamento?.nombre) ?? 'Administración',
    },
    administradorEmail,
    administradorNombre: texto(entrada.administradorNombre),
  };
  return errores.length ? { errores, datos: null } : { errores: [], datos };
}
