/**
 * View de login do painel administrativo — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Rota: `/admin/login` (rota pública; usuário autenticado é redirecionado pelo
 * router para `/admin`).
 *
 * Visual: Dark Navy (`pool-abyss` / `pool-deep`) + glassmorphism (`.admin-glass`)
 * com acentos `pool` (#00B4D8), logo oficial em `/assets/img/...` e suporte a
 * `prefers-reduced-motion` (regras em `admin/index.html`).
 *
 * Contrato com o router (`assets/js/admin/router.js`):
 *   - exporta `render(context)`;
 *   - `context` = `{ container, params, query, path, redirect, navigate }`;
 *   - retorna uma função de limpeza (`destroy`) chamada ao trocar de rota.
 *
 * @module admin/views/login
 */

import { signIn, translateAuthError } from '/assets/js/admin/auth.js';
import { getSupabaseConfig, isSupabaseConfigured } from '/assets/js/supabase-client.js';
import { toast } from '/assets/js/admin/components/toast.js';

/** Título da rota (o router também define `document.title`). */
export const TITLE = 'Entrar — Painel Administrativo | Poa Floripa Imóveis';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Atualiza os ícones Lucide do documento, se a biblioteca estiver carregada.
 */
function refreshIcons() {
  const lucide = /** @type {any} */ (window).lucide;
  if (!lucide || typeof lucide.createIcons !== 'function') return;
  try {
    lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* ícones são decorativos */
  }
}

/**
 * Valida o campo de e-mail no cliente.
 * @param {string} value
 * @returns {string} Mensagem de erro (pt-BR) ou string vazia se válido.
 */
function validateEmail(value) {
  const email = value.trim();
  if (!email) return 'Informe seu e-mail.';
  if (!EMAIL_PATTERN.test(email)) return 'Informe um e-mail válido.';
  return '';
}

/**
 * Valida o campo de senha no cliente.
 * @param {string} value
 * @returns {string} Mensagem de erro (pt-BR) ou string vazia se válido.
 */
function validatePassword(value) {
  if (!value) return 'Informe sua senha.';
  return '';
}

/**
 * Retorna o HTML estático da tela de login (sem dados dinâmicos).
 * @returns {string}
 */
