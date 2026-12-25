/**
 * Configuração pública do Supabase — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Gerado pelo agente A1 (Supabase MCP) conforme PRD v2 (AT2 / T1.3).
 * Contém APENAS a chave pública (publishable). Nunca inclua `service_role`
 * nem senhas do banco neste arquivo — a proteção real é o RLS do Supabase.
 *
 * Consumido por `/assets/js/supabase-client.js` via `import()` dinâmico.
 */

export const SUPABASE_URL = 'https://jpgcbbpcaxdwgvdqjngq.supabase.co';

/** Chave pública publishable (`sb_publishable_...`). Segura para o front-end. */
export const SUPABASE_ANON_KEY = 'sb_publishable_2L_SRA-0a25_SflhS_cPuA_OhGfgG9X';

/** Bucket público de fotos dos imóveis. */
export const STORAGE_BUCKET = 'imoveis-fotos';

export default {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  STORAGE_BUCKET,
};
