/**
 * Camada de serviços dos imóveis — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Acesso a dados em `public.imoveis` e no bucket `imoveis-fotos` (Supabase).
 * Stack zero-build: ES Module nativo, sem bundler.
 *
 * Convenção de retorno: todas as funções assíncronas retornam
 * `{ data, error }`, onde `error` é `null` ou uma instância de
 * `ImoveisServiceError` com mensagem amigável em pt-BR. Nenhuma função lança
 * exceção para o chamador (erros de rede/banco/validação são traduzidos).
 *
 * Regras de negócio:
 * - Somente venda (`finalidade` sempre `'venda'`).
 * - Ordenação pública (D3): `disponivel` → `reservado` → `vendido`; dentro de
 *   cada grupo, `destaque DESC` e `created_at DESC`. `oculto` nunca aparece.
 * - Imóvel com `status = 'oculto'` só é visível para usuários autenticados (RLS).
 * - Índice `0` de `imagens` é sempre a capa.
 *
 * @module imoveis-service
 */

import { getSupabaseClient, isSupabaseConfigured, STORAGE_BUCKET } from '/assets/js/supabase-client.js';
import { compressImageToWebP, sanitizeFileName } from '/assets/js/image-webp.js';

export { isSupabaseConfigured };

/** Nome da tabela no schema `public`. */
export const IMOVEIS_TABLE = 'imoveis';

/** Bucket público de fotos. */
export const IMOVEIS_BUCKET = STORAGE_BUCKET;

/** Limite de segurança da consulta pública (D7). */
export const PUBLIC_LIST_LIMIT = 100;

/** Limite de segurança da consulta administrativa (D7). */
export const ADMIN_LIST_LIMIT = 100;

/** Taxonomia oficial de tipos (idêntica a `HERO.BUSCA.COMPLETA`). */
export const TIPOS_IMOVEL = Object.freeze([
  'Sobrado',
  'Cobertura',
  'Apartamento',
  'Condomínio',
  'Casa',
  'Terreno',
  'Sala Comercial',
  'Loja',
]);

/** Valores internos válidos de status. */
export const STATUS_IMOVEL = Object.freeze(['disponivel', 'reservado', 'vendido', 'oculto']);

/** Rótulos em pt-BR para exibição na UI. */
export const STATUS_LABELS = Object.freeze({
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
  oculto: 'Oculto',
});

/** Prioridade de exibição no site público (D3). `oculto` não é público. */
export const STATUS_PUBLIC_PRIORITY = Object.freeze({
  disponivel: 0,
  reservado: 1,
  vendido: 2,
});

/** Mapa cidade → UF (o formulário preenche a UF automaticamente). */
export const CIDADES_UF = Object.freeze({
  'Porto Alegre': 'RS',
  'Florianópolis': 'SC',
});

/**
 * @typedef {Object} ImovelFoto
 * @property {string} url URL pública no Supabase Storage.
 * @property {string} path Caminho relativo dentro do bucket (`imoveis/{id}/...`).
 * @property {string} caption Legenda opcional (string vazia quando ausente).
 */

/**
 * @typedef {Object} Imovel
 * @property {string} id UUID do imóvel.
 * @property {string} codigo Código único exibido no site.
 * @property {string} titulo Título descritivo.
 * @property {string} slug Slug único gerado a partir de `codigo` + `titulo`.
 * @property {'venda'} finalidade Sempre `'venda'`.
 * @property {string} tipo Um dos `TIPOS_IMOVEL`.
 * @property {'Porto Alegre'|'Florianópolis'} cidade Cidade do imóvel.
 * @property {'RS'|'SC'} uf UF derivada da cidade.
 * @property {string} bairro Bairro.
 * @property {number} preco Preço de venda em BRL.
 * @property {string|null} condominio Texto do condomínio (ex.: `R$ 1.890` ou `Isento`).
 * @property {string|null} iptu Texto do IPTU (ex.: `R$ 680` ou `Isento`).
 * @property {number} area Área privativa em m².
 * @property {number|null} area_total Área total em m² (opcional).
 * @property {number} dormitorios Quantidade de dormitórios.
 * @property {number} suites Quantidade de suítes.
 * @property {number} banheiros Quantidade de banheiros.
 * @property {number} vagas Quantidade de vagas.
 * @property {string} descricao Parágrafos separados por linha em branco (`\n\n`).
 * @property {string[]} diferenciais Lista de características.
 * @property {ImovelFoto[]} imagens Galeria; índice `0` é a capa.
 * @property {'disponivel'|'reservado'|'vendido'|'oculto'} status Status do imóvel.
 * @property {boolean} destaque Se aparece como destaque no site.
 * @property {string} created_at Timestamp ISO de criação.
 * @property {string} updated_at Timestamp ISO de atualização.
 */

