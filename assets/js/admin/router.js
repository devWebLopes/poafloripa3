/**
 * Roteador SPA do painel administrativo — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * History API pura (zero-build, ES Module nativo), cobrindo:
 *   - `/admin` e `/admin/` (normalizado para `/admin`) → view `list` (protegida)
 *   - `/admin/login`                                    → view `login` (pública)
 *   - `/admin/novo`                                     → view `form` modo `create` (protegida)
 *   - `/admin/editar/:id`                               → view `form` modo `edit` (protegida)
 *
 * Guard de autenticação (RF01):
 *   - deslogado em rota protegida → redireciona para `/admin/login`
 *     (com `?redirect=<caminho interno>` para voltar após o login);
 *   - logado em `/admin/login`    → redireciona para `/admin` (ou `?redirect` seguro);
 *   - `onAuthStateChange` redireciona para o login quando a sessão expira/encerra.
 *
 * Contrato das views:
 *   Cada módulo de view exporta `render(context)` (pode ser assíncrono) e pode
 *   retornar uma função de limpeza (`destroy`). Também é aceito `destroy()`
 *   exportado pelo módulo ou um `default` com `render`.
 *
 *   `context` = {
 *     container: HTMLElement,        // #adminView
 *     params: { id?: string },       // parâmetros da rota
 *     query: URLSearchParams,        // query string
 *     path: string,                  // caminho normalizado
 *     redirect: string | null,       // destino seguro pós-login (somente rota pública)
 *     route: { name, view, mode },
 *     navigate: (to, options?) => Promise<void>
 *   }
 *
 * Views `list` e `form` (Etapa 4 — T4.1/T4.3) já conectadas às views reais em
 * `/assets/js/admin/views/list.js` e `/assets/js/admin/views/form.js`.
 * Para substituir um carregador em runtime, use `registerView(name, loader)`.
 *
 * @module admin/router
 */

import { getSession, onAuthStateChange, signOut, translateAuthError } from '/assets/js/admin/auth.js';
import { toast } from '/assets/js/admin/components/toast.js';

const BASE_TITLE = 'Painel Administrativo | Poa Floripa Imóveis';
const LOGIN_PATH = '/admin/login';
const HOME_PATH = '/admin';

// -----------------------------------------------------------------------------
// Rotas
// -----------------------------------------------------------------------------

/**
 * Definição declarativa das rotas do painel.
 * `match(path)` retorna os parâmetros extraídos ou `null`.
 */
const ROUTES = Object.freeze([
  {
    name: 'login',
    view: 'login',
    public: true,
    title: 'Entrar — Painel Administrativo | Poa Floripa Imóveis',
    match: (path) => (path === LOGIN_PATH ? {} : null),
  },
  {
    name: 'list',
    view: 'list',
    public: false,
    title: 'Imóveis — Painel Administrativo | Poa Floripa Imóveis',
    match: (path) => (path === HOME_PATH ? {} : null),
  },
  {
    name: 'leads',
    view: 'leads',
    public: false,
    title: 'Leads — Painel Administrativo | Poa Floripa Imóveis',
    match: (path) => (path === '/admin/leads' ? {} : null),
  },
  {
    name: 'new',
    view: 'form',
    mode: 'create',
    public: false,
    title: 'Novo imóvel — Painel Administrativo | Poa Floripa Imóveis',
    match: (path) => (path === '/admin/novo' ? {} : null),
  },
  {
    name: 'edit',
    view: 'form',
    mode: 'edit',
    public: false,
    title: 'Editar imóvel — Painel Administrativo | Poa Floripa Imóveis',
    match: (path) => {
      const match = /^\/admin\/editar\/([^/]+)$/.exec(path);
      if (!match) return null;
      return { id: safeDecodeURIComponent(match[1]) };
    },
  },
]);

/**
 * @param {string} value
 * @returns {string}
 */
function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Normaliza um caminho: remove query/hash, colapsa barras repetidas, remove a
 * barra final (exceto na raiz) e converte `/admin/index.html` em `/admin`.
 *
 * Exemplos:
 *   `/admin/`            → `/admin`
 *   `/admin/login/`      → `/admin/login`
 *   `/admin/editar/abc/` → `/admin/editar/abc`
 *   `/admin/index.html`  → `/admin`
 *
 * @param {string} value
 * @returns {string}
 */
