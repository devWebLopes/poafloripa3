/**
 * Modal de confirmação destrutiva — Poa Floripa Imóveis (`/admin`)
 * -----------------------------------------------------------------------------
 * Diálogo acessível para confirmar ações irreversíveis (ex.: excluir imóvel ou
 * foto). Retorna uma Promise que resolve `true` somente com clique explícito no
 * botão de confirmação; `Esc`, botão Cancelar ou clique no fundo resolvem `false`.
 *
 * Uso:
 *   import { confirmDestructive } from '/assets/js/admin/components/confirm-modal.js';
 *
 *   const confirmed = await confirmDestructive({
 *     title: 'Excluir imóvel?',
 *     message: 'Esta ação não poderá ser desfeita.',
 *     details: ['Código: 149240', 'Título: Cobertura na Lagoa'],
 *     confirmLabel: 'Excluir definitivamente',
 *   });
 *   if (!confirmed) return;
 *
 * Acessibilidade:
 * - `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`/`aria-describedby`.
 * - Foco inicial no botão seguro (Cancelar) e armadilha de foco (Tab/Shift+Tab).
 * - `Esc` fecha; foco retorna ao elemento de origem ao fechar.
 * - Rótulos e mensagens em pt-BR.
 *
 * @module admin/components/confirm-modal
 */

/** @type {null | { close: (result: boolean) => void }} */
let activeModal = null;

/** @type {number} */
let modalSequence = 0;

/**
 * Cria um elemento com classe e texto opcional (sem `innerHTML`).
 * @param {keyof HTMLElementTagNameMap} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function createElement(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

/**
 * Atualiza ícones Lucide no escopo do modal, se disponível.
 * @param {ParentNode} scope
 */
function refreshIcons(scope) {
  const lucide = /** @type {any} */ (window).lucide;
  if (!lucide || typeof lucide.createIcons !== 'function') return;
  try {
    lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* ícone decorativo */
  }
  void scope;
}

/**
 * Lista os elementos focáveis dentro do diálogo.
 * @param {HTMLElement} root
 * @returns {HTMLElement[]}
 */
function getFocusableElements(root) {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'textarea:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  return Array.from(root.querySelectorAll(selector)).filter((element) => {
    const el = /** @type {HTMLElement} */ (element);
    if (el.hidden) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    return el.getClientRects().length > 0;
  });
}

/**
 * Fecha o modal aberto, se houver.
 * @param {boolean} [result=false]
 */
export function closeConfirmModal(result = false) {
  if (activeModal) activeModal.close(result);
}

/**
 * Abre o modal de confirmação.
 *
 * @param {{
 *   title?: string,
 *   message?: string,
 *   details?: Array<string | { label: string, value: string }>,
 *   confirmLabel?: string,
 *   cancelLabel?: string,
 *   destructive?: boolean,
 *   icon?: string,
 *   cancelOnBackdrop?: boolean
 * }} [options]
 * @returns {Promise<boolean>} `true` se confirmado; `false` se cancelado.
 */
