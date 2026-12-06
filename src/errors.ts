// Notas cortas de error para el registro visual (página 3).
// Por cada criterio, una o más formas breves de decir qué falló. La primera es la que se ofrece primero.
// Se usan para rotular una marca sobre la foto; la nota se puede editar después.

export const ERROR_NOTES: Record<string, string[][]> = {
  correr: [
    ['Sin braceo opuesto', 'Codos rectos'],
    ['Sin vuelo'],
    ['Cae en talón', 'Pie plano', 'Pie adelantado'],
    ['Pierna libre baja'],
  ],
  galopar: [
    ['Brazos abajo'],
    ['Pie seguidor adelanta'],
    ['Sin vuelo'],
    ['Sin ritmo'],
  ],
  'saltar-unipodal': [
    ['Pierna libre quieta'],
    ['Pie libre adelante'],
    ['Brazos quietos'],
    ['Pierde apoyo (pie pref.)'],
    ['Pierde apoyo (pie no pref.)'],
  ],
  brincar: [
    ['Cae con el mismo pie'],
    ['Vuelo corto'],
    ['Sin brazo opuesto'],
  ],
  'saltar-bipodal': [
    ['Sin flexión', 'Brazos no van atrás'],
    ['Brazos no suben', 'Cuerpo sin extender'],
    ['Despega con un pie', 'Cae con un pie'],
    ['Brazos no bajan'],
  ],
  deslizar: [
    ['Hombros girados'],
    ['Pies se cruzan'],
    ['Corta a la derecha'],
    ['Corta a la izquierda'],
  ],
  golpear: [
    ['Agarre invertido'],
    ['De frente al balón'],
    ['Sin rotación'],
    ['Peso atrás'],
    ['Sin contacto'],
  ],
  driblear: [
    ['Bote alto', 'Bote bajo'],
    ['Golpea con la palma'],
    ['Bote lejos del pie'],
    ['Persigue el balón'],
  ],
  atrapar: [
    ['Manos abajo', 'Codos rectos'],
    ['No extiende brazos'],
    ['Atrapa con el pecho', 'Se le cae'],
  ],
  patear: [
    ['Llega lento', 'Se detiene'],
    ['Sin paso largo'],
    ['Pie de apoyo lejos'],
    ['Patea con la punta', 'Patea con el costado'],
  ],
  lanzar: [
    ['Sin armado atrás'],
    ['Sin rotación'],
    ['Pisa con el mismo lado', 'Sin paso'],
    ['Sin seguimiento'],
  ],
  rodar: [
    ['Brazo no va atrás'],
    ['Pisa con el mismo lado'],
    ['Rodillas rectas'],
    ['Suelta alto'],
  ],
}

/** Notas posibles para un criterio. Si no hay ninguna definida, se usa el nombre corto del criterio. */
export function errorNotes(skillId: string, criterion: number, fallback: string): string[] {
  const n = ERROR_NOTES[skillId]?.[criterion]
  return n && n.length ? n : [fallback]
}

// ---------- Errores de una habilidad (para marcar en las fotos) ----------
export const critKey = (i: number) => `c${i}`
/** Variantes de texto de un error: las del criterio, o "Otro error" para los agregados a mano. */
export function errorVariants(skillId: string, key: string, criteria: { short: string }[]): string[] {
  if (key.startsWith('c')) { const i = Number(key.slice(1)); return errorNotes(skillId, i, criteria[i]?.short ?? 'Error') }
  return ['Otro error']
}
/** Texto de la leyenda: el elegido o editado por el evaluador, o la primera variante. */
export function errorLabel(skillId: string, key: string, criteria: { short: string }[], labels?: Record<string, string>): string {
  return labels?.[key]?.trim() || errorVariants(skillId, key, criteria)[0]
}
