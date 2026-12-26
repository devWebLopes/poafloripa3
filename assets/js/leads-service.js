/**
 * Camada de serviços de leads — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Acesso a `public.leads` (Supabase). Stack zero-build: ES Module nativo, sem
 * bundler. Mesma convenção de `imoveis-service.js`: funções assíncronas
 * retornam `{ data, error }` e não lançam exceção para o chamador.
 *
 * Segurança (RLS): `anon` apenas INSERE; leitura/atualização/exclusão exigem
 * sessão autenticada (o proprietário único). Dados de terceiros nunca são
 * expostos publicamente.
 *
 * Regras de negócio:
 * - `tipo`: 'newsletter' (e-mail obrigatório + consentimento) ou 'contato'
 *   (nome + telefone, consentimento por legítimo interesse).
 * - `origem`: fonte do lead (newsletter, consultoria, imovel-modal, rodape-*).
 * - `status`: 'novo' → 'em_andamento' → 'convertido' | 'descartado' (gestão admin).
 * - `imovel_codigo`: extraído do assunto quando a solicitação vem do modal de imóvel.
 *
 * @module leads-service
 */

import { getSupabaseClient, isSupabaseConfigured } from '/assets/js/supabase-client.js';
import {
  ImoveisServiceError,
  isUuid,
  normalizeSearchText,
  translateSupabaseError,
} from '/assets/js/imoveis-service.js';

export { isSupabaseConfigured };

/** Nome da tabela no schema `public`. */
export const LEADS_TABLE = 'leads';

/** Limite de segurança da consulta administrativa (D7). */
export const LEADS_LIST_LIMIT = 100;

/** Tipos de lead (discriminador). */
export const TIPOS_LEAD = Object.freeze(['newsletter', 'contato']);

/** Origens válidas de um lead. */
export const ORIGENS_LEAD = Object.freeze([
  'newsletter',
  'consultoria',
  'imovel-modal',
  'rodape-cadastre',
  'rodape-encomende',
  'rodape-contato',
  'site',
]);

/** Valores internos válidos de status do lead. */
export const STATUS_LEAD = Object.freeze(['novo', 'em_andamento', 'convertido', 'descartado']);

/** Rótulos em pt-BR para exibição na UI. */
export const STATUS_LEAD_LABELS = Object.freeze({
  novo: 'Novo',
  em_andamento: 'Em andamento',
  convertido: 'Convertido',
  descartado: 'Descartado',
});

/** Rótulos em pt-BR do tipo de lead. */
export const TIPO_LEAD_LABELS = Object.freeze({
  newsletter: 'Newsletter',
  contato: 'Contato',
});

/** Rótulos em pt-BR da origem (atribuição). */
export const ORIGEM_LEAD_LABELS = Object.freeze({
  newsletter: 'Newsletter',
  consultoria: 'Consultoria',
  'imovel-modal': 'Modal do imóvel',
  'rodape-cadastre': 'Rodapé — Cadastre seu imóvel',
  'rodape-encomende': 'Rodapé — Encomende seu imóvel',
  'rodape-contato': 'Rodapé — Fale conosco',
  site: 'Site',
});

/**
 * @typedef {Object} Lead
 * @property {string} id UUID do lead.
 * @property {'newsletter'|'contato'} tipo Tipo do lead.
 * @property {string} nome Nome completo.
 * @property {string|null} email E-mail (obrigatório apenas em `newsletter`).
 * @property {string} telefone Telefone/WhatsApp.
 * @property {string|null} assunto Assunto da solicitação (apenas `contato`).
 * @property {string|null} imovel_codigo Código do imóvel relacionado.
 * @property {string} origem Fonte do lead.
 * @property {'novo'|'em_andamento'|'convertido'|'descartado'} status Status do lead.
 * @property {string} observacoes Anotações internas do corretor.
 * @property {boolean} consentimento Consentimento LGPD.
 * @property {string} criado_em Timestamp ISO de criação.
 * @property {string} atualizado_em Timestamp ISO de atualização.
 */

/**
 * @typedef {Object} LeadInput
 * @property {'newsletter'|'contato'} tipo
 * @property {string} nome
 * @property {string|null} [email]
 * @property {string} telefone
 * @property {string|null} [assunto]
 * @property {string|null} [imovel_codigo]
 * @property {string} [origem]
 * @property {boolean} [consentimento]
 */

