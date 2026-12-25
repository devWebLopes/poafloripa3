/**
 * Toasts acessíveis do painel administrativo — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Notificações temporárias em pt-BR (sucesso, erro, aviso e informação).
 *
 * Uso:
 *   import { toast } from '/assets/js/admin/components/toast.js';
 *   toast.success('Imóvel salvo com sucesso.');
 *   toast.error('Não foi possível carregar os imóveis.', { title: 'Erro ao carregar' });
 *   toast.warning('O imóvel tem menos de 1 foto.');
 *
 * Também é possível usar a API genérica:
 *   showToast({ type: 'success', message: '...', duration: 4000 });
 *
 * Acessibilidade:
 * - Contêiner `role="region"` com `aria-live="polite"` (criado se não existir).
 * - Erros usam `role="alert"` (assertivo); os demais, `role="status"`.
 * - Cada toast tem botão de fechar com rótulo acessível.
 * - Auto-fechamento pausa ao passar o mouse ou focar o toast.
 * - Todo texto é inserido via `textContent` (sem `innerHTML`).
 *
 * @module admin/components/toast
 */

/** Tipos aceitos e suas configurações visuais/semânticas. */
const TOAST_TYPES = Object.freeze({
  success: {
    icon: 'circle-check',
    label: 'Sucesso',
    role: 'status',
    duration: 4000,
    iconWrap: 'bg-emerald-50 text-emerald-700',
    accent: 'border-l-emerald-600',
  },
  error: {
    icon: 'circle-x',
    label: 'Erro',
    role: 'alert',
    duration: 7000,
    iconWrap: 'bg-red-50 text-red-700',
    accent: 'border-l-red-600',
  },
  warning: {
    icon: 'triangle-alert',
    label: 'Aviso',
    role: 'status',
    duration: 6000,
    iconWrap: 'bg-amber-50 text-amber-700',
    accent: 'border-l-amber-500',
  },
  info: {
    icon: 'info',
    label: 'Informação',
    role: 'status',
    duration: 4500,
    iconWrap: 'bg-pool-light text-pool-secondary',
    accent: 'border-l-pool-secondary',
  },
});

/** Máximo de toasts visíveis simultaneamente. */
const MAX_VISIBLE_TOASTS = 4;

/** Duração da animação de saída (ms) — fallback caso `animationend` não dispare. */
const LEAVE_ANIMATION_MS = 260;

/** @type {number} */
let toastSequence = 0;

/**
 * Atualiza os ícones Lucide presentes no documento, se a biblioteca estiver carregada.
 * @param {ParentNode} [scope]
 */
function refreshIcons(scope) {
  const lucide = /** @type {any} */ (window).lucide;
  if (!lucide || typeof lucide.createIcons !== 'function') return;
  try {
    // O Lucide substitui todos os elementos [data-lucide] do documento.
    lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* ícone é decorativo — nunca interromper o fluxo por causa dele */
  }
  void scope;
}

/**
 * Retorna (ou cria) o contêiner de toasts.
 * @returns {HTMLElement}
 */
function getContainer() {
  let container = /** @type {HTMLElement|null} */ (document.getElementById('adminToasts'));
  if (container) return container;

  container = document.createElement('div');
  container.id = 'adminToasts';
  container.className = 'admin-toasts';
  container.setAttribute('role', 'region');
  container.setAttribute('aria-label', 'Notificações');
  container.setAttribute('aria-live', 'polite');
  document.body.appendChild(container);
  return container;
}

/**
 * Remove um elemento de toast com animação de saída.
 * @param {HTMLElement} element
 */
function removeToastElement(element) {
  if (!element || !element.isConnected || element.dataset.leaving === 'true') return;
  element.dataset.leaving = 'true';
  if (element._toastCleanup) element._toastCleanup();

  const finish = () => {
    if (element.isConnected) element.remove();
  };
  element.classList.add('is-leaving');
  element.addEventListener('animationend', finish, { once: true });
  setTimeout(finish, LEAVE_ANIMATION_MS);
}

