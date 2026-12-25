/**
 * Cliente Supabase (singleton) — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Stack zero-build: ES Module nativo, sem bundler e sem `package.json`.
 *
 * Responsabilidades:
 * 1. Ler a configuração pública de `/assets/js/supabase-config.js` (gerado pelo
 *    agente A1 — Supabase MCP) ou, opcionalmente, de `window.__SUPABASE_CONFIG__`.
 * 2. Carregar `@supabase/supabase-js` v2 via CDN ESM (`esm.sh`).
 * 3. Expor uma única instância do cliente (`supabase` / `getSupabaseClient()`)
 *    compartilhada entre o site público (`index.html`) e o painel (`/admin`).
 * 4. Expor `isSupabaseConfigured()` para o fallback resiliente do site público.
 *
 * Observações:
 * - Apenas a chave pública `anon` / publishable é usada (nunca `service_role`).
 * - A sessão do administrador é persistida pelo SDK (`persistSession: true`,
 *   `autoRefreshToken: true`).
 * - Se o arquivo de configuração não existir ou estiver com placeholders, o
 *   módulo NÃO lança erro: `isSupabaseConfigured()` retorna `false` e o site
 *   público pode usar o fallback estático `PROPERTIES`.
 */

const CONFIG_MODULE_PATH = '/assets/js/supabase-config.js';
const SUPABASE_LIBRARY_URL = 'https://esm.sh/@supabase/supabase-js@2';
const DEFAULT_BUCKET = 'imoveis-fotos';

/**
 * @typedef {Object} SupabaseConfigInfo
 * @property {string} url URL do projeto Supabase (vazia se não configurado).
 * @property {string} bucket Nome do bucket público de fotos.
 * @property {boolean} configured `true` quando há URL + chave válidas e cliente criado.
 * @property {string|null} error Mensagem técnica (pt-BR) quando a configuração/lib falha.
 * @property {'module'|'inline'|'none'} source Origem efetiva da configuração.
 */

/** @type {{ url: string, anonKey: string, bucket: string, error: string|null, source: 'module'|'inline'|'none' }} */
const config = {
  url: '',
  anonKey: '',
  bucket: DEFAULT_BUCKET,
  error: null,
  source: 'none',
};

/** @type {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient | null} */
let client = null;

/**
 * Considera valores vazios, placeholders comuns e `<...>` como não configurados.
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlaceholder(value) {
  const text = String(value ?? '').trim();
  if (!text) return true;
  if (text.includes('<') || text.includes('PROJECT_REF')) return true;
  return /^(sua[-_ ]?url|seu[-_ ]?projeto|your[-_ ]?|cole[-_ ]?|insira[-_ ]?|xxx+|troque[-_ ]?)/i.test(text);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidHttpUrl(value) {
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Retorna o primeiro valor textual não vazio.
 * @param {...unknown} values
 * @returns {string}
 */
function firstFilled(...values) {
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return '';
}

/**
 * Carrega `/assets/js/supabase-config.js` (caminho absoluto) sem quebrar a
 * importação caso o arquivo ainda não exista.
 * @returns {Promise<Record<string, unknown>|null>}
 */
async function loadConfigModule() {
  try {
    const mod = await import(CONFIG_MODULE_PATH);
    const inline = typeof window !== 'undefined' ? window.__SUPABASE_CONFIG__ : undefined;
    if (mod && (mod.SUPABASE_URL || mod.supabaseUrl || mod.default?.SUPABASE_URL)) {
      config.source = 'module';
      return { ...(mod.default ?? {}), ...mod };
    }
    if (inline && typeof inline === 'object') {
      config.source = 'inline';
      return inline;
    }
    return mod ?? null;
  } catch {
    const inline = typeof window !== 'undefined' ? window.__SUPABASE_CONFIG__ : undefined;
    if (inline && typeof inline === 'object') {
      config.source = 'inline';
      return inline;
    }
    return null;
  }
}

/**
 * Carrega `createClient` do CDN ESM (`esm.sh`), sob demanda.
 * @returns {Promise<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>}
 */
async function loadCreateClient() {
  const mod = await import(SUPABASE_LIBRARY_URL);
  const factory = mod.createClient ?? mod.default?.createClient ?? null;
  if (typeof factory !== 'function') {
    throw new Error('createClient não encontrado em @supabase/supabase-js@2');
  }
  return factory;
}

async function bootstrap() {
  const source = await loadConfigModule();
  if (!source) {
    config.error = 'Arquivo /assets/js/supabase-config.js não encontrado.';
    return;
  }

  const url = firstFilled(source.SUPABASE_URL, source.supabaseUrl, source.url);
  const anonKey = firstFilled(source.SUPABASE_ANON_KEY, source.supabaseAnonKey, source.anonKey);
  const bucket = firstFilled(source.STORAGE_BUCKET, source.storageBucket) || DEFAULT_BUCKET;

  config.url = url;
  config.anonKey = anonKey;
  config.bucket = bucket;

  if (isPlaceholder(url) || isPlaceholder(anonKey) || !isValidHttpUrl(url)) {
    config.error = 'Supabase sem URL/chave anon válidas em /assets/js/supabase-config.js.';
    return;
  }

  try {
    const createClient = await loadCreateClient();
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        headers: {
          'x-client-info': 'poa-floripa-imoveis/zero-build',
        },
      },
    });
  } catch (error) {
    client = null;
    config.error = 'Não foi possível carregar a biblioteca do Supabase (esm.sh). Verifique a conexão.';
  }
}

await bootstrap();

/**
 * Instância única do cliente Supabase, ou `null` quando não configurado.
 * Prefira `getSupabaseClient()` / `requireSupabaseClient()` em código novo.
 * @type {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient | null}
 */
export const supabase = client;

/**
 * Indica se o Supabase está configurado e o cliente foi criado com sucesso.
 * Usado pelo site público para decidir entre dados dinâmicos e fallback estático.
 * @returns {boolean}
 */
export function isSupabaseConfigured() {
  return client !== null;
}

/**
 * Retorna a instância singleton do cliente Supabase (ou `null`).
 * @returns {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient | null}
 */
export function getSupabaseClient() {
  return client;
}

/**
 * Retorna a instância singleton ou lança um erro claro em pt-BR.
 * @returns {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient}
 */
export function requireSupabaseClient() {
  if (!client) {
    throw new Error('O Supabase ainda não está configurado. Verifique /assets/js/supabase-config.js.');
  }
  return client;
}

/**
 * Metadados públicos da configuração (sem expor a chave anon).
 * @returns {SupabaseConfigInfo}
 */
export function getSupabaseConfig() {
  return {
    url: config.url,
    bucket: config.bucket,
    configured: client !== null,
    error: config.error,
    source: config.source,
  };
}

/**
 * Nome do bucket público de fotos dos imóveis (`imoveis-fotos`).
 * @type {string}
 */
export const STORAGE_BUCKET = config.bucket;