/**
 * @typedef {Object} ImovelInput
 * @property {string} [id] UUID (obrigatório em edição; gerado por `crypto.randomUUID()` em cadastro novo).
 * @property {string} codigo
 * @property {string} titulo
 * @property {string} [slug]
 * @property {string} tipo
 * @property {'Porto Alegre'|'Florianópolis'} cidade
 * @property {string} bairro
 * @property {number|string} preco
 * @property {string|null} [condominio]
 * @property {string|null} [iptu]
 * @property {number|string} area
 * @property {number|string|null} [area_total]
 * @property {number|string} [dormitorios]
 * @property {number|string} [suites]
 * @property {number|string} [banheiros]
 * @property {number|string} [vagas]
 * @property {string} [descricao]
 * @property {string[]|string} [diferenciais]
 * @property {ImovelFoto[]|string[]} [imagens]
 * @property {'disponivel'|'reservado'|'vendido'|'oculto'} [status]
 * @property {boolean} [destaque]
 */

/**
 * @template T
 * @typedef {Object} ServiceResult
 * @property {T|null} data Dados retornados (ou `null` em erro).
 * @property {ImoveisServiceError|null} error Erro traduzido em pt-BR (ou `null`).
 */

/**
 * Erro da camada de serviços com mensagem amigável em pt-BR.
 */
export class ImoveisServiceError extends Error {
  /**
   * @param {string} message Mensagem pronta para exibição em pt-BR.
   * @param {{ code?: string, field?: string|null, details?: string|null, cause?: unknown }} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = 'ImoveisServiceError';
    /** @type {string} Código técnico (ex.: `'23505'`, `'VALIDATION'`, `'NOT_FOUND'`). */
    this.code = options.code ?? 'UNKNOWN';
    /** @type {string|null} Campo do formulário relacionado (quando houver). */
    this.field = options.field ?? null;
    /** @type {string|null} Detalhes técnicos originais (para diagnóstico). */
    this.details = options.details ?? null;
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

/**
 * @template T
 * @param {T} data
 * @returns {ServiceResult<T>}
 */
function ok(data) {
  return { data, error: null };
}

/**
 * @param {unknown} error
 * @returns {{ data: null, error: ImoveisServiceError }}
 */
function fail(error) {
  if (error instanceof ImoveisServiceError) {
    return { data: null, error };
  }
  if (error && typeof error === 'object' && /** @type {any} */ (error).name === 'ImageProcessingError') {
    const typed = /** @type {any} */ (error);
    return {
      data: null,
      error: new ImoveisServiceError(String(typed.message || 'Não foi possível processar a imagem.'), {
        code: String(typed.code || 'IMAGE_ERROR'),
        cause: error,
      }),
    };
  }
  return { data: null, error: translateSupabaseError(error) };
}

/**
 * @returns {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient}
 * @throws {ImoveisServiceError}
 */
function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new ImoveisServiceError(
      'O Supabase ainda não está configurado. Verifique o arquivo /assets/js/supabase-config.js.',
      { code: 'NOT_CONFIGURED' },
    );
  }
  return client;
}

/**
 * Traduz erros do PostgreSQL/Supabase/Storage para mensagens amigáveis em pt-BR.
 *
 * @param {unknown} error Erro original (objeto `{ message, code, details }` ou `Error`).
 * @param {'generic'|'list'|'get'|'upsert'|'patch'|'delete'|'upload'|'storage-remove'} [context='generic']
 * @returns {ImoveisServiceError}
 */