export function confirmModal(options = {}) {
  if (typeof document === 'undefined') return Promise.resolve(false);

  const destructive = options.destructive !== false;
  const titleText = String(options.title ?? 'Confirmar ação').trim() || 'Confirmar ação';
  const messageText = String(options.message ?? '').trim();
  const confirmLabel = String(options.confirmLabel ?? (destructive ? 'Confirmar exclusão' : 'Confirmar')).trim();
  const cancelLabel = String(options.cancelLabel ?? 'Cancelar').trim();
  const iconName = String(options.icon ?? (destructive ? 'triangle-alert' : 'info'));
  const cancelOnBackdrop = options.cancelOnBackdrop !== false;
  const details = Array.isArray(options.details) ? options.details : [];

  // Garante um único modal ativo por vez.
  if (activeModal) activeModal.close(false);

  return new Promise((resolve) => {
    modalSequence += 1;
    const titleId = `adminConfirmTitle-${modalSequence}`;
    const descId = `adminConfirmDesc-${modalSequence}`;

    const root = /** @type {HTMLElement} */ (document.getElementById('adminConfirmRoot')) ?? document.body;
    const previousFocus = /** @type {HTMLElement|null} */ (
      document.activeElement && document.activeElement instanceof HTMLElement ? document.activeElement : null
    );

    // --- Estrutura -----------------------------------------------------------
    const backdrop = createElement(
      'div',
      'admin-modal fixed inset-0 z-[120] flex items-end justify-center bg-pool-abyss/70 p-4 backdrop-blur-sm sm:items-center',
    );
    backdrop.dataset.adminConfirmBackdrop = 'true';

    const panel = createElement(
      'div',
      'admin-modal__panel w-full max-w-md rounded-3xl border border-minimal-border bg-white p-5 shadow-2xl sm:p-6',
    );
    panel.setAttribute('role', 'alertdialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', titleId);
    panel.setAttribute('aria-describedby', descId);
    panel.setAttribute('tabindex', '-1');

    const header = createElement('div', 'flex items-start gap-4');

    const iconWrap = createElement(
      'span',
      destructive
        ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600'
        : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pool-light text-pool-secondary',
    );
    const icon = createElement('i', 'h-5 w-5');
    icon.setAttribute('data-lucide', iconName);
    icon.setAttribute('aria-hidden', 'true');
    iconWrap.appendChild(icon);

    const textWrap = createElement('div', 'min-w-0 flex-1');

    const title = createElement('h2', 'font-serif text-2xl font-medium leading-tight text-minimal-ink', titleText);
    title.id = titleId;
    textWrap.appendChild(title);

    const message = createElement('p', 'mt-2 break-words text-sm leading-relaxed text-minimal-muted', messageText);
    message.id = descId;
    if (!messageText) message.hidden = true;
    textWrap.appendChild(message);

    header.append(iconWrap, textWrap);
    panel.appendChild(header);

    // Detalhes (ex.: código e título do imóvel) — sempre via textContent
    const detailItems = details.filter((item) => {
      if (typeof item === 'string') return item.trim().length > 0;
      return item && typeof item === 'object' && String(item.value ?? '').trim().length > 0;
    });

    if (detailItems.length > 0) {
      const detailsBox = createElement(
        'div',
        'mt-4 rounded-2xl border border-minimal-border bg-minimal-offwhite px-4 py-3',
      );
      const list = createElement('dl', 'space-y-1.5');
      detailItems.forEach((item) => {
        if (typeof item === 'string') {
          const row = createElement('p', 'break-words text-sm font-medium text-minimal-ink', item);
          list.appendChild(row);
          return;
        }
        const row = createElement('div', 'grid grid-cols-[auto_1fr] gap-x-2 text-sm');
        const dt = createElement(
          'dt',
          'font-semibold uppercase tracking-[0.08em] text-[11px] leading-6 text-minimal-muted',
          `${String(item.label ?? '').trim()}:`,
        );
        const dd = createElement('dd', 'min-w-0 break-words font-medium text-minimal-ink', String(item.value ?? '').trim());
        row.append(dt, dd);
        list.appendChild(row);
      });
      detailsBox.appendChild(list);
      panel.appendChild(detailsBox);
    }

    // --- Ações ---------------------------------------------------------------
    const actions = createElement('div', 'mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end');

    const cancelButton = createElement(
      'button',
      'inline-flex min-h-[44px] items-center justify-center rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool',
      cancelLabel,
    );
    cancelButton.type = 'button';
    cancelButton.dataset.confirmCancel = 'true';

    const confirmButton = createElement(
      'button',
      destructive
        ? 'inline-flex min-h-[44px] items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600'
        : 'admin-btn-primary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool',
      confirmLabel,
    );
    confirmButton.type = 'button';
    confirmButton.dataset.confirmOk = 'true';

    actions.append(cancelButton, confirmButton);
    panel.appendChild(actions);
    backdrop.appendChild(panel);

    // --- Ciclo de vida -------------------------------------------------------
    const previousBodyOverflow = document.body.style.overflow;
    let closed = false;

    /** @param {boolean} result */
    const close = (result) => {
      if (closed) return;
      closed = true;

      document.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
      document.body.style.overflow = previousBodyOverflow;
      if (activeModal === handle) activeModal = null;

      // Restaura o foco no elemento de origem, quando ainda existir.
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
        try {
          previousFocus.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
      resolve(Boolean(result));
    };

    const handle = { close };

    /** @param {KeyboardEvent} event */
    function onKeyDown(event) {
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        event.stopPropagation();
        close(false);
        return;
      }

      if (event.key !== 'Tab') return;

      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = /** @type {HTMLElement|null} */ (
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      );

      if (!active || !panel.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    cancelButton.addEventListener('click', () => close(false));
    confirmButton.addEventListener('click', () => close(true));

    // Clique no fundo escuro: cancela somente se o clique começou e terminou nele.
    let pointerDownOnBackdrop = false;
    backdrop.addEventListener('pointerdown', (event) => {
      pointerDownOnBackdrop = event.target === backdrop;
    });
    backdrop.addEventListener('click', (event) => {
      if (cancelOnBackdrop && pointerDownOnBackdrop && event.target === backdrop) close(false);
      pointerDownOnBackdrop = false;
    });

    document.addEventListener('keydown', onKeyDown, true);
    document.body.style.overflow = 'hidden';
    root.appendChild(backdrop);
    refreshIcons(backdrop);

    activeModal = handle;

    // Foco inicial no botão seguro (Cancelar) para ações destrutivas.
    const initialFocus = destructive ? cancelButton : confirmButton;
    try {
      initialFocus.focus({ preventScroll: true });
    } catch {
      panel.focus({ preventScroll: true });
    }
  });
}

/**
 * Atalho semântico para confirmações destrutivas (mesmo contrato de `confirmModal`,
 * com `destructive: true` por padrão).
 *
 * @param {Parameters<typeof confirmModal>[0]} [options]
 * @returns {Promise<boolean>}
 */
export function confirmDestructive(options = {}) {
  return confirmModal({ ...options, destructive: true });
}

export default confirmModal;