export function normalizePath(value) {
  let raw = String(value ?? '/').trim();
  if (!raw) raw = '/';

  // URL absoluta → apenas o pathname
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      raw = new URL(raw).pathname;
    } catch {
      /* mantém o valor original */
    }
  }

  let path = raw.split('#')[0].split('?')[0] || '/';
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');

  // Entrada direta pelo arquivo físico do SPA
  if (path === '/admin/index.html' || path === '/admin/index.html/') {
    path = HOME_PATH;
  } else if (path.startsWith('/admin/index.html/')) {
    path = HOME_PATH + path.slice('/admin/index.html'.length);
  }

  // Remove barra(s) final(is), preservando a raiz
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

/**
 * Encontra a rota correspondente ao caminho normalizado.
 *
 * @param {string} pathname
 * @returns {{ route: typeof ROUTES[number], params: Record<string, string> } | null}
 */
export function matchRoute(pathname) {
  const path = normalizePath(pathname);
  for (const route of ROUTES) {
    const params = route.match(path);
    if (params) return { route, params };
  }
  return null;
}

// -----------------------------------------------------------------------------
// REGISTRO DE VIEWS
// -----------------------------------------------------------------------------
// As views são carregadas por importação dinâmica com caminhos absolutos.
// Etapa 4 (T4.1/T4.2/T4.3): `list` e `form` já conectadas às views reais:
//   - `list` → /assets/js/admin/views/list.js
//   - `form` → /assets/js/admin/views/form.js (modo create/edit)
//
// Observação: `/admin/novo` e `/admin/editar/:id` usam a MESMA view `form`; o
// `context.route.mode` (`'create'` | `'edit'`) e `context.params.id` indicam o modo.
// -----------------------------------------------------------------------------

/** @type {Map<string, () => Promise<any> | any>} */
const VIEW_LOADERS = new Map([
  ['login', () => import('/assets/js/admin/views/login.js')],
  ['list', () => import('/assets/js/admin/views/list.js')],
  ['form', () => import('/assets/js/admin/views/form.js')],
  ['leads', () => import('/assets/js/admin/views/leads.js')],
]);

/** @type {Map<string, () => Promise<any> | any>} */
const PENDING_VIEW_STUBS = new Map();

/**
 * Registra (ou substitui) o carregador de uma view.
 *
 * @param {string} name Nome da view (`'login'`, `'list'`, `'form'`).
 * @param {() => Promise<any> | any} loader Função que retorna o módulo da view
 *   (ex.: `() => import('/assets/js/admin/views/list.js')`).
 */
export function registerView(name, loader) {
  const viewName = String(name ?? '').trim();
  if (!viewName) throw new TypeError('registerView: informe o nome da view.');
  if (typeof loader !== 'function') throw new TypeError('registerView: o carregador deve ser uma função.');
  VIEW_LOADERS.set(viewName, loader);
  PENDING_VIEW_STUBS.delete(viewName);
}

/**
 * Carrega o módulo da view registrada (ou o stub da Etapa 4).
 * @param {string} name
 * @returns {Promise<any>}
 */
async function loadView(name) {
  const loader = VIEW_LOADERS.get(name) ?? PENDING_VIEW_STUBS.get(name);
  if (!loader) throw new Error(`A view "${name}" não está registrada no roteador.`);
  return loader();
}

/**
 * Extrai o objeto de view de um módulo ESM (aceita `export function render` ou
 * `export default { render }`).
 * @param {any} mod
 * @returns {{ render: Function, TITLE?: string, destroy?: Function } | null}
 */
function resolveViewModule(mod) {
  if (mod && typeof mod.render === 'function') return mod;
  if (mod && mod.default && typeof mod.default.render === 'function') return mod.default;
  return null;
}

// -----------------------------------------------------------------------------
// Helpers de UI
// -----------------------------------------------------------------------------

/**
 * Atualiza ícones Lucide, se a biblioteca CDN estiver disponível.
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

/** Esconde o overlay inicial de carregamento. */
function hideBoot() {
  const boot = document.getElementById('adminBoot');
  if (boot) boot.hidden = true;
}