export function translateSupabaseError(error, context = 'generic') {
  if (error instanceof ImoveisServiceError) return error;

  const source = /** @type {any} */ (error ?? {});
  const code = String(source.code ?? '').trim();
  const status = Number(source.status ?? source.statusCode ?? 0);
  const rawMessage = String(source.message ?? (typeof error === 'string' ? error : '') ?? '');
  const details = String(source.details ?? source.hint ?? '');
  const haystack = `${rawMessage} ${details}`.toLowerCase();
  const meta = { code: code || `HTTP_${status || 0}`, details: rawMessage || null, cause: error };

  if (code === 'NOT_CONFIGURED') {
    return new ImoveisServiceError(
      'O Supabase ainda não está configurado. Verifique o arquivo /assets/js/supabase-config.js.',
      meta,
    );
  }

  // --- Violações de integridade / PostgREST ---------------------------------
  if (code === '23505') {
    if (/slug/.test(haystack)) {
      return new ImoveisServiceError('Já existe um imóvel cadastrado com este endereço (slug). Escolha outro slug.', {
        ...meta,
        field: 'slug',
      });
    }
    if (/codigo/.test(haystack)) {
      return new ImoveisServiceError('Já existe um imóvel cadastrado com este código.', { ...meta, field: 'codigo' });
    }
    return new ImoveisServiceError('Já existe um imóvel cadastrado com este código ou slug.', meta);
  }

  if (code === '23502') {
    return new ImoveisServiceError('Preencha todos os campos obrigatórios do imóvel antes de salvar.', meta);
  }

  if (code === '23514') {
    return new ImoveisServiceError(
      'Um dos valores informados não é aceito pelo banco. Confira tipo, cidade, status e valores numéricos.',
      meta,
    );
  }

  if (code === '22P02' || /invalid input syntax for type uuid/.test(haystack)) {
    return new ImoveisServiceError('Identificador de imóvel inválido. Recarregue a página e tente novamente.', meta);
  }

  if (code === 'PGRST116') {
    return new ImoveisServiceError('Imóvel não encontrado. Ele pode ter sido excluído.', { ...meta, code: 'NOT_FOUND' });
  }

  // --- Rede / disponibilidade ------------------------------------------------
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected|timeout/.test(haystack)) {
    return new ImoveisServiceError(
      'Sem conexão com o servidor. Verifique sua internet e tente novamente.',
      { ...meta, code: 'NETWORK_ERROR' },
    );
  }

  // --- Autenticação / permissão ---------------------------------------------
  if (status === 401 || /jwt|token is expired|invalid token|not authenticated/.test(haystack)) {
    return new ImoveisServiceError('Sua sessão expirou. Entre novamente no painel.', {
      ...meta,
      code: 'UNAUTHENTICATED',
    });
  }

  if (
    status === 403 ||
    code === '42501' ||
    /permission denied|row-level security|not authorized|violates row-level security/.test(haystack)
  ) {
    return new ImoveisServiceError('Você não tem permissão para esta ação. Entre novamente no painel.', {
      ...meta,
      code: 'FORBIDDEN',
    });
  }

  // --- Storage ---------------------------------------------------------------
  if (/payload too large|exceeded the maximum allowed size|entity too large/.test(haystack) || status === 413) {
    return new ImoveisServiceError('A foto ficou maior que o limite de 5 MB do Storage. Tente outra imagem.', meta);
  }

  if (/mime type|content type|invalid mime|not supported/.test(haystack)) {
    return new ImoveisServiceError('Formato de imagem não suportado pelo Storage. Use JPEG, PNG ou WebP.', meta);
  }

  if (/bucket not found/.test(haystack)) {
    return new ImoveisServiceError(
      'O bucket imoveis-fotos não foi encontrado no Supabase. Verifique a configuração do Storage.',
      meta,
    );
  }

  if (/the resource already exists|duplicate key/.test(haystack)) {
    return new ImoveisServiceError('Este arquivo já existe no Storage. Tente novamente.', meta);
  }

  // --- Fallback por contexto -------------------------------------------------
  const fallbackByContext = {
    list: 'Não foi possível carregar os imóveis. Tente novamente.',
    get: 'Não foi possível carregar o imóvel. Tente novamente.',
    upsert: 'Não foi possível salvar o imóvel. Tente novamente.',
    patch: 'Não foi possível atualizar o imóvel. Tente novamente.',
    delete: 'Não foi possível excluir o imóvel. Tente novamente.',
    upload: 'Não foi possível enviar a foto. Tente novamente.',
    'storage-remove': 'Não foi possível remover as fotos do Storage. Tente novamente.',
    'lead-create': 'Não foi possível enviar sua solicitação. Tente novamente em instantes.',
    'lead-list': 'Não foi possível carregar os leads. Tente novamente.',
    'lead-patch': 'Não foi possível atualizar o lead. Tente novamente.',
    'lead-delete': 'Não foi possível excluir o lead. Tente novamente.',
    generic: 'Não foi possível concluir a operação. Tente novamente.',
  };
  return new ImoveisServiceError(fallbackByContext[context] ?? fallbackByContext.generic, meta);
}

// -----------------------------------------------------------------------------
// Helpers puros (exportados para reutilização em UI / testes)
// -----------------------------------------------------------------------------

const HTML_ESCAPE_MAP = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
});

/**
 * Escapa caracteres especiais de HTML. Use em qualquer string vinda do banco
 * antes de inseri-la via `innerHTML` (ou prefira `textContent`).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (char) => HTML_ESCAPE_MAP[char]);
}

/**
 * Normaliza texto para busca instantânea: minúsculas, sem acentos e sem
 * espaços nas pontas.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Verifica se o valor é um UUID válido.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value.trim());
}

/**
 * Converte texto/valor monetário em número. Aceita `"R$ 1.250.000,00"`,
 * `"1250000,00"`, `"1250000.00"` ou `number`.
 * @param {unknown} value
 * @returns {number} Número convertido ou `NaN` quando inválido.
 */