/**
 * Normaliza os argumentos aceitos por `showToast`.
 * @param {string | Record<string, any>} messageOrOptions
 * @param {Record<string, any>} [options]
 * @returns {{ type: keyof typeof TOAST_TYPES, message: string, title: string, duration: number, action: { label: string, onClick?: Function, closeOnClick?: boolean } | null, id: string | null }}
 */
function normalizeOptions(messageOrOptions, options = {}) {
  const source =
    messageOrOptions && typeof messageOrOptions === 'object'
      ? messageOrOptions
      : { ...options, message: messageOrOptions };

  const rawType = String(source.type ?? 'info').toLowerCase();
  const type = Object.prototype.hasOwnProperty.call(TOAST_TYPES, rawType) ? rawType : 'info';
  const config = TOAST_TYPES[type];

  const rawDuration = source.duration ?? config.duration;
  const duration = Number.isFinite(Number(rawDuration)) ? Math.max(0, Number(rawDuration)) : config.duration;

  const action =
    source.action && typeof source.action === 'object' && typeof source.action.label === 'string'
      ? {
          label: source.action.label,
          onClick: typeof source.action.onClick === 'function' ? source.action.onClick : undefined,
          closeOnClick: source.action.closeOnClick !== false,
        }
      : null;

  return {
    type: /** @type {keyof typeof TOAST_TYPES} */ (type),
    message: String(source.message ?? '').trim(),
    title: String(source.title ?? '').trim(),
    duration,
    action,
    id: source.id ? String(source.id) : null,
  };
}

/**
 * Exibe um toast. Prefira os atalhos `toast.success/error/warning/info`.
 *
 * @param {string | {
 *   type?: 'success'|'error'|'warning'|'info',
 *   message: string,
 *   title?: string,
 *   duration?: number,
 *   action?: { label: string, onClick?: () => void, closeOnClick?: boolean },
 *   id?: string
 * }} messageOrOptions Texto da notificação ou objeto de opções.
 * @param {{ type?: 'success'|'error'|'warning'|'info', title?: string, duration?: number }} [options]
 * @returns {string} ID do toast criado (use com `dismissToast(id)`).
 */
