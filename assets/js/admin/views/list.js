/**
 * View de listagem administrativa de imóveis — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Rota: `/admin` (protegida). Consome `listAdminImoveis()` e oferece:
 * - cabeçalho com "+ Novo imóvel", "Ver site público ↗" e "Sair";
 * - busca instantânea por título, código ou bairro (sem acento/case-insensitive);
 * - filtro por status com contadores e filtro por cidade;
 * - cards com capa, dados, preço BRL, toggle otimista de destaque (rollback em
 *   erro), troca rápida de status, Editar e Excluir (confirm-modal + Storage).
 *
 * @module admin/views/list
 */

import {
  CIDADES_UF,
  STATUS_IMOVEL,
  STATUS_LABELS,
  deleteImovelWithPhotos,
  escapeHtml,
  listAdminImoveis,
  normalizeSearchText,
  patchImovel,
} from '/assets/js/imoveis-service.js';
import { confirmDestructive } from '/assets/js/admin/components/confirm-modal.js';
import { toast } from '/assets/js/admin/components/toast.js';
import { signOut } from '/assets/js/admin/auth.js';

export const TITLE = 'Imóveis — Painel Administrativo | Poa Floripa Imóveis';

const CITY_OPTIONS = Object.keys(CIDADES_UF);

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatCurrencyBRL(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return brlFormatter.format(number);
}