/**
 * @template T
 * @param {T} data
 * @returns {{ data: T, error: null }}
 */
function ok(data) {
  return { data, error: null };
}

/**
 * @param {unknown} error
 * @param {'lead-create'|'lead-list'|'lead-patch'|'lead-delete'} context
 * @returns {{ data: null, error: ImoveisServiceError }}
 */
function fail(error, context) {
  if (error instanceof ImoveisServiceError) {
    return { data: null, error };
  }
  return { data: null, error: translateSupabaseError(error, context) };
}

/**
 * @returns {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient}
 * @throws {ImoveisServiceError}
 */
function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new ImoveisServiceError(
      'Não foi possível enviar agora. Tente novamente em instantes.',
      { code: 'NOT_CONFIGURED' },
    );
  }
  return client;
}

// -----------------------------------------------------------------------------
// Helpers de validação e normalização
// -----------------------------------------------------------------------------

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Remove todos os caracteres não numéricos (para link `wa.me`/validação).
 * @param {unknown} value
 * @returns {string}
 */
export function digitsOnly(value) {
  return String(value ?? '').replace(/\D/g, '');
}

/**
 * @param {unknown} condition
 * @param {string} message
 * @param {string} [field]
 */
function assert(condition, message, field = null) {
  if (!condition) {
    throw new ImoveisServiceError(message, { code: 'VALIDATION', field });
  }
}

/**
 * @param {unknown} value
 * @param {string} field
 * @param {string} message
 * @returns {string}
 */
function readRequiredText(value, field, message) {
  const text = String(value ?? '').trim();
  assert(text.length > 0, message, field);
  return text;
}

/**
 * Lê e valida o telefone (mantém o valor formatado, exige 8..20 dígitos).
 * @param {unknown} value
 * @returns {string}
 */
function readTelefone(value) {
  const text = String(value ?? '').trim();
  const digits = digitsOnly(text);
  assert(
    digits.length >= 8 && digits.length <= 20,
    'Informe um telefone válido com DDD.',
    'telefone',
  );
  return text;
}

/**
 * Lê e valida o e-mail conforme o tipo do lead (obrigatório em `newsletter`).
 * @param {unknown} value
 * @param {'newsletter'|'contato'} tipo
 * @returns {string|null}
 */
function readEmail(value, tipo) {
  const text = String(value ?? '').trim();
  if (!text) {
    assert(tipo !== 'newsletter', 'Informe um e-mail válido.', 'email');
    return null;
  }
  assert(EMAIL_PATTERN.test(text), 'Informe um e-mail válido.', 'email');
  return text;
}

/**
 * Converte o payload do formulário no objeto aceito por `public.leads`.
 * Lança `ImoveisServiceError` (código `'VALIDATION'`) com `.field` apontando o
 * campo inválido.
 *
 * @param {LeadInput} input
 * @returns {Record<string, unknown>}
 * @throws {ImoveisServiceError}
 */
export function buildLeadPayload(input = {}) {
  const source = /** @type {Record<string, any>} */ (input ?? {});

  const tipo = String(source.tipo ?? '').trim();
  assert(TIPOS_LEAD.includes(tipo), 'Tipo de lead inválido.', 'tipo');

  const nome = readRequiredText(source.nome, 'nome', 'Informe seu nome completo.').slice(0, 120);
  const email = readEmail(source.email, /** @type {'newsletter'|'contato'} */ (tipo));
  const telefone = readTelefone(source.telefone);

  const assuntoRaw = String(source.assunto ?? '').trim();
  const assunto = assuntoRaw ? assuntoRaw.slice(0, 300) : null;

  const imovelCodigoRaw = String(source.imovel_codigo ?? '').trim();
  const imovel_codigo = imovelCodigoRaw ? imovelCodigoRaw.slice(0, 80) : null;

  const origemRaw = String(source.origem ?? 'site').trim();
  const origem = ORIGENS_LEAD.includes(origemRaw) ? origemRaw : 'site';

  const payload = {
    tipo,
    nome,
    email,
    telefone,
    assunto,
    imovel_codigo,
    origem,
    consentimento: Boolean(source.consentimento),
  };

  return payload;
}

// -----------------------------------------------------------------------------
// Escrita pública (anon) — site público
// -----------------------------------------------------------------------------

