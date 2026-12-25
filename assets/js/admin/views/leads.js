/**
 * View de listagem administrativa de leads — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Rota: `/admin/leads` (protegida). Consome `listLeads()` e oferece:
 * - busca instantânea por nome, e-mail, telefone ou assunto;
 * - filtro por tipo (todos / newsletter / contato) e por status (com contadores);
 * - cards com tipo, contato clicável (tel / WhatsApp), assunto, origem e data;
 * - troca rápida de status, edição de observações (salva ao sair do campo) e
 *   exclusão com confirmação (confirm-modal).
 *
 * @module admin/views/leads
 */

import {
  ORIGEM_LEAD_LABELS,
  STATUS_LEAD,
  STATUS_LEAD_LABELS,
  TIPO_LEAD_LABELS,
  TIPOS_LEAD,
  deleteLead,
  digitsOnly,
  listLeads,
  normalizeSearchText,
  patchLeadObservacoes,
  patchLeadStatus,
} from '/assets/js/leads-service.js';
import { escapeHtml } from '/assets/js/imoveis-service.js';
import { confirmDestructive } from '/assets/js/admin/components/confirm-modal.js';
import { toast } from '/assets/js/admin/components/toast.js';

export const TITLE = 'Leads — Painel Administrativo | Poa Floripa Imóveis';

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

const TIPO_CLASSES = {
  newsletter: 'border-pool/30 bg-pool-light text-pool-deep',
  contato: 'border-minimal-border bg-minimal-offwhite text-minimal-ink',
};

const STATUS_CLASSES = {
  novo: 'border-sky-200 bg-sky-50 text-sky-700',
  em_andamento: 'border-amber-200 bg-amber-50 text-amber-800',
  convertido: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  descartado: 'border-slate-300 bg-slate-100 text-slate-600',
};

