/**
 * El NIT se compone solo de dígitos, entre 6 y 12 (CO tiene 10; otros países 11 o 12), sin guion ni dígito de verificación (lo calcula el MID para
 * Colombia) y sin componerse solo de ceros (rechaza también 000 y 0001, que no alcanzan la longitud mínima).
 */
const EXPRESION_NIT = /^\d{6,12}$/;
const EXPRESION_NIT_SOLO_CEROS = /^0+$/;
const EXPRESION_PARECE_NIT = /^[0-9]+(?:-[0-9]+)*$/;

/** true si el valor cumple la regla completa del NIT (sin guion ni dígito de verificación). */
export function esNitValido(nit: any): boolean {
  const valor = String(nit ?? '').trim();
  return EXPRESION_NIT.test(valor) && !EXPRESION_NIT_SOLO_CEROS.test(valor);
}

/**
 * true si el valor parece un NIT (dígitos con guiones opcionales)
 */
export function pareceNit(nit: any): boolean {
  return EXPRESION_PARECE_NIT.test(String(nit ?? '').trim());
}

export function claveMensajeNit(nit: any): string | null {
  const valor = String(nit ?? '').trim();
  if (!EXPRESION_NIT.test(valor)) {
    return 'nit_invalido';
  }
  if (EXPRESION_NIT_SOLO_CEROS.test(valor)) {
    return 'nit_solo_ceros';
  }
  return null;
}