function loginTemplate() {
  return `
    <section class="admin-login relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-10 sm:px-6" data-part="admin-login" aria-labelledby="loginTitle">
      <!-- Brilhos decorativos (não interferem no layout nem no leitor de tela) -->
      <div class="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-pool/20 blur-3xl" aria-hidden="true"></div>
      <div class="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-pool-secondary/25 blur-3xl" aria-hidden="true"></div>

      <div class="relative z-10 w-full max-w-[26.5rem]">
        <div class="admin-glass rounded-3xl p-6 sm:p-8">
          <div class="flex flex-col items-center text-center">
            <img
              src="/assets/img/logo-poa-floripa-imoveis.png"
              alt="Poa Floripa Imóveis"
              width="720"
              height="148"
              class="h-10 w-auto sm:h-11"
            />
            <p class="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-pool">Acesso restrito</p>
            <h1 id="loginTitle" class="mt-2 break-words font-serif text-3xl font-medium leading-tight text-white sm:text-4xl">Painel Administrativo</h1>
            <p class="mt-2 max-w-sm text-sm leading-relaxed text-white/70">Entre com suas credenciais para gerenciar os imóveis publicados no site.</p>
          </div>

          <!-- Aviso: Supabase sem configuração -->
          <div
            id="loginConfigWarning"
            hidden
            class="mt-6 flex items-start gap-2.5 rounded-2xl border border-amber-300/40 bg-amber-400/10 px-4 py-3 text-sm leading-snug text-amber-50"
          >
            <i data-lucide="triangle-alert" class="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true"></i>
            <span id="loginConfigWarningText" class="min-w-0 break-words">O painel ainda não está conectado ao servidor. Verifique a configuração do Supabase.</span>
          </div>

          <!-- Alerta de erro do login -->
          <div
            id="loginAlert"
            hidden
            class="mt-6 flex items-start gap-2.5 rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm leading-snug text-red-50"
          >
            <i data-lucide="circle-alert" class="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true"></i>
            <span id="loginAlertText" class="min-w-0 break-words"></span>
          </div>

          <form id="loginForm" class="mt-7 space-y-5" novalidate autocomplete="on">
            <div>
              <label for="loginEmail" class="mb-2 block text-[11px] font-semibold uppercase tracking-[0.18em] text-white/75">E-mail</label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/55" aria-hidden="true">
                  <i data-lucide="mail" class="h-[18px] w-[18px]"></i>
                </span>
                <input
                  id="loginEmail"
                  name="email"
                  type="email"
                  inputmode="email"
                  autocomplete="username"
                  autocapitalize="none"
                  spellcheck="false"
                  required
                  placeholder="seu@email.com"
                  aria-describedby="loginEmailError"
                  class="admin-input admin-input--icon-left"
                />
              </div>
              <p id="loginEmailError" hidden class="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-300"></p>
            </div>

            <div>
              <label for="loginPassword" class="mb-2 block text-[11px] font-semibold uppercase tracking-[0.18em] text-white/75">Senha</label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/55" aria-hidden="true">
                  <i data-lucide="lock" class="h-[18px] w-[18px]"></i>
                </span>
                <input
                  id="loginPassword"
                  name="password"
                  type="password"
                  autocomplete="current-password"
                  required
                  placeholder="Digite sua senha"
                  aria-describedby="loginPasswordError"
                  class="admin-input admin-input--icon-both"
                />
                <button
                  id="loginPasswordToggle"
                  type="button"
                  aria-label="Mostrar senha"
                  aria-pressed="false"
                  class="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-white/65 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                >
                  <span id="loginPasswordToggleIcon" class="flex items-center justify-center" aria-hidden="true">
                    <i data-lucide="eye" class="h-[18px] w-[18px]"></i>
                  </span>
                </button>
              </div>
              <p id="loginPasswordError" hidden class="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-300"></p>
            </div>

            <button
              id="loginSubmit"
              type="submit"
              class="admin-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
            >
              <span id="loginSpinner" class="admin-spinner h-4 w-4" aria-hidden="true" hidden></span>
              <span id="loginSubmitLabel">Entrar</span>
            </button>
          </form>

          <div class="mt-6 flex flex-col items-center gap-2 border-t border-white/10 pt-5 text-center">
            <p class="text-xs text-white/55">Acesso exclusivo do administrador.</p>
            <a
              href="/"
              class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-pool-light underline-offset-4 transition hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
            >
              <i data-lucide="arrow-left" class="h-3.5 w-3.5" aria-hidden="true"></i>
              Voltar ao site
            </a>
          </div>
        </div>
      </div>
    </section>
  `;
}

/**
 * Renderiza a tela de login no contêiner fornecido pelo router.
 *
 * @param {{
 *   container: HTMLElement,
 *   params?: Record<string, string>,
 *   query?: URLSearchParams,
 *   path?: string,
 *   redirect?: string | null,
 *   navigate: (to: string, options?: { replace?: boolean }) => void | Promise<void>
 * }} context
 * @returns {() => void} Função de limpeza chamada pelo router ao sair da rota.
 */