/**
 * Mostra/oculta a barra superior (Dark Navy) e marca o item ativo da navegação.
 * A barra aparece apenas em rotas autenticadas.
 *
 * @param {typeof ROUTES[number] | null} route
 */
function setChrome(route) {
  const header = document.getElementById('adminTopbar');
  const visible = Boolean(route);

  if (header) header.hidden = !visible;
  if (!visible) return;

  // `list` → Imóveis; `leads` → Leads; `novo`/`editar` → Novo imóvel/edição (grupo form)
  const navKey = route.view === 'list' ? 'list' : route.view === 'leads' ? 'leads' : 'form';
  document.querySelectorAll('[data-nav]').forEach((element) => {
    const isActive = element.getAttribute('data-nav') === navKey;
    element.classList.toggle('is-active', isActive);
    if (isActive) element.setAttribute('aria-current', 'page');
    else element.removeAttribute('aria-current');
  });
}

/**
 * Valida um destino pós-login (usado em `?redirect=...`).
 * Aceita apenas subrotas internas de `/admin`, nunca `/admin/login`, nunca URL externa.
 *
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
function sanitizeRedirect(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (!value.startsWith('/admin') || value.startsWith('//')) return null;
  if (/[\r\n\t]/.test(value)) return null;

  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const path = normalizePath(url.pathname);
    if (path === LOGIN_PATH) return null;
    if (!(path === HOME_PATH || path.startsWith(`${HOME_PATH}/`))) return null;
    return `${path}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/**
 * Equivale a `/?...`? Não: garante que apenas caminhos `/admin*` sejam tratados pelo SPA.
 * @param {string} path
 * @returns {boolean}
 */
function isAdminPath(path) {
  return path === HOME_PATH || path.startsWith(`${HOME_PATH}/`);
}

// -----------------------------------------------------------------------------
// Stubs limpos das views da Etapa 4
// -----------------------------------------------------------------------------

/**
 * Cria um stub acessível para `list` ou `form` enquanto a Etapa 4 não conecta
 * as views reais. Não usa dados do banco (texto 100% estático).
 *
 * @param {'list' | 'form'} kind
 * @returns {{ render: (context: any) => void }}
 */
