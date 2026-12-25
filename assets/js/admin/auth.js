/**
 * Autenticação do painel administrativo — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Camada fina sobre o Supabase Auth (`@supabase/supabase-js` v2) usado pelo
 * `/admin`. Stack zero-build: ES Module nativo, sem bundler.
 *
 * Convenção: nenhuma função lança exceção para o chamador. Todas retornam
 * objetos com `error` (`AuthError | null`) contendo mensagem amigável em pt-BR.
 *
 * Exporta:
 * - `getSession()`            → sessão atual persistida (usada no guard do router)
 * - `signIn(email, password)` → login por e-mail/senha (`signInWithPassword`)
 * - `signOut()`               → encerra a sessão
 * - `onAuthStateChange(cb)`   → listener de login/logout/expiração (retorna unsubscribe)
 * - `signInWithPassword`      → alias de `signIn`
 * - `getCurrentUser()`, `isAuthenticated()`, `translateAuthError()`, `AuthError`
 *
 * @module admin/auth
 */

import { getSupabaseClient, getSupabaseConfig } from '/assets/js/supabase-client.js';

/** Mensagem padrão quando o Supabase ainda não está configurado. */
const NOT_CONFIGURED_MESSAGE =
  'O painel ainda não está conectado ao servidor. Verifique a configuração do Supabase.';

/**
 * Erro de autenticação com mensagem pronta para exibição em pt-BR.
 */
