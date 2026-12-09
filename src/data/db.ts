export { DB, getCard, getClass, getPact, getForge, getBeast } from '../engine/cards';

/** Ruta pública de un asset ("assets/..." → "/assets/...") */
export const asset = (p: string | null | undefined) => (p ? '/' + p.replace(/^\/+/, '') : null);