function refreshIcons() {
  const lucide = /** @type {any} */ (window).lucide;
  if (!lucide || typeof lucide.createIcons !== 'function') return;
  try {
    lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* ícones decorativos */
  }
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function formatDate(value) {
  const timestamp = Date.parse(String(value ?? ''));
  if (!Number.isFinite(timestamp)) return '—';
  return dateTimeFormatter.format(new Date(timestamp));
}

/**
 * Monta o link `wa.me` a partir do telefone (somente dígitos). Assumimos Brasil
 * (55) como padrão quando o telefone não traz o DDI.
 * @param {unknown} value
 * @returns {string}
 */
function whatsappHref(value) {
  let digits = digitsOnly(value);
  if (!digits) return '';
  if (!digits.startsWith('55')) digits = `55${digits}`;
  return `https://wa.me/${digits}`;
}

function listTemplate() {
  const tipoButtons = ['todos', ...TIPOS_LEAD]
    .map((tipo) => {
      const label = tipo === 'todos' ? 'Todos' : TIPO_LEAD_LABELS[tipo];
      return `
        <button
          type="button"
          data-tipo-filter="${tipo}"
          aria-pressed="${tipo === 'todos' ? 'true' : 'false'}"
          class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-minimal-border bg-white px-3.5 text-xs font-semibold text-minimal-ink transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
        >
          <span>${escapeHtml(label)}</span>
          <span data-tipo-count="${tipo}" class="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] tabular-nums">0</span>
        </button>
      `;
    })
    .join('');

  const statusButtons = ['todos', ...STATUS_LEAD]
    .map((status) => {
      const label = status === 'todos' ? 'Todos' : STATUS_LEAD_LABELS[status];
      return `
        <button
          type="button"
          data-status-filter="${status}"
          aria-pressed="${status === 'todos' ? 'true' : 'false'}"
          class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-minimal-border bg-white px-3.5 text-xs font-semibold text-minimal-ink transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
        >
          <span>${escapeHtml(label)}</span>
          <span data-status-count="${status}" class="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] tabular-nums">0</span>
        </button>
      `;
    })
    .join('');

  return `
    <section data-part="admin-leads" class="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <header class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div class="min-w-0">
          <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-pool-secondary">Painel administrativo</p>
          <h1 class="mt-1 font-serif text-3xl font-medium leading-tight text-minimal-ink sm:text-4xl">Leads</h1>
          <p data-total-summary class="mt-2 text-sm leading-relaxed text-minimal-muted">Carregando leads…</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener"
            class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
          >
            Ver site público ↗
          </a>
        </div>
      </header>

      <div class="mt-6 rounded-3xl border border-minimal-border bg-white p-4 shadow-sm sm:p-5">
        <div class="relative">
          <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-minimal-muted" aria-hidden="true">
            <i data-lucide="search" class="h-4 w-4"></i>
          </span>
          <input
            type="search"
            id="adminLeadsSearch"
            data-search-input
            placeholder="Buscar por nome, e-mail, telefone ou assunto"
            aria-label="Buscar leads por nome, e-mail, telefone ou assunto"
            autocomplete="off"
            class="min-h-[46px] w-full rounded-xl border border-minimal-border bg-minimal-offwhite/60 pl-10 pr-3.5 text-sm text-minimal-ink placeholder:text-minimal-muted/80 transition focus:border-pool focus:bg-white focus:outline-none focus:ring-2 focus:ring-pool/30"
          />
        </div>

        <div class="mt-4 flex flex-col gap-3">
          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por tipo">
            <span class="text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Tipo</span>
            ${tipoButtons}
          </div>
          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por status">
            <span class="text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Status</span>
            ${statusButtons}
          </div>
        </div>
      </div>

      <div data-list-region class="mt-6" aria-live="polite"></div>
    </section>
  `;
}

function skeletonTemplate() {
  return `
    <div class="grid gap-4" role="status" aria-label="Carregando leads">
      ${[0, 1, 2]
        .map(
          () => `
            <div class="animate-pulse overflow-hidden rounded-3xl border border-minimal-border bg-white p-5" aria-hidden="true">
              <div class="flex flex-col gap-3">
                <div class="flex items-center justify-between">
                  <div class="h-4 w-32 rounded bg-minimal-offwhite"></div>
                  <div class="h-4 w-20 rounded bg-minimal-offwhite"></div>
                </div>
                <div class="h-5 w-2/3 rounded bg-minimal-offwhite"></div>
                <div class="h-3 w-1/2 rounded bg-minimal-offwhite"></div>
                <div class="mt-2 h-16 w-full rounded bg-minimal-offwhite"></div>
              </div>
            </div>
          `,
        )
        .join('')}
    </div>
  `;
}

/**
 * @param {import('/assets/js/leads-service.js').Lead} item
 * @param {{ isPending: boolean }} options
 */
function cardTemplate(item, { isPending }) {
  const id = escapeHtml(item.id);
  const tipo = TIPOS_LEAD.includes(item.tipo) ? item.tipo : 'contato';
  const nome = escapeHtml(item.nome || '—');
  const email = String(item.email ?? '').trim();
  const telefone = String(item.telefone ?? '').trim();
  const telefoneEscaped = escapeHtml(telefone);
  const waHref = whatsappHref(telefone);
  const assunto = String(item.assunto ?? '').trim();
  const origem = escapeHtml(ORIGEM_LEAD_LABELS[item.origem] || item.origem || 'Site');
  const criadoEm = formatDate(item.criado_em);
  const observacoes = String(item.observacoes ?? '');

  const status = STATUS_LEAD.includes(item.status) ? item.status : 'novo';
  const statusOptions = STATUS_LEAD.map(
    (value) =>
      `<option value="${value}" ${value === status ? 'selected' : ''}>${escapeHtml(STATUS_LEAD_LABELS[value])}</option>`,
  ).join('');

  return `
    <article
      data-lead-card
      data-id="${id}"
      class="flex flex-col gap-4 rounded-3xl border border-minimal-border bg-white p-5 shadow-sm transition hover:shadow-md"
    >
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] ${TIPO_CLASSES[tipo]}">
            <i data-lucide="${tipo === 'newsletter' ? 'mail' : 'message-circle'}" class="h-3.5 w-3.5" aria-hidden="true"></i>
            ${escapeHtml(TIPO_LEAD_LABELS[tipo])}
          </span>
          <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] ${STATUS_CLASSES[status]}" data-status-badge>
            ${escapeHtml(STATUS_LEAD_LABELS[status])}
          </span>
        </div>
        <time class="shrink-0 text-xs tabular-nums text-minimal-muted" datetime="${escapeHtml(String(item.criado_em ?? ''))}">${escapeHtml(criadoEm)}</time>
      </div>

      <div class="min-w-0">
        <h2 class="break-words font-serif text-xl font-medium leading-tight text-minimal-ink sm:text-2xl">${nome}</h2>
        <p class="mt-1 break-words text-sm text-minimal-muted">${escapeHtml(origem)}</p>
        ${
          assunto
            ? `<p class="mt-2 break-words text-sm leading-relaxed text-minimal-ink">${escapeHtml(assunto)}</p>`
            : ''
        }
      </div>

      <div class="flex flex-wrap items-center gap-2 text-sm">
        ${
          telefone
            ? `
              <a
                href="tel:${escapeHtml(telefone.replace(/[^\d+]/g, ''))}"
                class="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-minimal-border bg-white px-3 font-medium text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
              >
                <i data-lucide="phone" class="h-4 w-4 text-pool-secondary" aria-hidden="true"></i>
                ${telefoneEscaped}
              </a>
              <a
                href="${waHref}"
                target="_blank"
                rel="noopener"
                class="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 font-semibold text-emerald-700 transition hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <i data-lucide="message-circle" class="h-4 w-4" aria-hidden="true"></i>
                WhatsApp
              </a>
            `
            : ''
        }
        ${
          email
            ? `
              <a
                href="mailto:${escapeHtml(email)}"
                class="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-minimal-border bg-white px-3 font-medium text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
              >
                <i data-lucide="mail" class="h-4 w-4 text-pool-secondary" aria-hidden="true"></i>
                ${escapeHtml(email)}
              </a>
            `
            : ''
        }
      </div>

      <div class="grid gap-3 border-t border-minimal-border pt-4 xl:grid-cols-[1fr_auto]">
        <div>
          <label for="obs-${id}" class="block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Observações internas</label>
          <textarea
            id="obs-${id}"
            data-action="observacoes"
            data-id="${id}"
            rows="2"
            ${isPending ? 'disabled' : ''}
            placeholder="Anotações do corretor (não aparecem no site)"
            class="mt-1.5 w-full rounded-xl border border-minimal-border bg-minimal-offwhite/60 px-3 py-2 text-sm text-minimal-ink transition focus:border-pool focus:bg-white focus:outline-none focus:ring-2 focus:ring-pool/30 disabled:opacity-60"
          >${escapeHtml(observacoes)}</textarea>
        </div>

        <div class="flex items-end gap-2">
          <label for="status-${id}" class="sr-only">Status do lead</label>
          <select
            id="status-${id}"
            data-action="status"
            data-id="${id}"
            ${isPending ? 'disabled' : ''}
            class="min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool disabled:cursor-wait disabled:opacity-60 ${STATUS_CLASSES[status]}"
          >
            ${statusOptions}
          </select>
          <button
            type="button"
            data-action="delete"
            data-id="${id}"
            ${isPending ? 'disabled' : ''}
            class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <i data-lucide="trash-2" class="h-4 w-4" aria-hidden="true"></i>
            Excluir
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderErrorState(container, message, onRetry) {
  container.innerHTML = `
    <div class="rounded-3xl border border-red-200 bg-white p-6 text-center" role="alert">
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <i data-lucide="circle-alert" class="h-6 w-6" aria-hidden="true"></i>
      </span>
      <h2 class="mt-4 font-serif text-2xl font-medium text-minimal-ink">Não foi possível carregar os leads</h2>
      <p class="mt-2 break-words text-sm text-minimal-muted" data-list-error-message></p>
      <button
        type="button"
        data-action="retry"
        class="admin-btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
      >Tentar novamente</button>
    </div>
  `;
  const messageEl = container.querySelector('[data-list-error-message]');
  if (messageEl) messageEl.textContent = message;
  const retryButton = container.querySelector('[data-action="retry"]');
  if (retryButton) retryButton.addEventListener('click', onRetry, { once: true });
  refreshIcons();
}

/**
 * @param {{ container: HTMLElement, navigate: (to: string, options?: { replace?: boolean }) => Promise<void> | void }} context
 * @returns {() => void}
 */
export function render(context) {
  const { container } = context;
  container.innerHTML = listTemplate();

  const section = /** @type {HTMLElement} */ (container.querySelector('[data-part="admin-leads"]'));
  const region = /** @type {HTMLElement} */ (container.querySelector('[data-list-region]'));
  const searchInput = /** @type {HTMLInputElement} */ (container.querySelector('[data-search-input]'));
  const totalSummary = /** @type {HTMLElement} */ (container.querySelector('[data-total-summary]'));

  const controller = new AbortController();
  const { signal } = controller;

  /** @type {any[]} */
  let leads = [];
  let loading = true;
  /** @type {string | null} */
  let loadError = null;
  let searchQuery = '';
  let tipoFilter = 'todos';
  let statusFilter = 'todos';
  /** @type {Set<string>} */
  const pendingIds = new Set();
  let destroyed = false;

  function updateSummary() {
    if (!totalSummary) return;
    if (loading) {
      totalSummary.textContent = 'Carregando leads…';
      return;
    }
    if (loadError) {
      totalSummary.textContent = 'Falha ao carregar os leads.';
      return;
    }
    const total = leads.length;
    const visible = getVisibleLeads().length;
    const totalLabel = `${total} ${total === 1 ? 'lead' : 'leads'}`;
    totalSummary.textContent = visible === total ? totalLabel : `Mostrando ${visible} de ${totalLabel}`;
  }

  function getBaseFiltered() {
    const query = normalizeSearchText(searchQuery);
    return leads.filter((item) => {
      if (tipoFilter !== 'todos' && item.tipo !== tipoFilter) return false;
      if (!query) return true;
      const haystack = normalizeSearchText(
        `${item.nome ?? ''} ${item.email ?? ''} ${item.telefone ?? ''} ${item.assunto ?? ''}`,
      );
      return haystack.includes(query);
    });
  }

  function getVisibleLeads() {
    const base = getBaseFiltered();
    if (statusFilter === 'todos') return base;
    return base.filter((item) => item.status === statusFilter);
  }

  function toggleChipActive(buttons, key, activeKey) {
    buttons.forEach((button) => {
      const buttonKey = button.getAttribute(key);
      const active = buttonKey === activeKey;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.classList.toggle('border-pool', active);
      button.classList.toggle('bg-pool-light', active);
      button.classList.toggle('text-pool-secondary', active);
      button.classList.toggle('border-minimal-border', !active);
      button.classList.toggle('bg-white', !active);
      button.classList.toggle('text-minimal-ink', !active);
    });
  }

  function updateFiltersUI() {
    const tipoButtons = Array.from(section.querySelectorAll('[data-tipo-filter]'));
    const statusButtons = Array.from(section.querySelectorAll('[data-status-filter]'));

    if (loading || loadError) {
      section.querySelectorAll('[data-tipo-count], [data-status-count]').forEach((el) => {
        el.textContent = '0';
      });
      toggleChipActive(tipoButtons, 'data-tipo-filter', 'todos');
      toggleChipActive(statusButtons, 'data-status-filter', 'todos');
      return;
    }

    const base = getBaseFiltered();
    const tipoCounts = { todos: base.length, newsletter: 0, contato: 0 };
    const statusCounts = { todos: base.length };
    for (const status of STATUS_LEAD) statusCounts[status] = 0;
    for (const item of base) {
      if (Object.prototype.hasOwnProperty.call(tipoCounts, item.tipo)) tipoCounts[item.tipo] += 1;
      if (Object.prototype.hasOwnProperty.call(statusCounts, item.status)) statusCounts[item.status] += 1;
    }
    section.querySelectorAll('[data-tipo-count]').forEach((el) => {
      el.textContent = String(tipoCounts[el.getAttribute('data-tipo-count')] ?? 0);
    });
    section.querySelectorAll('[data-status-count]').forEach((el) => {
      el.textContent = String(statusCounts[el.getAttribute('data-status-count')] ?? 0);
    });
    toggleChipActive(tipoButtons, 'data-tipo-filter', tipoFilter);
    toggleChipActive(statusButtons, 'data-status-filter', statusFilter);
  }

  function renderResults() {
    if (!region) return;
    if (loading) {
      region.innerHTML = skeletonTemplate();
      updateFiltersUI();
      updateSummary();
      return;
    }
    if (loadError) {
      renderErrorState(region, loadError, () => loadData());
      updateFiltersUI();
      updateSummary();
      return;
    }
    if (leads.length === 0) {
      region.innerHTML = `
        <div class="rounded-3xl border border-dashed border-minimal-border bg-white px-5 py-12 text-center">
          <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pool-light text-pool-secondary">
            <i data-lucide="inbox" class="h-6 w-6" aria-hidden="true"></i>
          </span>
          <h2 class="mt-4 font-serif text-2xl font-medium text-minimal-ink">Nenhum lead recebido ainda</h2>
          <p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-minimal-muted">
            As solicitações de contato e as assinaturas da newsletter aparecem aqui automaticamente.
          </p>
        </div>
      `;
      updateFiltersUI();
      updateSummary();
      refreshIcons();
      return;
    }

    const visible = getVisibleLeads();
    if (visible.length === 0) {
      region.innerHTML = `
        <div class="rounded-3xl border border-dashed border-minimal-border bg-white px-5 py-12 text-center">
          <h2 class="font-serif text-2xl font-medium text-minimal-ink">Nenhum lead encontrado</h2>
          <p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-minimal-muted">
            Nenhum lead corresponde à busca e aos filtros atuais.
          </p>
          <button
            type="button"
            data-action="clear-filters"
            class="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-minimal-border bg-white px-5 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
          >Limpar filtros</button>
        </div>
      `;
      updateFiltersUI();
      updateSummary();
      refreshIcons();
      return;
    }

    region.innerHTML = `
      <div class="grid gap-4">
        ${visible.map((item) => cardTemplate(item, { isPending: pendingIds.has(item.id) })).join('')}
      </div>
    `;
    updateFiltersUI();
    updateSummary();
    refreshIcons();
  }

  async function loadData() {
    loading = true;
    loadError = null;
    renderResults();
    try {
      const { data, error } = await listLeads();
      if (destroyed) return;
      loading = false;
      if (error) {
        leads = [];
        loadError = error.message || 'Não foi possível carregar os leads. Tente novamente.';
        renderResults();
        return;
      }
      leads = Array.isArray(data) ? data : [];
      renderResults();
    } catch (error) {
      if (destroyed) return;
      loading = false;
      loadError = error instanceof Error && error.message ? error.message : 'Não foi possível carregar os leads. Tente novamente.';
      renderResults();
    }
  }

  async function changeStatus(id, nextStatus) {
    const lead = leads.find((item) => item.id === id);
    if (!lead || pendingIds.has(id)) return;
    if (!STATUS_LEAD.includes(nextStatus) || nextStatus === lead.status) return;
    const previous = lead.status;

    pendingIds.add(id);
    lead.status = nextStatus;
    renderResults();

    const { data, error } = await patchLeadStatus(id, nextStatus);
    pendingIds.delete(id);
    if (destroyed) return;

    if (error) {
      lead.status = previous; // rollback
      toast.error(error.message, { title: 'Não foi possível alterar o status' });
      renderResults();
      return;
    }
    if (data) Object.assign(lead, data);
    toast.success(`Status atualizado para ${STATUS_LEAD_LABELS[nextStatus]}.`);
    renderResults();
  }

  async function saveObservacoes(id, observacoes) {
    const lead = leads.find((item) => item.id === id);
    if (!lead || pendingIds.has(id)) return;
    if (String(lead.observacoes ?? '') === observacoes) return;

    pendingIds.add(id);
    const { data, error } = await patchLeadObservacoes(id, observacoes);
    pendingIds.delete(id);
    if (destroyed) return;

    if (error) {
      toast.error(error.message, { title: 'Não foi possível salvar as observações' });
      return;
    }
    if (data) Object.assign(lead, data);
    toast.success('Observações salvas.');
    renderResults();
  }

  async function removeLead(id) {
    const lead = leads.find((item) => item.id === id);
    if (!lead || pendingIds.has(id)) return;

    const confirmed = await confirmDestructive({
      title: 'Excluir lead?',
      message: 'O lead será removido definitivamente. Esta ação não poderá ser desfeita.',
      details: [
        { label: 'Nome', value: String(lead.nome || '—') },
        { label: 'Tipo', value: TIPO_LEAD_LABELS[lead.tipo] || String(lead.tipo) },
        { label: 'Telefone', value: String(lead.telefone || '—') },
      ],
      confirmLabel: 'Excluir definitivamente',
      icon: 'trash-2',
    });
    if (!confirmed || destroyed) return;

    pendingIds.add(id);
    renderResults();

    const { error } = await deleteLead(id);
    pendingIds.delete(id);
    if (destroyed) return;

    if (error) {
      toast.error(error.message, { title: 'Não foi possível excluir o lead' });
      renderResults();
      return;
    }

    leads = leads.filter((item) => item.id !== id);
    toast.success('Lead excluído com sucesso.');
    renderResults();
  }

  // --- Eventos ---------------------------------------------------------------
  searchInput?.addEventListener(
    'input',
    () => {
      searchQuery = searchInput.value;
      renderResults();
    },
    { signal },
  );

  section.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-action], [data-tipo-filter], [data-status-filter]') : null;
      if (!target || !section.contains(target)) return;

      const tipoButton = target.closest('[data-tipo-filter]');
      if (tipoButton) {
        tipoFilter = tipoButton.getAttribute('data-tipo-filter') || 'todos';
        renderResults();
        return;
      }

      const statusButton = target.closest('[data-status-filter]');
      if (statusButton) {
        statusFilter = statusButton.getAttribute('data-status-filter') || 'todos';
        renderResults();
        return;
      }

      const action = target.getAttribute('data-action');
      if (action === 'clear-filters') {
        searchQuery = '';
        tipoFilter = 'todos';
        statusFilter = 'todos';
        if (searchInput) searchInput.value = '';
        renderResults();
        return;
      }
      const id = target.getAttribute('data-id');
      if (!id) return;
      if (action === 'delete') void removeLead(id);
    },
    { signal },
  );

  section.addEventListener(
    'change',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
      const action = target.getAttribute('data-action');
      const id = target.getAttribute('data-id');
      if (!id) return;
      if (action === 'status' && target instanceof HTMLSelectElement) void changeStatus(id, target.value);
      if (action === 'observacoes' && target instanceof HTMLTextAreaElement) void saveObservacoes(id, target.value);
    },
    { signal },
  );

  renderResults();
  refreshIcons();
  void loadData();

  return function destroy() {
    destroyed = true;
    controller.abort();
  };
}

export default { render, TITLE };