export function render(context) {
  const { container, navigate } = context;

  container.innerHTML = loginTemplate();

  // --- Referências do DOM ----------------------------------------------------
  const section = /** @type {HTMLElement} */ (container.querySelector('[data-part="admin-login"]'));
  const form = /** @type {HTMLFormElement} */ (container.querySelector('#loginForm'));
  const emailInput = /** @type {HTMLInputElement} */ (container.querySelector('#loginEmail'));
  const passwordInput = /** @type {HTMLInputElement} */ (container.querySelector('#loginPassword'));
  const emailError = /** @type {HTMLElement} */ (container.querySelector('#loginEmailError'));
  const passwordError = /** @type {HTMLElement} */ (container.querySelector('#loginPasswordError'));
  const passwordToggle = /** @type {HTMLButtonElement} */ (container.querySelector('#loginPasswordToggle'));
  const passwordToggleIcon = /** @type {HTMLElement} */ (container.querySelector('#loginPasswordToggleIcon'));
  const submitButton = /** @type {HTMLButtonElement} */ (container.querySelector('#loginSubmit'));
  const submitLabel = /** @type {HTMLElement} */ (container.querySelector('#loginSubmitLabel'));
  const spinner = /** @type {HTMLElement} */ (container.querySelector('#loginSpinner'));
  const alertBox = /** @type {HTMLElement} */ (container.querySelector('#loginAlert'));
  const alertText = /** @type {HTMLElement} */ (container.querySelector('#loginAlertText'));
  const configWarning = /** @type {HTMLElement} */ (container.querySelector('#loginConfigWarning'));

  if (!form || !emailInput || !passwordInput || !submitButton) {
    container.innerHTML = '';
    return () => {};
  }

  const abortController = new AbortController();
  const { signal } = abortController;
  let submitting = false;
  let destroyed = false;

  // --- Aviso de configuração ausente ----------------------------------------
  let configured = true;
  try {
    configured = isSupabaseConfigured();
    if (!configured) {
      const config = getSupabaseConfig();
      configWarning.hidden = false;
      const errorText = String(config?.error ?? '').trim();
      const warningText = container.querySelector('#loginConfigWarningText');
      if (warningText) {
        warningText.textContent = errorText
          ? `O painel ainda não está conectado ao servidor. ${errorText}`
          : 'O painel ainda não está conectado ao servidor. Verifique a configuração do Supabase.';
      }
    }
  } catch {
    configured = false;
  }

  /**
   * Exibe a mensagem de erro geral (alerta no topo do formulário).
   * @param {string} message
   */
  function showAlert(message) {
    alertText.textContent = message;
    alertBox.hidden = false;
  }

  function clearAlert() {
    alertBox.hidden = true;
    alertText.textContent = '';
  }

  /**
   * Marca um campo com erro inline.
   * @param {HTMLInputElement} input
   * @param {HTMLElement} errorElement
   * @param {string} message
   */
  function setFieldError(input, errorElement, message) {
    errorElement.textContent = message;
    errorElement.hidden = !message;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', errorElement.id);
    } else {
      input.removeAttribute('aria-invalid');
      input.setAttribute('aria-describedby', errorElement.id);
    }
  }

  /**
   * Limpa os erros inline dos dois campos.
   */
  function clearFieldErrors() {
    setFieldError(emailInput, emailError, '');
    setFieldError(passwordInput, passwordError, '');
  }

  /**
   * Alterna o estado de carregamento do formulário/botão Entrar.
   * @param {boolean} isLoading
   */
  function setSubmitting(isLoading) {
    submitting = isLoading;
    submitButton.disabled = isLoading;
    submitButton.setAttribute('aria-busy', isLoading ? 'true' : 'false');
    spinner.hidden = !isLoading;
    submitLabel.textContent = isLoading ? 'Entrando…' : 'Entrar';
    emailInput.readOnly = isLoading;
    passwordInput.readOnly = isLoading;
    passwordToggle.disabled = isLoading;
    form.setAttribute('aria-busy', isLoading ? 'true' : 'false');
  }

  /**
   * Destino pós-login seguro: apenas subrotas internas de `/admin`
   * (nunca `/admin/login`, nunca URL externa ou protocol-relative).
   * @returns {string}
   */
  function getPostLoginTarget() {
    const candidate = String(context.redirect ?? '').trim();
    if (
      candidate &&
      candidate.startsWith('/admin') &&
      !candidate.startsWith('//') &&
      !candidate.startsWith('/admin/login') &&
      !/[\r\n]/.test(candidate)
    ) {
      return candidate;
    }
    return '/admin';
  }

  /**
   * Valida e-mail/senha no cliente, focando o primeiro campo inválido.
   * @returns {boolean} `true` se os campos estão válidos.
   */
  function validateFields() {
    const emailMessage = validateEmail(emailInput.value);
    const passwordMessage = validatePassword(passwordInput.value);

    setFieldError(emailInput, emailError, emailMessage);
    setFieldError(passwordInput, passwordError, passwordMessage);

    if (emailMessage) {
      emailInput.focus();
      return false;
    }
    if (passwordMessage) {
      passwordInput.focus();
      return false;
    }
    return true;
  }

  // --- Eventos ---------------------------------------------------------------
  emailInput.addEventListener(
    'input',
    () => {
      if (emailInput.getAttribute('aria-invalid') === 'true') setFieldError(emailInput, emailError, '');
      if (!alertBox.hidden) clearAlert();
    },
    { signal },
  );

  passwordInput.addEventListener(
    'input',
    () => {
      if (passwordInput.getAttribute('aria-invalid') === 'true') setFieldError(passwordInput, passwordError, '');
      if (!alertBox.hidden) clearAlert();
    },
    { signal },
  );

  passwordToggle.addEventListener(
    'click',
    () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      passwordToggle.setAttribute('aria-pressed', isHidden ? 'true' : 'false');
      passwordToggle.setAttribute('aria-label', isHidden ? 'Ocultar senha' : 'Mostrar senha');
      // Ícone estático (sem interpolação de dados externos)
      passwordToggleIcon.innerHTML = isHidden
        ? '<i data-lucide="eye-off" class="h-[18px] w-[18px]"></i>'
        : '<i data-lucide="eye" class="h-[18px] w-[18px]"></i>';
      refreshIcons();
      // Mantém o foco no campo de senha para continuar digitando
      passwordInput.focus({ preventScroll: true });
    },
    { signal },
  );

  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault();
      if (submitting || destroyed) return;

      clearAlert();
      if (!validateFields()) return;

      setSubmitting(true);

      try {
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const { session, error } = await signIn(email, password);

        if (destroyed || signal.aborted) return;

        if (error) {
          showAlert(error.message);
          setSubmitting(false);

          // Direciona o foco/realce conforme o tipo de erro
          if (error.code === 'INVALID_CREDENTIALS') {
            passwordInput.setAttribute('aria-invalid', 'true');
            passwordInput.focus();
            if (typeof passwordInput.select === 'function') passwordInput.select();
          } else if (error.code === 'VALIDATION' && /e-mail/i.test(error.message)) {
            setFieldError(emailInput, emailError, error.message);
            emailInput.focus();
          } else if (error.code === 'VALIDATION' && /senha/i.test(error.message)) {
            setFieldError(passwordInput, passwordError, error.message);
            passwordInput.focus();
          } else if (error.code === 'NOT_CONFIGURED' || error.code === 'NETWORK_ERROR') {
            // Mantém o botão utilizável para nova tentativa
            submitButton.focus();
          }
          return;
        }

        if (session) {
          toast.success('Login realizado com sucesso.');
          // O botão permanece em estado de carregamento até a troca de rota.
          await navigate(getPostLoginTarget(), { replace: true });
          return;
        }

        showAlert('Não foi possível iniciar sua sessão. Tente novamente.');
        setSubmitting(false);
      } catch (unexpectedError) {
        if (destroyed || signal.aborted) return;
        showAlert(translateAuthError(unexpectedError).message);
        setSubmitting(false);
      }
    },
    { signal },
  );

  refreshIcons();

  // Foco inicial no e-mail em telas com teclado (evita abrir teclado no celular).
  try {
    const isDesktop = window.matchMedia('(min-width: 640px)').matches;
    if (isDesktop && section) emailInput.focus({ preventScroll: true });
  } catch {
    /* ignore */
  }

  return function destroy() {
    destroyed = true;
    abortController.abort();
  };
}

export default { render, TITLE };