/**
 * Cria um lead a partir do site público (chave `anon`; RLS permite INSERT).
 * O `status` é sempre `'novo'` na criação (não aceita sobrescrita).
 *
 * @param {LeadInput} payload
 * @returns {Promise<{ data: Lead | null, error: ImoveisServiceError | null }>}
 */
export async function createLead(payload = /** @type {any} */ ({})) {
  try {
    const client = requireClient();
    const row = buildLeadPayload(payload);
    row.status = 'novo';

    // Gravar SEM `.select()`: `INSERT ... RETURNING` exige uma política de SELECT
    // no RLS, e `anon` não a possui por segurança (leads são privados — PRD §3.1).
    // Um INSERT simples não pede a linha de volta, então não esbarra no erro 42501.
    const { error } = await client.from(LEADS_TABLE).insert(row);

    if (error) return fail(error, 'lead-create');
    return ok(null);
  } catch (error) {
    return fail(error, 'lead-create');
  }
}

// -----------------------------------------------------------------------------
// Leitura e gestão (authenticated) — painel admin
// -----------------------------------------------------------------------------

/**
 * Lista os leads para o painel administrativo, ordenados por `criado_em DESC`.
 * Limite de segurança: 100 registros.
 *
 * @param {{ limit?: number }} [options]
 * @returns {Promise<{ data: Lead[] | null, error: ImoveisServiceError | null }>}
 */
export async function listLeads(options = {}) {
  try {
    const client = requireClient();
    const requested = Number(options.limit);
    const limit = Number.isFinite(requested) && requested > 0 ? Math.min(Math.floor(requested), LEADS_LIST_LIMIT) : LEADS_LIST_LIMIT;

    const { data, error } = await client
      .from(LEADS_TABLE)
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(limit);

    if (error) return fail(error, 'lead-list');
    return ok(/** @type {Lead[]} */ (data ?? []));
  } catch (error) {
    return fail(error, 'lead-list');
  }
}

/**
 * Atualiza o status de um lead (gestão do funil no admin).
 * @param {string} id UUID do lead.
 * @param {'novo'|'em_andamento'|'convertido'|'descartado'} status
 * @returns {Promise<{ data: Lead | null, error: ImoveisServiceError | null }>}
 */
export async function patchLeadStatus(id, status) {
  try {
    const client = requireClient();
    assert(isUuid(id), 'Identificador de lead inválido.', 'id');
    assert(STATUS_LEAD.includes(status), 'Selecione um status válido para o lead.', 'status');

    const { data, error } = await client
      .from(LEADS_TABLE)
      .update({ status: String(status) })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return fail(error, 'lead-patch');
    return ok(/** @type {Lead} */ (data));
  } catch (error) {
    return fail(error, 'lead-patch');
  }
}

/**
 * Atualiza as observações internas de um lead (anotações do corretor).
 * @param {string} id UUID do lead.
 * @param {string} observacoes
 * @returns {Promise<{ data: Lead | null, error: ImoveisServiceError | null }>}
 */
export async function patchLeadObservacoes(id, observacoes) {
  try {
    const client = requireClient();
    assert(isUuid(id), 'Identificador de lead inválido.', 'id');
    const observacoesText = String(observacoes ?? '').trim().slice(0, 2000);

    const { data, error } = await client
      .from(LEADS_TABLE)
      .update({ observacoes: observacoesText })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return fail(error, 'lead-patch');
    return ok(/** @type {Lead} */ (data));
  } catch (error) {
    return fail(error, 'lead-patch');
  }
}

/**
 * Exclui um lead (administrativo, irreversível).
 * @param {string} id UUID do lead.
 * @returns {Promise<{ data: { id: string } | null, error: ImoveisServiceError | null }>}
 */
export async function deleteLead(id) {
  try {
    const client = requireClient();
    assert(isUuid(id), 'Identificador de lead inválido.', 'id');

    const { error } = await client.from(LEADS_TABLE).delete().eq('id', id);
    if (error) return fail(error, 'lead-delete');

    return ok({ id });
  } catch (error) {
    return fail(error, 'lead-delete');
  }
}

/**
 * Normaliza texto para busca instantânea (minúsculas, sem acentos).
 * Reexportado por conveniência na view de leads.
 */
export { normalizeSearchText };