export class AuthError extends Error {
  /**
   * @param {string} message Mensagem amigável em pt-BR.
   * @param {{ code?: string, cause?: unknown }} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = 'AuthError';
    /** @type {string} Código técnico (ex.: `'INVALID_CREDENTIALS'`, `'NETWORK_ERROR'`). */
    this.code = options.code ?? 'UNKNOWN';
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

/**
 * Traduz erros do Supabase Auth (ou de rede) para mensagens claras em pt-BR.
 *
 * @param {unknown} error Erro original do Supabase, `AuthError` ou exceção de rede.
 * @returns {AuthError}
 */
export function translateAuthError(error) {
  if (error instanceof AuthError) return error;

  const source = /** @type {any} */ (error ?? {});
  const code = String(source.code ?? source.error_code ?? '').trim().toLowerCase();
  const status = Number(source.status ?? source.statusCode ?? 0);
  const rawMessage = String(
    source.message ?? source.msg ?? source.error_description ?? (typeof error === 'string' ? error : '') ?? '',
  );
  const haystack = `${rawMessage} ${String(source.error ?? '')}`.toLowerCase();

  const meta = (fallbackCode) => ({
    code: code || fallbackCode,
    cause: error,
  });

  // --- Configuração ausente ------------------------------------------------
  if (code === 'not_configured') {
    return new AuthError(NOT_CONFIGURED_MESSAGE, meta('NOT_CONFIGURED'));
  }

  // --- Rede / disponibilidade ----------------------------------------------
  if (
    status === 0 ||
    /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected|err_name_not_resolved|timeout|timed out|aborterror/.test(
      haystack,
    )
  ) {
    return new AuthError('Sem conexão com o servidor. Verifique sua internet e tente novamente.', meta('NETWORK_ERROR'));
  }

  // --- Credenciais ---------------------------------------------------------
  if (
    code === 'invalid_credentials' ||
    code === 'invalid_grant' ||
    /invalid login credentials|invalid credentials/.test(haystack)
  ) {
    return new AuthError('E-mail ou senha incorretos.', meta('INVALID_CREDENTIALS'));
  }

  if (code === 'user_not_found' || /user not found/.test(haystack)) {
    // Mesma mensagem de credenciais inválidas para não revelar e-mails cadastrados.
    return new AuthError('E-mail ou senha incorretos.', meta('INVALID_CREDENTIALS'));
  }

  if (code === 'email_not_confirmed' || /email not confirmed/.test(haystack)) {
    return new AuthError(
      'Este e-mail ainda não foi confirmado. Fale com o administrador do sistema.',
      meta('EMAIL_NOT_CONFIRMED'),
    );
  }

  if (code === 'user_banned' || /user is banned|user has been banned/.test(haystack)) {
    return new AuthError('Esta conta está bloqueada. Fale com o administrador do sistema.', meta('USER_BANNED'));
  }

  // --- Limite de tentativas ------------------------------------------------
  if (
    status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'too_many_requests' ||
    /rate limit|too many requests|email rate limit/.test(haystack)
  ) {
    return new AuthError(
      'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.',
      meta('RATE_LIMITED'),
    );
  }

  // --- Validação de dados --------------------------------------------------
  if (code === 'email_address_invalid' || code === 'validation_failed' || /invalid email|unable to validate email/.test(haystack)) {
    return new AuthError('Informe um e-mail válido.', meta('VALIDATION'));
  }

  if (code === 'weak_password' || /password should be at least|weak password/.test(haystack)) {
    return new AuthError('A senha informada é inválida.', meta('WEAK_PASSWORD'));
  }

  if (code === 'signup_disabled' || /signups not allowed|signup is disabled/.test(haystack)) {
    return new AuthError(
      'O cadastro público está desativado. Use a conta de administrador.',
      meta('SIGNUP_DISABLED'),
    );
  }

  // --- Sessão expirada / token inválido ------------------------------------
  if (
    status === 401 ||
    code === 'session_not_found' ||
    code === 'refresh_token_not_found' ||
    code === 'bad_jwt' ||
    code === 'invalid_token' ||
    /jwt expired|token is expired|invalid token|session.*not found|refresh token/.test(haystack)
  ) {
    return new AuthError('Sua sessão expirou. Entre novamente no painel.', meta('SESSION_EXPIRED'));
  }

  // --- Sem permissão -------------------------------------------------------
  if (status === 403 || code === 'not_admin' || /not authorized|forbidden/.test(haystack)) {
    return new AuthError('Você não tem permissão para acessar o painel.', meta('FORBIDDEN'));
  }

  return new AuthError('Não foi possível concluir a operação. Tente novamente.', meta('UNKNOWN'));
}

/**
 * Retorna o cliente Supabase ou lança `AuthError` em pt-BR se não configurado.
 * @returns {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient}
 * @throws {AuthError}
 */
function requireAuthClient() {
  const client = getSupabaseClient();
  if (!client) {
    const config = getSupabaseConfig();
    throw new AuthError(NOT_CONFIGURED_MESSAGE, {
      code: 'NOT_CONFIGURED',
      cause: config?.error ?? undefined,
    });
  }
  return client;
}

/**
 * Valida o formato do e-mail (checagem leve; a validação definitiva é do servidor).
 * @param {string} email
 * @returns {boolean}
 */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Retorna a sessão persistida atual (usada pelo guard do router).
 * Nunca lança exceção.
 *
 * @returns {Promise<{ session: import('https://esm.sh/@supabase/supabase-js@2').Session | null, error: AuthError | null }>}
 */
export async function getSession() {
  try {
    const client = requireAuthClient();
    const { data, error } = await client.auth.getSession();
    if (error) return { session: null, error: translateAuthError(error) };
    return { session: data?.session ?? null, error: null };
  } catch (error) {
    return { session: null, error: translateAuthError(error) };
  }
}

/**
 * Indica se há sessão autenticada válida no momento.
 * @returns {Promise<boolean>}
 */
export async function isAuthenticated() {
  const { session } = await getSession();
  return Boolean(session?.user);
}

/**
 * Autentica o administrador com e-mail e senha (`signInWithPassword`).
 * Validações locais e erros do Supabase são traduzidos para pt-BR.
 *
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{
 *   session: import('https://esm.sh/@supabase/supabase-js@2').Session | null,
 *   user: import('https://esm.sh/@supabase/supabase-js@2').User | null,
 *   error: AuthError | null
 * }>}
 */
export async function signIn(email, password) {
  const cleanEmail = String(email ?? '').trim();
  const rawPassword = String(password ?? '');

  if (!cleanEmail && !rawPassword) {
    return { session: null, user: null, error: new AuthError('Informe seu e-mail e sua senha.', { code: 'VALIDATION' }) };
  }
  if (!cleanEmail) {
    return { session: null, user: null, error: new AuthError('Informe seu e-mail.', { code: 'VALIDATION' }) };
  }
  if (!isValidEmail(cleanEmail)) {
    return { session: null, user: null, error: new AuthError('Informe um e-mail válido.', { code: 'VALIDATION' }) };
  }
  if (!rawPassword) {
    return { session: null, user: null, error: new AuthError('Informe sua senha.', { code: 'VALIDATION' }) };
  }

  try {
    const client = requireAuthClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password: rawPassword,
    });
    if (error) return { session: null, user: null, error: translateAuthError(error) };
    if (!data?.session) {
      return {
        session: null,
        user: data?.user ?? null,
        error: new AuthError('Não foi possível iniciar sua sessão. Tente novamente.', { code: 'NO_SESSION' }),
      };
    }
    return { session: data.session, user: data.user ?? data.session.user ?? null, error: null };
  } catch (error) {
    return { session: null, user: null, error: translateAuthError(error) };
  }
}