const STATUS_CLASSES = {
  disponivel: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  reservado: 'border-amber-200 bg-amber-50 text-amber-800',
  vendido: 'border-slate-300 bg-slate-100 text-slate-700',
  oculto: 'border-dashed border-minimal-border bg-white text-minimal-muted',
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

function listTemplate() {
  const statusButtons = ['todos', ...STATUS_IMOVEL]
    .map((status) => {
      const label = status === 'todos' ? 'Todos' : STATUS_LABELS[status];
      return `
        <button
          type="button"
          data-status-filter="${status}"
          aria-pressed="${status === 'todos' ? 'true' : 'false'}"
          class="admin-status-chip inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-minimal-border bg-white px-3.5 text-xs font-semibold text-minimal-ink transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
        >
          <span>${escapeHtml(label)}</span>
          <span data-status-count="${status}" class="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] tabular-nums">0</span>
        </button>
      `;
    })
    .join('');

  const cityOptions = [
    '<option value="todas">Todas as cidades</option>',
    ...CITY_OPTIONS.map((city) => `<option value="${escapeHtml(city)}">${escapeHtml(city)}</option>`),
  ].join('');

  return `
    <section data-part="admin-lista" class="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <header class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div class="min-w-0">
          <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-pool-secondary">Painel administrativo</p>
          <h1 class="mt-1 font-serif text-3xl font-medium leading-tight text-minimal-ink sm:text-4xl">Imóveis cadastrados</h1>
          <p data-total-summary class="mt-2 text-sm leading-relaxed text-minimal-muted">Carregando imóveis…</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a
            href="/admin/novo"
            data-admin-link
            class="admin-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
          >
            + Novo imóvel
          </a>
          <a
            href="/"
            target="_blank"
            rel="noopener"
            class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
          >
            Ver site público ↗
          </a>
          <button
            type="button"
            data-action="logout"
            class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
          >
            <i data-lucide="log-out" class="h-4 w-4" aria-hidden="true"></i>
            Sair
          </button>
        </div>
      </header>

      <div class="mt-6 rounded-3xl border border-minimal-border bg-white p-4 shadow-sm sm:p-5">
        <div class="relative">
          <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-minimal-muted" aria-hidden="true">
            <i data-lucide="search" class="h-4 w-4"></i>
          </span>
          <input
            type="search"
            id="adminListSearch"
            data-search-input
            placeholder="Buscar por título, código ou bairro"
            aria-label="Buscar imóveis por título, código ou bairro"
            autocomplete="off"
            class="min-h-[46px] w-full rounded-xl border border-minimal-border bg-minimal-offwhite/60 pl-10 pr-3.5 text-sm text-minimal-ink placeholder:text-minimal-muted/80 transition focus:border-pool focus:bg-white focus:outline-none focus:ring-2 focus:ring-pool/30"
          />
        </div>

        <div class="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por status">
            ${statusButtons}
          </div>
          <div class="flex items-center gap-2">
            <label for="adminCityFilter" class="text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Cidade</label>
            <select
              id="adminCityFilter"
              data-city-filter
              class="min-h-[44px] rounded-xl border border-minimal-border bg-white px-3 text-sm font-medium text-minimal-ink transition focus:border-pool focus:outline-none focus:ring-2 focus:ring-pool/30"
            >
              ${cityOptions}
            </select>
          </div>
        </div>
      </div>

      <div data-list-region class="mt-6" aria-live="polite"></div>
    </section>
  `;
}

function skeletonTemplate() {
  return `
    <div class="grid gap-4" role="status" aria-label="Carregando imóveis">
      ${[0, 1, 2]
        .map(
          () => `
            <div class="animate-pulse overflow-hidden rounded-3xl border border-minimal-border bg-white p-4" aria-hidden="true">
              <div class="flex flex-col gap-4 sm:flex-row">
                <div class="h-44 w-full rounded-2xl bg-minimal-offwhite sm:h-32 sm:w-44"></div>
                <div class="flex flex-1 flex-col gap-3 py-1">
                  <div class="h-3 w-24 rounded bg-minimal-offwhite"></div>
                  <div class="h-5 w-3/4 rounded bg-minimal-offwhite"></div>
                  <div class="h-3 w-1/2 rounded bg-minimal-offwhite"></div>
                  <div class="mt-2 h-8 w-40 rounded bg-minimal-offwhite"></div>
                </div>
              </div>
            </div>
          `,
        )
        .join('')}
    </div>
  `;
}

/**
 * @param {import('/assets/js/imoveis-service.js').Imovel} item
 * @param {{ isPending: boolean }} options
 */
function cardTemplate(item, { isPending }) {
  const id = escapeHtml(item.id);
  const titulo = escapeHtml(item.titulo || 'Sem título');
  const codigo = escapeHtml(item.codigo || '—');
  const cidade = escapeHtml(item.cidade || '');
  const uf = escapeHtml(item.uf || '');
  const bairro = escapeHtml(item.bairro || '');
  const tipo = escapeHtml(item.tipo || '—');
  const status = STATUS_IMOVEL.includes(item.status) ? item.status : 'disponivel';
  const destaque = Boolean(item.destaque);
  const cover = item.imagens?.[0]?.url ? String(item.imagens[0].url) : '';
  const photoCount = Array.isArray(item.imagens) ? item.imagens.length : 0;

  const statusOptions = STATUS_IMOVEL.map(
    (value) =>
      `<option value="${value}" ${value === status ? 'selected' : ''}>${escapeHtml(STATUS_LABELS[value])}</option>`,
  ).join('');

  const location = [cidade, uf].filter(Boolean).join(' / ');

  return `
    <article
      data-imovel-card
      data-id="${id}"
      class="flex flex-col overflow-hidden rounded-3xl border border-minimal-border bg-white shadow-sm transition hover:shadow-md sm:flex-row"
    >
      <div class="relative h-44 w-full shrink-0 overflow-hidden bg-minimal-offwhite sm:h-auto sm:min-h-[12rem] sm:w-48">
        <div
          data-cover-placeholder
          class="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-minimal-muted"
          ${cover ? 'hidden' : ''}
        >
          <i data-lucide="building-2" class="h-8 w-8" aria-hidden="true"></i>
          <span class="text-[11px] font-semibold uppercase tracking-[0.12em]">Sem foto</span>
        </div>
        ${
          cover
            ? `<img
                data-cover
                src="${escapeHtml(cover)}"
                alt="Capa de ${titulo}"
                loading="lazy"
                decoding="async"
                class="absolute inset-0 h-full w-full object-cover"
              />`
            : ''
        }
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-pool-secondary">Cód. ${codigo}</p>
            <h2 class="mt-1 break-words font-serif text-xl font-medium leading-tight text-minimal-ink sm:text-2xl">${titulo}</h2>
            <p class="mt-1 break-words text-sm text-minimal-muted">${location || '—'}${bairro ? ` • ${bairro}` : ''}</p>
          </div>
          <p class="shrink-0 font-serif text-xl font-semibold text-minimal-ink sm:text-2xl">${escapeHtml(formatCurrencyBRL(item.preco))}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <span class="inline-flex items-center gap-1.5 rounded-full border border-minimal-border bg-minimal-offwhite px-2.5 py-1 font-semibold text-minimal-ink">
            <i data-lucide="home" class="h-3.5 w-3.5 text-pool-secondary" aria-hidden="true"></i>
            ${tipo}
          </span>
          <span class="inline-flex items-center gap-1.5 rounded-full border border-minimal-border bg-minimal-offwhite px-2.5 py-1 font-semibold text-minimal-muted">
            <i data-lucide="images" class="h-3.5 w-3.5" aria-hidden="true"></i>
            ${photoCount} ${photoCount === 1 ? 'foto' : 'fotos'}
          </span>
        </div>

        <div class="mt-auto flex flex-col gap-3 border-t border-minimal-border pt-3 xl:flex-row xl:items-center xl:justify-between">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-action="toggle-destaque"
              data-id="${id}"
              role="switch"
              aria-checked="${destaque ? 'true' : 'false'}"
              aria-label="Destacar ${titulo} na vitrine"
              ${isPending ? 'disabled' : ''}
              class="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool ${
                destaque
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-minimal-border bg-white text-minimal-muted hover:bg-minimal-offwhite'
              }"
            >
              <i data-lucide="star" class="h-4 w-4 ${destaque ? 'fill-current' : ''}" aria-hidden="true"></i>
              ${destaque ? 'Destaque' : 'Normal'}
            </button>

            <label for="status-${id}" class="sr-only">Status de ${titulo}</label>
            <select
              id="status-${id}"
              data-action="status"
              data-id="${id}"
              ${isPending ? 'disabled' : ''}
              class="min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool ${STATUS_CLASSES[status]}"
            >
              ${statusOptions}
            </select>
          </div>

          <div class="flex items-center gap-2">
            <a
              href="/admin/editar/${encodeURIComponent(item.id)}"
              data-admin-link
              class="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool xl:flex-none"
            >
              <i data-lucide="pencil" class="h-4 w-4" aria-hidden="true"></i>
              Editar
            </a>
            <button
              type="button"
              data-action="delete"
              data-id="${id}"
              ${isPending ? 'disabled' : ''}
              class="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 xl:flex-none"
            >
              <i data-lucide="trash-2" class="h-4 w-4" aria-hidden="true"></i>
              Excluir
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderErrorState(container, message, onRetry) {
  container.innerHTML = `
    <div class="rounded-3xl border border-red-200 bg-white p-6 text-center" role="alert" data-list-error>
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <i data-lucide="circle-alert" class="h-6 w-6" aria-hidden="true"></i>
      </span>
      <h2 class="mt-4 font-serif text-2xl font-medium text-minimal-ink">Não foi possível carregar os imóveis</h2>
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
  const { container, navigate } = context;
  container.innerHTML = listTemplate();

  const section = /** @type {HTMLElement} */ (container.querySelector('[data-part="admin-lista"]'));
  const region = /** @type {HTMLElement} */ (container.querySelector('[data-list-region]'));
  const searchInput = /** @type {HTMLInputElement} */ (container.querySelector('[data-search-input]'));
  const cityFilter = /** @type {HTMLSelectElement} */ (container.querySelector('[data-city-filter]'));
  const totalSummary = /** @type {HTMLElement} */ (container.querySelector('[data-total-summary]'));

  const controller = new AbortController();
  const { signal } = controller;

  /** @type {any[]} */
  let imoveis = [];
  let loading = true;
  /** @type {string | null} */
  let loadError = null;
  let searchQuery = '';
  let statusFilter = 'todos';
  let cityFilterValue = 'todas';
  /** @type {Set<string>} */
  const pendingIds = new Set();
  let destroyed = false;

  function updateSummary() {
    if (!totalSummary) return;
    if (loading) {
      totalSummary.textContent = 'Carregando imóveis…';
      return;
    }
    if (loadError) {
      totalSummary.textContent = 'Falha ao carregar os imóveis.';
      return;
    }
    const total = imoveis.length;
    const visible = getVisibleImoveis().length;
    const totalLabel = `${total} ${total === 1 ? 'imóvel cadastrado' : 'imóveis cadastrados'}`;
    totalSummary.textContent = visible === total ? totalLabel : `Mostrando ${visible} de ${totalLabel}`;
  }

  function getBaseFiltered() {
    const query = normalizeSearchText(searchQuery);
    return imoveis.filter((item) => {
      if (cityFilterValue !== 'todas' && item.cidade !== cityFilterValue) return false;
      if (!query) return true;
      const haystack = normalizeSearchText(`${item.titulo ?? ''} ${item.codigo ?? ''} ${item.bairro ?? ''}`);
      return haystack.includes(query);
    });
  }

  function getVisibleImoveis() {
    const base = getBaseFiltered();
    if (statusFilter === 'todos') return base;
    return base.filter((item) => item.status === statusFilter);
  }

  function updateFiltersUI() {
    if (loading || loadError) {
      section.querySelectorAll('[data-status-count]').forEach((el) => {
        el.textContent = '0';
      });
      return;
    }
    const base = getBaseFiltered();
    const counts = { todos: base.length };
    for (const status of STATUS_IMOVEL) counts[status] = 0;
    for (const item of base) {
      if (Object.prototype.hasOwnProperty.call(counts, item.status)) counts[item.status] += 1;
    }
    section.querySelectorAll('[data-status-count]').forEach((el) => {
      const key = el.getAttribute('data-status-count');
      el.textContent = String(counts[key] ?? 0);
    });
    section.querySelectorAll('[data-status-filter]').forEach((button) => {
      const key = button.getAttribute('data-status-filter');
      const active = key === statusFilter;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.classList.toggle('border-pool', active);
      button.classList.toggle('bg-pool-light', active);
      button.classList.toggle('text-pool-secondary', active);
      button.classList.toggle('border-minimal-border', !active);
      button.classList.toggle('bg-white', !active);
      button.classList.toggle('text-minimal-ink', !active);
    });
  }

  function attachCoverFallbacks() {
    region.querySelectorAll('img[data-cover]').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          img.hidden = true;
          const placeholder = img.parentElement?.querySelector('[data-cover-placeholder]');
          if (placeholder instanceof HTMLElement) placeholder.hidden = false;
        },
        { once: true },
      );
    });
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
    if (imoveis.length === 0) {
      region.innerHTML = `
        <div class="rounded-3xl border border-dashed border-minimal-border bg-white px-5 py-12 text-center">
          <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pool-light text-pool-secondary">
            <i data-lucide="building-2" class="h-6 w-6" aria-hidden="true"></i>
          </span>
          <h2 class="mt-4 font-serif text-2xl font-medium text-minimal-ink">Nenhum imóvel cadastrado ainda</h2>
          <p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-minimal-muted">
            Cadastre o primeiro imóvel para exibi-lo no site público.
          </p>
          <a
            href="/admin/novo"
            data-admin-link
            class="admin-btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
          >+ Cadastrar primeiro imóvel</a>
        </div>
      `;
      updateFiltersUI();
      updateSummary();
      refreshIcons();
      return;
    }

    const visible = getVisibleImoveis();
    if (visible.length === 0) {
      region.innerHTML = `
        <div class="rounded-3xl border border-dashed border-minimal-border bg-white px-5 py-12 text-center">
          <h2 class="font-serif text-2xl font-medium text-minimal-ink">Nenhum imóvel encontrado</h2>
          <p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-minimal-muted">
            Nenhum imóvel corresponde à busca e aos filtros atuais.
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
    attachCoverFallbacks();
    updateFiltersUI();
    updateSummary();
    refreshIcons();
  }

  async function loadData() {
    loading = true;
    loadError = null;
    renderResults();
    try {
      const { data, error } = await listAdminImoveis();
      if (destroyed) return;
      loading = false;
      if (error) {
        imoveis = [];
        loadError = error.message || 'Não foi possível carregar os imóveis. Tente novamente.';
        renderResults();
        return;
      }
      imoveis = Array.isArray(data) ? data : [];
      renderResults();
    } catch (error) {
      if (destroyed) return;
      loading = false;
      loadError = error instanceof Error && error.message ? error.message : 'Não foi possível carregar os imóveis. Tente novamente.';
      renderResults();
    }
  }

  async function toggleDestaque(id) {
    const imovel = imoveis.find((item) => item.id === id);
    if (!imovel || pendingIds.has(id)) return;
    const previous = Boolean(imovel.destaque);
    const next = !previous;

    pendingIds.add(id);
    imovel.destaque = next;
    renderResults();

    const { data, error } = await patchImovel(id, { destaque: next });
    pendingIds.delete(id);
    if (destroyed) return;

    if (error) {
      imovel.destaque = previous; // rollback
      toast.error(error.message, { title: 'Não foi possível alterar o destaque' });
      renderResults();
      return;
    }
    if (data) Object.assign(imovel, data);
    toast.success(next ? 'Imóvel marcado como destaque.' : 'Destaque removido.');
    renderResults();
  }

  async function changeStatus(id, nextStatus) {
    const imovel = imoveis.find((item) => item.id === id);
    if (!imovel || pendingIds.has(id)) return;
    if (!STATUS_IMOVEL.includes(nextStatus) || nextStatus === imovel.status) return;
    const previous = imovel.status;

    pendingIds.add(id);
    imovel.status = nextStatus;
    renderResults();

    const { data, error } = await patchImovel(id, { status: nextStatus });
    pendingIds.delete(id);
    if (destroyed) return;

    if (error) {
      imovel.status = previous; // rollback
      toast.error(error.message, { title: 'Não foi possível alterar o status' });
      renderResults();
      return;
    }
    if (data) Object.assign(imovel, data);
    toast.success(`Status atualizado para ${STATUS_LABELS[nextStatus]}.`);
    renderResults();
  }

  async function deleteImovel(id) {
    const imovel = imoveis.find((item) => item.id === id);
    if (!imovel || pendingIds.has(id)) return;

    const confirmed = await confirmDestructive({
      title: 'Excluir imóvel?',
      message: 'O imóvel e todas as fotos serão removidos definitivamente do banco e do Storage. Esta ação não poderá ser desfeita.',
      details: [
        { label: 'Código', value: String(imovel.codigo || '—') },
        { label: 'Título', value: String(imovel.titulo || '—') },
      ],
      confirmLabel: 'Excluir definitivamente',
      icon: 'trash-2',
    });
    if (!confirmed || destroyed) return;

    pendingIds.add(id);
    renderResults();

    const { data, error } = await deleteImovelWithPhotos(imovel);
    pendingIds.delete(id);
    if (destroyed) return;

    if (error) {
      toast.error(error.message, { title: 'Não foi possível excluir o imóvel' });
      renderResults();
      return;
    }

    imoveis = imoveis.filter((item) => item.id !== id);
    if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
      toast.warning(data.warnings.join(' '), { title: 'Imóvel excluído com avisos' });
    } else {
      toast.success('Imóvel excluído com sucesso.');
    }
    renderResults();
  }

  async function handleLogout() {
    const topbarLogout = document.getElementById('adminLogoutBtn');
    if (topbarLogout instanceof HTMLButtonElement && !topbarLogout.disabled) {
      // Delega ao logout do shell (mesmo fluxo, toasts e redirecionamento).
      topbarLogout.click();
      return;
    }
    const { error } = await signOut();
    if (error) {
      toast.error(error.message, { title: 'Não foi possível sair' });
      return;
    }
    toast.info('Sessão encerrada com segurança.');
    await navigate('/admin/login', { replace: true });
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

  cityFilter?.addEventListener(
    'change',
    () => {
      cityFilterValue = cityFilter.value || 'todas';
      renderResults();
    },
    { signal },
  );

  section.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-action], [data-status-filter]') : null;
      if (!target || !section.contains(target)) return;

      const statusButton = target.closest('[data-status-filter]');
      if (statusButton) {
        statusFilter = statusButton.getAttribute('data-status-filter') || 'todos';
        renderResults();
        return;
      }

      const action = target.getAttribute('data-action');
      if (action === 'logout') {
        void handleLogout();
        return;
      }
      if (action === 'clear-filters') {
        searchQuery = '';
        statusFilter = 'todos';
        cityFilterValue = 'todas';
        if (searchInput) searchInput.value = '';
        if (cityFilter) cityFilter.value = 'todas';
        renderResults();
        return;
      }
      const id = target.getAttribute('data-id');
      if (!id) return;
      if (action === 'toggle-destaque') void toggleDestaque(id);
      else if (action === 'delete') void deleteImovel(id);
    },
    { signal },
  );

  section.addEventListener(
    'change',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLSelectElement)) return;
      if (target.getAttribute('data-action') !== 'status') return;
      const id = target.getAttribute('data-id');
      if (id) void changeStatus(id, target.value);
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