function createStubView(kind) {
  const isForm = kind === 'form';
  const sectionPart = isForm ? 'admin-form' : 'admin-lista';
  const heading = isForm ? 'Novo imóvel' : 'Imóveis cadastrados';
  const description = isForm
    ? 'O formulário de cadastro e edição será conectado na Etapa 4, no arquivo /assets/js/admin/views/form.js (T4.3).'
    : 'A listagem administrativa com busca, filtros e ações rápidas será conectada na Etapa 4, no arquivo /assets/js/admin/views/list.js (T4.1).';

  return {
    render(context) {
      context.container.innerHTML = `
        <section data-part="${sectionPart}" data-view-stub="${kind}" class="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
          <div class="flex flex-col gap-6">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div class="min-w-0">
                <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-pool-secondary">Painel administrativo</p>
                <h1 class="mt-1 font-serif text-3xl font-medium leading-tight text-minimal-ink sm:text-4xl" data-stub-heading></h1>
                <p class="mt-2 max-w-2xl text-sm leading-relaxed text-minimal-muted" data-stub-description></p>
              </div>
              <span class="inline-flex items-center gap-2 rounded-full border border-minimal-border bg-white px-3 py-1.5 text-xs font-semibold text-minimal-muted">
                <i data-lucide="hammer" class="h-3.5 w-3.5" aria-hidden="true"></i>
                Em construção — Etapa 4
              </span>
            </div>

            <div class="rounded-3xl border border-dashed border-minimal-border bg-white p-6 sm:p-8">
              <div class="flex items-start gap-4">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pool-light text-pool-secondary">
                  <i data-lucide="${isForm ? 'file-plus' : 'layout-list'}" class="h-5 w-5" aria-hidden="true"></i>
                </span>
                <div class="min-w-0">
                  <h2 class="font-serif text-2xl font-medium leading-tight text-minimal-ink" data-stub-title></h2>
                  <p class="mt-2 break-words text-sm leading-relaxed text-minimal-muted" data-stub-file></p>
                  <p class="mt-2 break-words text-sm leading-relaxed text-minimal-muted" data-stub-extra hidden></p>
                </div>
              </div>

              <div class="mt-6 flex flex-wrap gap-2">
                <a
                  href="/admin"
                  data-admin-link
                  class="admin-btn-primary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                >Ir para a lista de imóveis</a>
                <a
                  href="/admin/novo"
                  data-admin-link
                  class="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                >Ir para o cadastro</a>
              </div>
            </div>
          </div>
        </section>
      `;

      const route = context.route ?? {};
      const isEdit = isForm && route.mode === 'edit';
      const recordId = String(context.params?.id ?? '');

      /** @type {HTMLElement|null} */
      const headingElement = context.container.querySelector('[data-stub-heading]');
      const descriptionElement = context.container.querySelector('[data-stub-description]');
      const titleElement = context.container.querySelector('[data-stub-title]');
      const fileElement = context.container.querySelector('[data-stub-file]');
      const extraElement = context.container.querySelector('[data-stub-extra]');

      // Todo valor dinâmico (inclusive o :id da URL) é inserido via textContent.
      if (headingElement) headingElement.textContent = isEdit ? 'Editar imóvel' : heading;
      if (descriptionElement) descriptionElement.textContent = description;
      if (titleElement) titleElement.textContent = isEdit ? 'Formulário de edição ainda não conectado' : 'Tela ainda não conectada';
      if (fileElement) fileElement.textContent = isForm ? '/assets/js/admin/views/form.js' : '/assets/js/admin/views/list.js';
      if (extraElement && isEdit && recordId) {
        extraElement.textContent = `Registro selecionado pela rota: ${recordId}`;
        extraElement.hidden = false;
      }

      refreshIcons();
    },
  };
}

// -----------------------------------------------------------------------------
// Estado interno do roteador
// -----------------------------------------------------------------------------

/** @type {number} */
let renderToken = 0;
/** @type {(() => void) | null} */
let activeCleanup = null;
/** @type {string | null} */
let activeRouteName = null;
/** @type {(() => void) | null} */
let unsubscribeAuth = null;
let started = false;
let signingOut = false;

/** Remove a view montada, executando sua limpeza. */
function unmountActiveView(container) {
  if (typeof activeCleanup === 'function') {
    try {
      activeCleanup();
    } catch {
      /* limpeza não deve bloquear a navegação */
    }
  }
  activeCleanup = null;
  activeRouteName = null;
  if (container) container.innerHTML = '';
}

/**
 * Renderiza o estado de erro de carregamento de uma view, com botão "Tentar novamente".
 * @param {HTMLElement} container
 * @param {unknown} error
 * @param {() => void} retry
 */
function renderErrorState(container, error, retry) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Não foi possível carregar esta tela. Tente novamente.';

  container.innerHTML = `
    <section class="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-16 text-center sm:px-6" data-part="admin-erro" role="alert">
      <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <i data-lucide="circle-alert" class="h-6 w-6" aria-hidden="true"></i>
      </span>
      <h1 class="mt-5 font-serif text-3xl font-medium text-minimal-ink">Não foi possível carregar o painel</h1>
      <p class="mt-2 break-words text-sm leading-relaxed text-minimal-muted" data-error-message></p>
      <button
        type="button"
        data-error-retry
        class="admin-btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
      >Tentar novamente</button>
    </section>
  `;

  const messageElement = container.querySelector('[data-error-message]');
  if (messageElement) messageElement.textContent = message;

  const retryButton = container.querySelector('[data-error-retry]');
  if (retryButton) retryButton.addEventListener('click', retry, { once: true });

  refreshIcons();
}

// -----------------------------------------------------------------------------
// Navegação e resolução de rota
// -----------------------------------------------------------------------------

/**
 * Navega para um caminho interno usando History API.
 * Caminhos fora de `/admin` fazem navegação normal do navegador.
 *
 * @param {string} to
 * @param {{ replace?: boolean }} [options]
 * @returns {Promise<void>}
 */