/**
 * Alias de `signIn` (nome usado pelo contrato do PRD: `signInWithPassword`).
 * @type {typeof signIn}
 */
export const signInWithPassword = signIn;

/**
 * Encerra a sessão do administrador.
 * - Fluxo normal: `signOut()` global (revoga a sessão no Supabase) + limpeza local.
 * - Fallback offline: se o servidor não responder, tenta `signOut({ scope: 'local' })`
 *   para garantir que o estado local seja limpo; nesse caso retorna `warning`
 *   (sem `error`) para a UI avisar que a revogação no servidor não foi confirmada.
 *
 * @returns {Promise<{ error: AuthError | null, warning: string | null }>}
 */
export async function signOut() {
  const client = getSupabaseClient();
  if (!client) return { error: null, warning: null };

  const clearLocalSession = async () => {
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch {
      /* ignore */
    }
    try {
      const { data } = await client.auth.getSession();
      return !data?.session;
    } catch {
      return false;
    }
  };

  try {
    const { error } = await client.auth.signOut();
    if (!error) return { error: null, warning: null };

    if (await clearLocalSession()) {
      return {
        error: null,
        warning: 'Não foi possível contatar o servidor. A sessão foi encerrada apenas neste dispositivo.',
      };
    }
    return { error: translateAuthError(error), warning: null };
  } catch (error) {
    if (await clearLocalSession()) {
      return {
        error: null,
        warning: 'Não foi possível contatar o servidor. A sessão foi encerrada apenas neste dispositivo.',
      };
    }
    return { error: translateAuthError(error), warning: null };
  }
}

/**
 * Assina mudanças de estado da autenticação (`SIGNED_IN`, `SIGNED_OUT`,
 * `TOKEN_REFRESHED`, `USER_UPDATED` etc.). O callback é sempre invocado de
 * forma assíncrona (fora do lock interno do `supabase-js`), evitando deadlocks
 * caso o chamador consulte o Supabase dentro do listener.
 *
 * @param {(event: string, session: import('https://esm.sh/@supabase/supabase-js@2').Session | null) => void} callback
 * @returns {() => void} Função para cancelar a assinatura.
 */
export function onAuthStateChange(callback) {
  if (typeof callback !== 'function') return () => {};
  const client = getSupabaseClient();
  if (!client) return () => {};

  const { data } = client.auth.onAuthStateChange((event, session) => {
    setTimeout(() => {
      try {
        callback(event, session ?? null);
      } catch {
        /* nunca deixar um erro do listener derrubar o SDK */
      }
    }, 0);
  });

  return () => {
    try {
      data?.subscription?.unsubscribe?.();
    } catch {
      /* ignore */
    }
  };
}

/**
 * Retorna o usuário autenticado atual (ou `null`).
 * @returns {Promise<{ user: import('https://esm.sh/@supabase/supabase-js@2').User | null, error: AuthError | null }>}
 */
export async function getCurrentUser() {
  const { session, error } = await getSession();
  if (error) return { user: null, error };
  return { user: session?.user ?? null, error: null };
}