export function showToast(messageOrOptions, options) {
  if (typeof document === 'undefined') return '';
  if (!document.body) return '';

  const config = normalizeOptions(messageOrOptions, options);
  const typeConfig = TOAST_TYPES[config.type];
  const container = getContainer();

  if (!config.message && !config.title) return '';

  // Limita a quantidade de toasts visíveis: remove os mais antigos primeiro.
  const existing = Array.from(container.querySelectorAll('.admin-toast:not(.is-leaving)'));
  while (existing.length >= MAX_VISIBLE_TOASTS) {
    const oldest = /** @type {HTMLElement|undefined} */ (existing.shift());
    if (!oldest) break;
    removeToastElement(oldest);
  }

  toastSequence += 1;
  const toastId = config.id || `admin-toast-${Date.now().toString(36)}-${toastSequence}`;

  const root = document.createElement('div');
  root.className = `admin-toast flex w-full items-start gap-3 rounded-2xl border border-l-4 border-minimal-border bg-white p-3.5 pr-2.5 shadow-xl ${typeConfig.accent}`;
  root.dataset.toastId = toastId;
  root.dataset.type = config.type;
  root.setAttribute('role', typeConfig.role);
  // Erros devem ser anunciados imediatamente; os demais seguem o aria-live do contêiner.
  if (config.type !== 'error') root.setAttribute('aria-live', 'polite');

  // Ícone (Lucide)
  const iconWrap = document.createElement('span');
  iconWrap.className = `mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${typeConfig.iconWrap}`;
  const icon = document.createElement('i');
  icon.setAttribute('data-lucide', typeConfig.icon);
  icon.setAttribute('aria-hidden', 'true');
  icon.className = 'h-4 w-4';
  iconWrap.appendChild(icon);

  // Conteúdo
  const content = document.createElement('div');
  content.className = 'min-w-0 flex-1';

  const title = document.createElement('p');
  title.className = 'text-sm font-semibold leading-snug text-minimal-ink';
  if (config.title) {
    title.textContent = config.title;
    content.appendChild(title);
  }

  const message = document.createElement('p');
  message.className = config.title
    ? 'mt-0.5 break-words text-sm leading-snug text-minimal-muted'
    : 'break-words text-sm font-medium leading-snug text-minimal-ink';
  message.textContent = config.message;
  content.appendChild(message);

  if (config.action) {
    const actionButton = document.createElement('button');
    actionButton.type = 'button';
    actionButton.className =
      'mt-2 inline-flex min-h-[36px] items-center rounded-lg px-2 py-1 text-sm font-semibold text-pool-secondary underline-offset-2 transition hover:bg-pool-light hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool';
    actionButton.textContent = config.action.label;
    actionButton.addEventListener('click', () => {
      try {
        config.action?.onClick?.();
      } finally {
        if (config.action?.closeOnClick !== false) removeToastElement(root);
      }
    });
    content.appendChild(actionButton);
  }

  // Botão fechar
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-minimal-muted transition hover:bg-minimal-offwhite hover:text-minimal-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool';
  closeButton.setAttribute('aria-label', 'Fechar notificação');
  const closeIcon = document.createElement('i');
  closeIcon.setAttribute('data-lucide', 'x');
  closeIcon.setAttribute('aria-hidden', 'true');
  closeIcon.className = 'h-4 w-4';
  closeButton.appendChild(closeIcon);
  closeButton.addEventListener('click', () => removeToastElement(root));

  root.append(iconWrap, content, closeButton);
  container.appendChild(root);
  refreshIcons(root);

  // Auto-fechamento com pausa em hover/foco
  /** @type {number | null} */
  let timer = null;

  const clearTimer = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const startTimer = () => {
    if (config.duration <= 0) return;
    clearTimer();
    timer = window.setTimeout(() => removeToastElement(root), config.duration);
  };

  root._toastCleanup = clearTimer;

  if (config.duration > 0) {
    startTimer();
    root.addEventListener('mouseenter', clearTimer);
    root.addEventListener('mouseleave', startTimer);
    root.addEventListener('focusin', clearTimer);
    root.addEventListener('focusout', (event) => {
      const next = /** @type {Node|null} */ (event.relatedTarget);
      if (!next || !root.contains(next)) startTimer();
    });
  }

  return toastId;
}

/**
 * Fecha um toast específico pelo ID retornado por `showToast`.
 * @param {string} id
 */
export function dismissToast(id) {
  if (!id) return;
  const container = document.getElementById('adminToasts');
  if (!container) return;
  const element = container.querySelector(`.admin-toast[data-toast-id="${CSS.escape(String(id))}"]`);
  if (element) removeToastElement(/** @type {HTMLElement} */ (element));
}

/**
 * Fecha todos os toasts visíveis.
 */
export function dismissAllToasts() {
  const container = document.getElementById('adminToasts');
  if (!container) return;
  container.querySelectorAll('.admin-toast').forEach((element) => {
    removeToastElement(/** @type {HTMLElement} */ (element));
  });
}

/**
 * Atalhos por tipo.
 * @param {'success'|'error'|'warning'|'info'} type
 * @param {string} message
 * @param {{ title?: string, duration?: number }} [options]
 * @returns {string}
 */
function showTyped(type, message, options = {}) {
  return showToast({ ...options, type, message });
}

/**
 * API principal de toasts.
 */
export const toast = {
  /** @param {string} message @param {{ title?: string, duration?: number }} [options] */
  success: (message, options) => showTyped('success', message, options),
  /** @param {string} message @param {{ title?: string, duration?: number }} [options] */
  error: (message, options) => showTyped('error', message, options),
  /** @param {string} message @param {{ title?: string, duration?: number }} [options] */
  warning: (message, options) => showTyped('warning', message, options),
  /** @param {string} message @param {{ title?: string, duration?: number }} [options] */
  info: (message, options) => showTyped('info', message, options),
  show: showToast,
  dismiss: dismissToast,
  dismissAll: dismissAllToasts,
};

export default toast;