export function navigate(to, options = {}) {
  const target = String(to ?? HOME_PATH);
  const replace = options.replace === true;

  let url;
  try {
    url = new URL(target, window.location.origin);
  } catch {
    window.location.assign(target);
    return Promise.resolve();
  }

  // Link externo ou fora do painel → navegação completa
  if (url.origin !== window.location.origin) {
    window.location.assign(url.href);
    return Promise.resolve();
  }

  const path = normalizePath(url.pathname);
  if (!isAdminPath(path)) {
    window.location.assign(url.href);
    return Promise.resolve();
  }

  const next = `${path}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (replace || next === current) {
    window.history.replaceState({}, '', next);
  } else {
    window.history.pushState({}, '', next);
  }

  return handleRoute();
}

/**
 * Resolve a rota atual: canonicaliza a URL, verifica sessão, aplica o guard e
 * monta a view correspondente.
 *
 * @returns {Promise<void>}
 */
async function handleRoute() {
  const token = ++renderToken;
  const container = document.getElementById('adminView');
  if (!container) {
    hideBoot();
    return;
  }

  // Canonicaliza `/admin/` → `/admin`, `/admin/index.html` → `/admin`
  const rawPathname = window.location.pathname;
  const rawSearch = window.location.search;
  const path = normalizePath(rawPathname);
  if (rawPathname !== path) {
    window.history.replaceState({}, '', `${path}${rawSearch}${window.location.hash}`);
  }

  const matched = matchRoute(path);
  const query = new URLSearchParams(rawSearch);

  // --- Sessão ---------------------------------------------------------------
  let session = null;
  try {
    const result = await getSession();
    session = result.session;
  } catch (error) {
    // Falha ao consultar sessão é tratada como deslogado; a view de login exibe o motivo.
    void translateAuthError(error);
    session = null;
  }

  if (token !== renderToken) return; // outra navegação aconteceu durante a verificação

  // --- Rota desconhecida ----------------------------------------------------
  if (!matched) {
    await navigate(session ? HOME_PATH : LOGIN_PATH, { replace: true });
    return;
  }

  const { route, params } = matched;

  // --- Guard de autenticação (RF01) -----------------------------------------
  if (!route.public && !session) {
    const redirect = path !== HOME_PATH ? `?redirect=${encodeURIComponent(`${path}${rawSearch}`)}` : '';
    await navigate(`${LOGIN_PATH}${redirect}`, { replace: true });
    return;
  }

  if (route.public && session) {
    const redirect = sanitizeRedirect(query.get('redirect'));
    await navigate(redirect ?? HOME_PATH, { replace: true });
    return;
  }

  // --- Montagem da view ------------------------------------------------------
  hideBoot();
  setChrome(route.public ? null : route);

  const redirect = route.public ? sanitizeRedirect(query.get('redirect')) : null;
  const routeName = route.name;

  try {
    unmountActiveView(container);
    if (token !== renderToken) return;

    const loaded = await loadView(route.view);
    if (token !== renderToken) return;

    const view = resolveViewModule(loaded);
    if (!view) throw new Error(`A view "${route.view}" não exporta uma função render().`);

    document.title = typeof view.TITLE === 'string' && view.TITLE.trim() ? view.TITLE : route.title;

    const context = {
      container,
      params,
      query,
      path,
      redirect,
      route: { name: route.name, view: route.view, mode: route.mode ?? null },
      navigate: (to, options) => navigate(to, options),
    };

    const cleanup = await view.render(context);
    if (token !== renderToken) {
      if (typeof cleanup === 'function') {
        try {
          cleanup();
        } catch {
          /* ignore */
        }
      }
      return;
    }

    if (typeof cleanup === 'function') {
      activeCleanup = cleanup;
    } else if (typeof view.destroy === 'function') {
      activeCleanup = () => view.destroy();
    }
    activeRouteName = routeName;

    // Acessibilidade: move o foco para o conteúdo principal em rotas internas
    // (a view de login gerencia o próprio foco).
    if (!route.public) {
      const main = document.getElementById('adminMain');
      if (main) main.focus({ preventScroll: true });
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  } catch (error) {
    if (token !== renderToken) return;
    unmountActiveView(container);
    document.title = `Erro — ${BASE_TITLE}`;
    renderErrorState(container, error, () => {
      handleRoute();
    });
  }
}

// -----------------------------------------------------------------------------
// Logout, listener de auth e cliques em links internos
// -----------------------------------------------------------------------------

/**
 * Botão "Sair": encerra a sessão no Supabase e volta para o login.
 * @param {Event} event
 */
async function handleLogout(event) {
  const button = /** @type {HTMLButtonElement|null} */ (
    event.currentTarget instanceof HTMLButtonElement ? event.currentTarget : null
  );
  if (button?.disabled) return;

  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  }
  signingOut = true;

  try {
    const { error, warning } = await signOut();

    if (error) {
      // Mesmo em erro, o SDK pode ter limpado a sessão local.
      const { session } = await getSession();
      if (session) {
        toast.error(error.message, { title: 'Não foi possível sair' });
        return;
      }
    }

    if (warning) {
      toast.warning(warning, { title: 'Sessão encerrada' });
    } else {
      toast.info('Sessão encerrada com segurança.');
    }
    await navigate(LOGIN_PATH, { replace: true });
  } catch (error) {
    toast.error(translateAuthError(error).message, { title: 'Não foi possível sair' });
  } finally {
    signingOut = false;
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
}

/**
 * Assina mudanças de autenticação: sessão expirada/encerrada → login;
 * login efetuado em outra aba → sai da tela de login.
 */
function setupAuthListener() {
  if (unsubscribeAuth) return;
  unsubscribeAuth = onAuthStateChange((event) => {
    if (signingOut) return; // o próprio botão "Sair" já conduz o redirecionamento

    const currentPath = normalizePath(window.location.pathname);

    if (event === 'SIGNED_OUT') {
      if (currentPath !== LOGIN_PATH) {
        toast.info('Sua sessão foi encerrada. Entre novamente para continuar.');
        navigate(LOGIN_PATH, { replace: true });
      }
      return;
    }

    if (event === 'SIGNED_IN') {
      if (currentPath === LOGIN_PATH) {
        const query = new URLSearchParams(window.location.search);
        const target = sanitizeRedirect(query.get('redirect')) ?? HOME_PATH;
        navigate(target, { replace: true });
      }
    }
  });
}

/**
 * Intercepta cliques em links internos `/admin*` para navegar via History API.
 * @param {MouseEvent} event
 */
function handleDocumentClick(event) {
  if (event.defaultPrevented) return;
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const target = event.target;
  if (!(target instanceof Element)) return;

  const anchor = /** @type {HTMLAnchorElement | null} */ (target.closest('a[href]'));
  if (!anchor) return;
  if (anchor.hasAttribute('download')) return;

  const targetAttr = anchor.getAttribute('target');
  if (targetAttr && targetAttr !== '_self') return;

  const href = anchor.getAttribute('href') ?? '';
  if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) return;

  let url;
  try {
    url = new URL(href, window.location.origin);
  } catch {
    return;
  }
  if (url.origin !== window.location.origin) return;

  const path = normalizePath(url.pathname);
  if (!isAdminPath(path)) return;

  event.preventDefault();
  navigate(`${path}${url.search}${url.hash}`);
}

/**
 * Inicia o roteador (idempotente): registra listeners, assina mudanças de auth
 * e renderiza a rota atual.
 */
export function startRouter() {
  if (started) return;
  started = true;

  refreshIcons();

  const logoutButton = document.getElementById('adminLogoutBtn');
  if (logoutButton) logoutButton.addEventListener('click', handleLogout);

  window.addEventListener('popstate', () => {
    handleRoute();
  });

  document.addEventListener('click', handleDocumentClick);

  setupAuthListener();

  handleRoute();
}

/**
 * Nome da rota atualmente montada (`'login'`, `'list'`, `'new'`, `'edit'`) ou `null`.
 * @returns {string | null}
 */
export function getCurrentRoute() {
  return activeRouteName;
}

// Auto-inicialização ao carregar `/admin/index.html` (o script é um ES Module).
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startRouter, { once: true });
  } else {
    startRouter();
  }
}