export function parseMoneyToNumber(value) {
  if (typeof value === 'number') return value;
  if (value === null || value === undefined) return NaN;
  const cleaned = String(value).replace(/[^\d,.-]/g, '').trim();
  if (!cleaned) return NaN;
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  return Number(normalized);
}

/**
 * Gera um slug seguro (`[a-z0-9-]`, sem acentos).
 * @param {unknown} value
 * @param {number} [maxLength=80]
 * @returns {string}
 */
export function normalizeSlug(value, maxLength = 80) {
  const slug = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.slice(0, maxLength).replace(/-+$/g, '');
}

/**
 * Gera o slug automático `{codigo}-{titulo}` sanitizado.
 * @param {unknown} codigo
 * @param {unknown} titulo
 * @returns {string}
 */
export function generateSlug(codigo, titulo) {
  const slug = normalizeSlug(`${codigo ?? ''} ${titulo ?? ''}`);
  return slug || `imovel-${Date.now().toString(36)}`;
}

/**
 * Extrai o `path` dentro do bucket a partir de uma URL pública do Storage.
 * @param {unknown} url
 * @returns {string}
 */
function extractPathFromUrl(url) {
  const text = String(url ?? '');
  const marker = `/${IMOVEIS_BUCKET}/`;
  const index = text.indexOf(marker);
  if (index === -1) return '';
  const path = text.slice(index + marker.length).split('?')[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * Normaliza a galeria para o contrato `[{ url, path, caption }]`.
 * @param {unknown} imagens
 * @returns {ImovelFoto[]}
 */
function normalizeImagens(imagens) {
  if (!Array.isArray(imagens)) return [];
  const result = [];
  for (const item of imagens) {
    if (typeof item === 'string') {
      const url = item.trim();
      if (!url) continue;
      result.push({ url, path: extractPathFromUrl(url), caption: '' });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const typed = /** @type {any} */ (item);
    const url = String(typed.url ?? '').trim();
    if (!url) continue;
    const path = String(typed.path ?? '').trim() || extractPathFromUrl(url);
    const caption = String(typed.caption ?? '').trim();
    result.push({ url, path, caption });
  }
  return result;
}

/**
 * Retorna a URL da foto de capa (índice `0`) ou string vazia.
 * @param {Partial<Imovel>|null|undefined} imovel
 * @returns {string}
 */
export function getCoverImage(imovel) {
  const first = Array.isArray(imovel?.imagens) ? imovel.imagens[0] : null;
  return String(first?.url ?? '');
}

/**
 * Retorna a quantidade de fotos do imóvel.
 * @param {Partial<Imovel>|null|undefined} imovel
 * @returns {number}
 */
export function getPhotoCount(imovel) {
  return Array.isArray(imovel?.imagens) ? imovel.imagens.length : 0;
}

/**
 * Ordena a lista pública conforme D3:
 * `disponivel` → `reservado` → `vendido`; dentro de cada grupo,
 * `destaque DESC` e `created_at DESC`. Imóveis `oculto` vão para o fim.
 * @template {Partial<Imovel>} T
 * @param {T[]} imoveis
 * @returns {T[]} Nova lista ordenada (não muta a original).
 */
export function sortPublicImoveis(imoveis = []) {
  const list = Array.isArray(imoveis) ? [...imoveis] : [];
  const priority = (status) => {
    const value = STATUS_PUBLIC_PRIORITY[status];
    return value === undefined ? 99 : value;
  };
  const timestamp = (value) => {
    const time = Date.parse(String(value ?? ''));
    return Number.isFinite(time) ? time : 0;
  };
  return list.sort((a, b) => {
    const priorityDiff = priority(a?.status) - priority(b?.status);
    if (priorityDiff !== 0) return priorityDiff;
    const highlightDiff = (b?.destaque ? 1 : 0) - (a?.destaque ? 1 : 0);
    if (highlightDiff !== 0) return highlightDiff;
    return timestamp(b?.created_at) - timestamp(a?.created_at);
  });
}

// -----------------------------------------------------------------------------
// Validação e mapeamento (formulário → linha do banco)
// -----------------------------------------------------------------------------

/**
 * @param {unknown} condition
 * @param {string} message
 * @param {string} code
 * @param {string|null} [field]
 * @returns {void}
 */
function assert(condition, message, code, field = null) {
  if (!condition) {
    throw new ImoveisServiceError(message, { code, field });
  }
}

/**
 * @param {number} value
 * @returns {number}
 */
function round2(value) {
  return Math.round(value * 100) / 100;
}

/**
 * @param {unknown} value
 * @param {string} field
 * @param {string} message
 * @returns {string}
 */
function readRequiredText(value, field, message) {
  const text = String(value ?? '').trim();
  assert(text.length > 0, message, 'VALIDATION', field);
  return text;
}

/**
 * @param {unknown} value
 * @returns {string|null}
 */
function readOptionalText(value) {
  const text = String(value ?? '').trim();
  return text ? text : null;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function readTipo(value) {
  const tipo = String(value ?? '').trim();
  assert(TIPOS_IMOVEL.includes(tipo), 'Selecione um tipo de imóvel válido.', 'VALIDATION', 'tipo');
  return tipo;
}

/**
 * @param {unknown} value
 * @returns {{ cidade: 'Porto Alegre'|'Florianópolis', uf: 'RS'|'SC' }}
 */
function readCidade(value) {
  const cidade = String(value ?? '').trim();
  const uf = CIDADES_UF[cidade];
  assert(Boolean(uf), 'Selecione a cidade do imóvel (Porto Alegre ou Florianópolis).', 'VALIDATION', 'cidade');
  return { cidade: /** @type {'Porto Alegre'|'Florianópolis'} */ (cidade), uf: /** @type {'RS'|'SC'} */ (uf) };
}

/**
 * @param {unknown} value
 * @returns {'disponivel'|'reservado'|'vendido'|'oculto'}
 */
function readStatus(value) {
  const status = String(value ?? '').trim();
  assert(STATUS_IMOVEL.includes(status), 'Selecione um status válido (disponível, reservado, vendido ou oculto).', 'VALIDATION', 'status');
  return /** @type {'disponivel'|'reservado'|'vendido'|'oculto'} */ (status);
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function readPreco(value) {
  const preco = parseMoneyToNumber(value);
  assert(Number.isFinite(preco) && preco >= 0, 'Informe um preço válido (maior ou igual a zero).', 'VALIDATION', 'preco');
  return round2(preco);
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function readArea(value) {
  const area = parseMoneyToNumber(value);
  assert(Number.isFinite(area) && area > 0, 'Informe a área privativa em m² (maior que zero).', 'VALIDATION', 'area');
  return round2(area);
}

/**
 * @param {unknown} value
 * @returns {number|null}
 */
function readOptionalArea(value) {
  if (value === '' || value === null || value === undefined) return null;
  const area = parseMoneyToNumber(value);
  assert(Number.isFinite(area) && area >= 0, 'Informe uma área total válida (maior ou igual a zero).', 'VALIDATION', 'area_total');
  return round2(area);
}

/**
 * @param {unknown} value
 * @param {string} field
 * @param {string} label
 * @returns {number}
 */
function readCount(value, field, label) {
  if (value === '' || value === null || value === undefined) return 0;
  const number = Number(value);
  assert(Number.isInteger(number) && number >= 0, `Informe um número inteiro maior ou igual a zero em "${label}".`, 'VALIDATION', field);
  return number;
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
function readDiferenciais(value) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/);
  const seen = new Set();
  const result = [];
  for (const item of raw) {
    const text = String(item ?? '').trim();
    if (!text) continue;
    const key = normalizeSearchText(text);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
}

/**
 * Converte o payload do formulário no objeto completo aceito por
 * `public.imoveis` (INSERT/UPDATE). Lança `ImoveisServiceError` (código
 * `'VALIDATION'`) com `.field` apontando o campo inválido.
 *
 * @param {ImovelInput} input
 * @returns {Record<string, unknown>}
 * @throws {ImoveisServiceError}
 */
export function buildImovelPayload(input = {}) {
  const source = /** @type {Record<string, any>} */ (input ?? {});
  /** @type {Record<string, unknown>} */
  const payload = {};

  if (source.id !== undefined && source.id !== null && String(source.id).trim() !== '') {
    assert(isUuid(source.id), 'Identificador de imóvel inválido.', 'INVALID_ID', 'id');
    payload.id = String(source.id).trim();
  }

  const codigo = readRequiredText(source.codigo, 'codigo', 'Informe o código do imóvel.');
  payload.codigo = codigo;

  const titulo = readRequiredText(source.titulo, 'titulo', 'Informe o título do imóvel.');
  payload.titulo = titulo;

  const providedSlug = normalizeSlug(source.slug);
  payload.slug = providedSlug || generateSlug(codigo, titulo);

  payload.finalidade = 'venda';
  payload.tipo = readTipo(source.tipo);

  const { cidade, uf } = readCidade(source.cidade);
  payload.cidade = cidade;
  payload.uf = uf;

  payload.bairro = readRequiredText(source.bairro, 'bairro', 'Informe o bairro do imóvel.');
  payload.preco = readPreco(source.preco);
  payload.condominio = readOptionalText(source.condominio);
  payload.iptu = readOptionalText(source.iptu);
  payload.area = readArea(source.area);
  payload.area_total = readOptionalArea(source.area_total ?? source.areaTotal);

  payload.dormitorios = readCount(source.dormitorios ?? source.bedrooms, 'dormitorios', 'dormitórios');
  payload.suites = readCount(source.suites, 'suites', 'suítes');
  payload.banheiros = readCount(source.banheiros, 'banheiros', 'banheiros');
  payload.vagas = readCount(source.vagas ?? source.parking, 'vagas', 'vagas');

  payload.descricao = String(source.descricao ?? '').replace(/\r\n/g, '\n').trim();
  payload.diferenciais = readDiferenciais(source.diferenciais ?? source.features);
  payload.imagens = normalizeImagens(source.imagens ?? source.gallery);

  payload.status = readStatus(source.status ?? 'disponivel');
  payload.destaque = Boolean(source.destaque);

  return payload;
}

/**
 * Converte um patch parcial (ex.: `{ status: 'vendido' }`, `{ destaque: true }`,
 * `{ imagens: [...] }`) validando apenas os campos enviados.
 *
 * @param {Partial<ImovelInput>} patch
 * @returns {Record<string, unknown>}
 * @throws {ImoveisServiceError}
 */
export function buildImovelPatch(patch = {}) {
  const source = /** @type {Record<string, any>} */ (patch ?? {});
  /** @type {Record<string, unknown>} */
  const result = {};

  if ('codigo' in source) {
    result.codigo = readRequiredText(source.codigo, 'codigo', 'Informe o código do imóvel.');
  }
  if ('titulo' in source) {
    result.titulo = readRequiredText(source.titulo, 'titulo', 'Informe o título do imóvel.');
  }
  if ('slug' in source) {
    const slug = normalizeSlug(source.slug);
    assert(Boolean(slug), 'Informe um endereço (slug) válido.', 'VALIDATION', 'slug');
    result.slug = slug;
  }
  if ('tipo' in source) result.tipo = readTipo(source.tipo);
  if ('cidade' in source) {
    const { cidade, uf } = readCidade(source.cidade);
    result.cidade = cidade;
    result.uf = uf;
  }
  if ('bairro' in source) {
    result.bairro = readRequiredText(source.bairro, 'bairro', 'Informe o bairro do imóvel.');
  }
  if ('preco' in source) result.preco = readPreco(source.preco);
  if ('condominio' in source) result.condominio = readOptionalText(source.condominio);
  if ('iptu' in source) result.iptu = readOptionalText(source.iptu);
  if ('area' in source) result.area = readArea(source.area);
  if ('area_total' in source || 'areaTotal' in source) {
    result.area_total = readOptionalArea(source.area_total ?? source.areaTotal);
  }
  if ('dormitorios' in source || 'bedrooms' in source) {
    result.dormitorios = readCount(source.dormitorios ?? source.bedrooms, 'dormitorios', 'dormitórios');
  }
  if ('suites' in source) result.suites = readCount(source.suites, 'suites', 'suítes');
  if ('banheiros' in source) result.banheiros = readCount(source.banheiros, 'banheiros', 'banheiros');
  if ('vagas' in source || 'parking' in source) {
    result.vagas = readCount(source.vagas ?? source.parking, 'vagas', 'vagas');
  }
  if ('descricao' in source) {
    result.descricao = String(source.descricao ?? '').replace(/\r\n/g, '\n').trim();
  }
  if ('diferenciais' in source || 'features' in source) {
    result.diferenciais = readDiferenciais(source.diferenciais ?? source.features);
  }
  if ('imagens' in source || 'gallery' in source) {
    result.imagens = normalizeImagens(source.imagens ?? source.gallery);
  }
  if ('status' in source) result.status = readStatus(source.status);
  if ('destaque' in source) result.destaque = Boolean(source.destaque);

  assert(Object.keys(result).length > 0, 'Nenhuma alteração foi informada.', 'EMPTY_PATCH');
  return result;
}

// -----------------------------------------------------------------------------
// Consultas
// -----------------------------------------------------------------------------

/**
 * Lista os imóveis públicos (`status <> 'oculto'`) já ordenados conforme D3:
 * `disponivel` → `reservado` → `vendido`, depois `destaque DESC, created_at DESC`.
 * Limite de segurança: 100 registros.
 *
 * @param {{ limit?: number }} [options]
 * @returns {Promise<ServiceResult<Imovel[]>>}
 */
export async function listPublicImoveis(options = {}) {
  try {
    const client = requireClient();
    const requested = Number(options.limit);
    const limit = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), PUBLIC_LIST_LIMIT) : PUBLIC_LIST_LIMIT;

    const { data, error } = await client
      .from(IMOVEIS_TABLE)
      .select('*')
      .neq('status', 'oculto')
      .order('destaque', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return fail(translateSupabaseError(error, 'list'));
    return ok(sortPublicImoveis(/** @type {Imovel[]} */ (data ?? [])));
  } catch (error) {
    return fail(error);
  }
}

/**
 * Lista todos os imóveis para o painel administrativo (inclui `oculto`),
 * ordenados por `created_at DESC`. Limite de segurança: 100 registros.
 *
 * @param {{ limit?: number }} [options]
 * @returns {Promise<ServiceResult<Imovel[]>>}
 */
export async function listAdminImoveis(options = {}) {
  try {
    const client = requireClient();
    const requested = Number(options.limit);
    const limit = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), ADMIN_LIST_LIMIT) : ADMIN_LIST_LIMIT;

    const { data, error } = await client
      .from(IMOVEIS_TABLE)
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return fail(translateSupabaseError(error, 'list'));
    return ok(/** @type {Imovel[]} */ (data ?? []));
  } catch (error) {
    return fail(error);
  }
}

/**
 * Busca um imóvel pelo UUID.
 * @param {string} id UUID do imóvel.
 * @returns {Promise<ServiceResult<Imovel>>}
 */
export async function getImovelById(id) {
  try {
    const client = requireClient();
    assert(isUuid(id), 'Identificador de imóvel inválido.', 'INVALID_ID', 'id');

    const { data, error } = await client.from(IMOVEIS_TABLE).select('*').eq('id', id).maybeSingle();
    if (error) return fail(translateSupabaseError(error, 'get'));
    if (!data) {
      return fail(new ImoveisServiceError('Imóvel não encontrado. Ele pode ter sido excluído.', { code: 'NOT_FOUND' }));
    }
    return ok(/** @type {Imovel} */ (data));
  } catch (error) {
    return fail(error);
  }
}

// -----------------------------------------------------------------------------
// Escrita (criar / atualizar / excluir)
// -----------------------------------------------------------------------------

/**
 * Cria ou atualiza um imóvel completo.
 * - Em cadastro novo, envie `id` gerado por `crypto.randomUUID()` (mesmo UUID
 *   usado na pasta das fotos em `imoveis/{imovel_id}/...`).
 * - Em edição, envie o `id` existente; o registro é atualizado via `upsert`.
 * - Erro `23505` (código/slug duplicado) é traduzido em pt-BR.
 *
 * @param {ImovelInput} payload
 * @returns {Promise<ServiceResult<Imovel>>}
 */
export async function upsertImovel(payload = /** @type {any} */ ({})) {
  try {
    const client = requireClient();
    const row = buildImovelPayload(payload);
    const { data, error } = await client
      .from(IMOVEIS_TABLE)
      .upsert(row, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) return fail(translateSupabaseError(error, 'upsert'));
    return ok(/** @type {Imovel} */ (data));
  } catch (error) {
    return fail(error);
  }
}

/**
 * Atualiza parcialmente um imóvel (ex.: `{ destaque: true }`,
 * `{ status: 'vendido' }`, `{ imagens: [...] }`).
 *
 * @param {string} id UUID do imóvel.
 * @param {Partial<ImovelInput>} patch Campos a alterar.
 * @returns {Promise<ServiceResult<Imovel>>}
 */
export async function patchImovel(id, patch = {}) {
  try {
    const client = requireClient();
    assert(isUuid(id), 'Identificador de imóvel inválido.', 'INVALID_ID', 'id');
    const changes = buildImovelPatch(patch);

    const { data, error } = await client
      .from(IMOVEIS_TABLE)
      .update(changes)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return fail(translateSupabaseError(error, 'patch'));
    return ok(/** @type {Imovel} */ (data));
  } catch (error) {
    return fail(error);
  }
}

// -----------------------------------------------------------------------------
// Storage (fotos)
// -----------------------------------------------------------------------------

/**
 * Monta o caminho padronizado da foto no bucket:
 * `imoveis/{imovel_id}/{timestamp}-{nome-sanitizado}.{ext}`.
 *
 * @param {string} imovelId UUID do imóvel.
 * @param {string} sanitizedName Nome já sanitizado (sem extensão).
 * @param {'webp'|'jpg'} [extension='webp']
 * @returns {string}
 */
export function buildPhotoPath(imovelId, sanitizedName, extension = 'webp') {
  const safeName = sanitizeFileName(sanitizedName, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `imoveis/${imovelId}/${Date.now()}-${suffix}-${safeName}.${extension}`;
}

/**
 * Comprime a foto no navegador (WebP ≤ 1600 px; fallback JPEG) e envia para o
 * bucket `imoveis-fotos` com `cacheControl: '31536000'` (1 ano).
 *
 * @param {string} imovelId UUID do imóvel (mesmo `id` usado no cadastro novo).
 * @param {File} file Arquivo original escolhido pelo usuário.
 * @param {{ caption?: string }} [options]
 * @returns {Promise<ServiceResult<{ url: string, path: string, caption: string, mimeType: string, sizeBytes: number, width: number, height: number, originalName: string, usedJpegFallback: boolean }>>}
 */
export async function uploadImovelPhoto(imovelId, file, options = {}) {
  try {
    const client = requireClient();
    assert(isUuid(imovelId), 'Identificador de imóvel inválido para o upload.', 'INVALID_ID', 'imovelId');

    const processed = await compressImageToWebP(file);
    const path = buildPhotoPath(imovelId, processed.sanitizedName, processed.extension);

    const { error: uploadError } = await client.storage.from(IMOVEIS_BUCKET).upload(path, processed.blob, {
      cacheControl: '31536000',
      contentType: processed.mimeType,
      upsert: false,
    });
    if (uploadError) return fail(translateSupabaseError(uploadError, 'upload'));

    const { data: publicUrlData } = client.storage.from(IMOVEIS_BUCKET).getPublicUrl(path);
    const url = String(publicUrlData?.publicUrl ?? '');
    if (!url) {
      return fail(new ImoveisServiceError('Não foi possível obter a URL pública da foto enviada.', { code: 'PUBLIC_URL_ERROR' }));
    }

    return ok({
      url,
      path,
      caption: String(options.caption ?? '').trim(),
      mimeType: processed.mimeType,
      sizeBytes: processed.sizeBytes,
      width: processed.width,
      height: processed.height,
      originalName: processed.originalName,
      usedJpegFallback: processed.usedJpegFallback,
    });
  } catch (error) {
    return fail(error);
  }
}

/**
 * Remove um ou mais arquivos do bucket `imoveis-fotos` (em lotes de 100).
 * Caminhos vazios/duplicados são ignorados; lista vazia retorna sucesso.
 *
 * @param {string|string[]} paths Caminho(s) relativo(s) dentro do bucket.
 * @returns {Promise<ServiceResult<string[]>>} `data` = lista de paths solicitada.
 */
export async function removeStoragePaths(paths) {
  try {
    const client = requireClient();
    const rawList = Array.isArray(paths) ? paths : [paths];
    const unique = [...new Set(rawList.map((item) => String(item ?? '').trim()).filter(Boolean))];
    if (unique.length === 0) return ok([]);

    for (let index = 0; index < unique.length; index += 100) {
      const chunk = unique.slice(index, index + 100);
      const { error } = await client.storage.from(IMOVEIS_BUCKET).remove(chunk);
      if (error) return fail(translateSupabaseError(error, 'storage-remove'));
    }

    return ok(unique);
  } catch (error) {
    return fail(error);
  }
}

/**
 * Exclui um imóvel e suas fotos no Storage (ordem segura: Storage primeiro,
 * depois o registro no Postgres, para não deixar arquivos órfãos).
 * Se a remoção no Storage falhar parcialmente, o imóvel ainda é excluído do
 * banco e o aviso é retornado em `data.warnings`.
 *
 * @param {Pick<Imovel, 'id'> & { imagens?: ImovelFoto[] } | string} imovel Imóvel completo ou UUID.
 * @returns {Promise<ServiceResult<{ id: string, removedPhotoPaths: string[], warnings: string[] }>>}
 */
export async function deleteImovelWithPhotos(imovel) {
  try {
    const client = requireClient();
    const id = typeof imovel === 'string' ? imovel.trim() : String(imovel?.id ?? '').trim();
    assert(isUuid(id), 'Identificador de imóvel inválido.', 'INVALID_ID', 'id');

    /** @type {ImovelFoto[]} */
    let imagens = typeof imovel === 'object' && imovel && Array.isArray(imovel.imagens) ? imovel.imagens : [];

    // Quando recebe apenas o UUID, busca a galeria no banco antes de excluir.
    if (typeof imovel === 'string') {
      const fetched = await getImovelById(id);
      if (fetched.error) return fail(fetched.error);
      imagens = Array.isArray(fetched.data?.imagens) ? fetched.data.imagens : [];
    }

    const paths = [...new Set(imagens.map((foto) => String(foto?.path ?? '').trim()).filter(Boolean))];
    /** @type {string[]} */
    const warnings = [];

    if (paths.length > 0) {
      const removal = await removeStoragePaths(paths);
      if (removal.error) warnings.push(removal.error.message);
    }

    const { error } = await client.from(IMOVEIS_TABLE).delete().eq('id', id);
    if (error) return fail(translateSupabaseError(error, 'delete'));

    return ok({ id, removedPhotoPaths: paths, warnings });
  } catch (error) {
    return fail(error);
  }
}
