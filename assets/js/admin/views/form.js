/**
 * View de cadastro/edição de imóvel — Poa Floripa Imóveis (`/admin`)
 * -----------------------------------------------------------------------------
 * Rotas: `/admin/novo` (modo `create`) e `/admin/editar/:id` (modo `edit`).
 *
 * - 4 blocos: Identificação, Localização e medidas, Detalhes, Fotos.
 * - `crypto.randomUUID()` gerado em cadastro novo ANTES do upload das fotos.
 * - `finalidade` travada em Venda; 8 tipos oficiais; cidade → UF automática;
 *   máscara BRL no preço; slug automático editável com trava manual; diferenciais
 *   em tags (Enter, botão "+ Adicionar", colar múltiplas linhas).
 * - `beforeunload` para alterações não salvas e barra fixa de ações no mobile.
 * - Salvamento coordenado: `upsertImovel()` primeiro; somente com sucesso chama
 *   `removeStoragePaths(pendingDeletes)` e limpa a fila. Erro 23505 em pt-BR.
 *
 * @module admin/views/form
 */

import {
  CIDADES_UF,
  STATUS_IMOVEL,
  STATUS_LABELS,
  TIPOS_IMOVEL,
  escapeHtml,
  generateSlug,
  getImovelById,
  normalizeSearchText,
  normalizeSlug,
  parseMoneyToNumber,
  removeStoragePaths,
  upsertImovel,
} from '/assets/js/imoveis-service.js';
import { createImageUploader } from '/assets/js/admin/components/image-uploader.js';
import { confirmModal } from '/assets/js/admin/components/confirm-modal.js';
import { toast } from '/assets/js/admin/components/toast.js';

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const INPUT_CLASS =
  'min-h-[46px] w-full rounded-xl border border-minimal-border bg-white px-3.5 text-sm text-minimal-ink placeholder:text-minimal-muted/70 transition focus:border-pool focus:outline-none focus:ring-2 focus:ring-pool/30 read-only:bg-minimal-offwhite read-only:text-minimal-muted';

const SELECT_CLASS = `${INPUT_CLASS} pr-8`;
const TEXTAREA_CLASS =
  'w-full rounded-xl border border-minimal-border bg-white px-3.5 py-3 text-sm leading-relaxed text-minimal-ink placeholder:text-minimal-muted/70 transition focus:border-pool focus:outline-none focus:ring-2 focus:ring-pool/30';

function refreshIcons() {
  const lucide = /** @type {any} */ (window).lucide;
  if (!lucide || typeof lucide.createIcons !== 'function') return;
  try {
    lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* ícones decorativos */
  }
}

function createImovelId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* fallback abaixo */
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

function formatBrlNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? brlFormatter.format(number) : '';
}

function maskCurrencyInput(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 14);
  if (!digits) return '';
  return brlFormatter.format(Number(digits) / 100);
}

function fieldError(id, field) {
  return `<p id="err-${id}" data-error-for="${field}" hidden class="mt-1.5 text-xs font-medium text-red-600"></p>`;
}

function loadingTemplate(isEdit) {
  return `
    <section data-part="admin-form" class="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <a href="/admin" data-admin-link class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg text-sm font-semibold text-pool-secondary transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool">
        ← Voltar para imóveis
      </a>
      <div class="mt-8 flex flex-col items-center justify-center gap-3 rounded-3xl border border-minimal-border bg-white px-4 py-14 text-center" role="status" aria-live="polite">
        <span class="admin-spinner admin-spinner--lg text-pool-secondary" aria-hidden="true"></span>
        <p class="text-sm font-medium text-minimal-muted">${isEdit ? 'Carregando imóvel…' : 'Preparando formulário…'}</p>
      </div>
    </section>
  `;
}

function loadErrorTemplate(message) {
  return `
    <section data-part="admin-form" class="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-16 text-center sm:px-6" role="alert">
      <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <i data-lucide="circle-alert" class="h-6 w-6" aria-hidden="true"></i>
      </span>
      <h1 class="mt-5 font-serif text-3xl font-medium text-minimal-ink">Não foi possível carregar o imóvel</h1>
      <p class="mt-2 break-words text-sm leading-relaxed text-minimal-muted" data-load-error></p>
      <a
        href="/admin"
        data-admin-link
        class="admin-btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
      >Voltar para a lista</a>
    </section>
  `;
}

function formTemplate(isEdit) {
  const tipoOptions = TIPOS_IMOVEL.map((tipo) => `<option value="${escapeHtml(tipo)}">${escapeHtml(tipo)}</option>`).join('');
  const statusOptions = STATUS_IMOVEL.map(
    (status) => `<option value="${status}">${escapeHtml(STATUS_LABELS[status])}</option>`,
  ).join('');
  const cidadeOptions = Object.keys(CIDADES_UF)
    .map((cidade) => `<option value="${escapeHtml(cidade)}">${escapeHtml(cidade)}</option>`)
    .join('');

  const blockHeading = (number, id, title) => `
    <div class="flex items-center gap-3">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pool-light text-sm font-bold text-pool-secondary" aria-hidden="true">${number}</span>
      <h2 id="${id}" class="font-serif text-2xl font-medium leading-tight text-minimal-ink">${title}</h2>
    </div>
  `;

  return `
    <section data-part="admin-form" class="mx-auto w-full max-w-5xl px-4 pb-36 pt-6 sm:px-6 sm:pb-12 sm:pt-10">
      <div class="min-w-0">
        <a href="/admin" data-admin-link class="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg text-sm font-semibold text-pool-secondary transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool">
          ← Voltar para imóveis
        </a>
        <p class="mt-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-pool-secondary">Painel administrativo</p>
        <h1 class="mt-1 font-serif text-3xl font-medium leading-tight text-minimal-ink sm:text-4xl">${isEdit ? 'Editar imóvel' : 'Novo imóvel'}</h1>
        <p data-form-subtitle class="mt-2 break-words text-sm leading-relaxed text-minimal-muted"></p>
      </div>

      <div data-form-alert hidden role="alert" class="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-snug text-red-700">
        <i data-lucide="circle-alert" class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"></i>
        <span data-form-alert-text class="min-w-0 break-words"></span>
      </div>

      <form id="imovelForm" class="mt-6 space-y-6" novalidate autocomplete="off">
        <!-- BLOCO 1 — IDENTIFICAÇÃO -->
        <section class="rounded-3xl border border-minimal-border bg-white p-4 shadow-sm sm:p-6" aria-labelledby="blocoIdentificacao">
          ${blockHeading(1, 'blocoIdentificacao', 'Identificação')}
          <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label for="fieldCodigo" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Código <span class="text-red-600" aria-hidden="true">*</span></label>
              <input id="fieldCodigo" name="codigo" type="text" required aria-describedby="err-codigo" placeholder="Ex.: 149240" class="${INPUT_CLASS}" />
              ${fieldError('codigo', 'codigo')}
            </div>
            <div>
              <label for="fieldFinalidade" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Finalidade</label>
              <input id="fieldFinalidade" name="finalidade" type="text" value="Venda" readonly aria-readonly="true" class="${INPUT_CLASS}" />
              <p class="mt-1.5 text-xs text-minimal-muted">Somente venda (regra do catálogo).</p>
            </div>
            <div class="sm:col-span-2">
              <label for="fieldTitulo" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Título <span class="text-red-600" aria-hidden="true">*</span></label>
              <input id="fieldTitulo" name="titulo" type="text" required aria-describedby="err-titulo" placeholder="Ex.: Cobertura com vista panorâmica na Lagoa da Conceição - 340m²" class="${INPUT_CLASS}" />
              ${fieldError('titulo', 'titulo')}
            </div>
            <div class="sm:col-span-2">
              <label for="fieldSlug" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Endereço (slug) <span class="text-red-600" aria-hidden="true">*</span></label>
              <div class="flex flex-col gap-2 sm:flex-row">
                <input id="fieldSlug" name="slug" type="text" required autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="slugHint err-slug" placeholder="codigo-titulo-do-imovel" class="${INPUT_CLASS} font-mono text-xs sm:text-sm" />
                <button
                  type="button"
                  data-action="regenerate-slug"
                  class="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                >
                  <i data-lucide="refresh-cw" class="h-4 w-4" aria-hidden="true"></i>
                  Gerar automático
                </button>
              </div>
              <p id="slugHint" data-slug-hint class="mt-1.5 text-xs text-minimal-muted">Gerado automaticamente a partir do código e do título.</p>
              ${fieldError('slug', 'slug')}
            </div>
            <div>
              <label for="fieldTipo" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Tipo <span class="text-red-600" aria-hidden="true">*</span></label>
              <select id="fieldTipo" name="tipo" required aria-describedby="err-tipo" class="${SELECT_CLASS}">
                <option value="">Selecione o tipo</option>
                ${tipoOptions}
              </select>
              ${fieldError('tipo', 'tipo')}
            </div>
            <div>
              <label for="fieldStatus" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Status</label>
              <select id="fieldStatus" name="status" class="${SELECT_CLASS}">
                ${statusOptions}
              </select>
            </div>
            <div class="sm:col-span-2">
              <label for="fieldDestaque" class="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-minimal-border bg-minimal-offwhite/60 px-4 py-2.5 text-sm font-medium text-minimal-ink">
                <input id="fieldDestaque" name="destaque" type="checkbox" class="h-5 w-5 shrink-0 accent-pool-secondary" />
                <span>
                  Destacar na vitrine
                  <span class="mt-0.5 block text-xs font-normal text-minimal-muted">Imóveis em destaque aparecem primeiro na ordem padrão do site.</span>
                </span>
              </label>
            </div>
          </div>
        </section>

        <!-- BLOCO 2 — LOCALIZAÇÃO E MEDIDAS -->
        <section class="rounded-3xl border border-minimal-border bg-white p-4 shadow-sm sm:p-6" aria-labelledby="blocoLocalizacao">
          ${blockHeading(2, 'blocoLocalizacao', 'Localização e medidas')}
          <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label for="fieldCidade" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Cidade <span class="text-red-600" aria-hidden="true">*</span></label>
              <select id="fieldCidade" name="cidade" required aria-describedby="err-cidade" class="${SELECT_CLASS}">
                <option value="">Selecione a cidade</option>
                ${cidadeOptions}
              </select>
              ${fieldError('cidade', 'cidade')}
            </div>
            <div>
              <label for="fieldUf" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">UF</label>
              <input id="fieldUf" name="uf" type="text" readonly aria-readonly="true" aria-describedby="ufHint" placeholder="—" class="${INPUT_CLASS}" />
              <p id="ufHint" class="mt-1.5 text-xs text-minimal-muted">Preenchida pela cidade.</p>
            </div>
            <div>
              <label for="fieldBairro" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Bairro <span class="text-red-600" aria-hidden="true">*</span></label>
              <input id="fieldBairro" name="bairro" type="text" required aria-describedby="err-bairro" placeholder="Ex.: Lagoa da Conceição" class="${INPUT_CLASS}" />
              ${fieldError('bairro', 'bairro')}
            </div>
            <div>
              <label for="fieldPreco" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Preço de venda <span class="text-red-600" aria-hidden="true">*</span></label>
              <input id="fieldPreco" name="preco" type="text" inputmode="numeric" required aria-describedby="err-preco" placeholder="R$ 0,00" class="${INPUT_CLASS}" />
              ${fieldError('preco', 'preco')}
            </div>
            <div>
              <label for="fieldCondominio" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Condomínio</label>
              <input id="fieldCondominio" name="condominio" type="text" placeholder="Ex.: R$ 1.890 ou Isento" class="${INPUT_CLASS}" />
            </div>
            <div>
              <label for="fieldIptu" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">IPTU</label>
              <input id="fieldIptu" name="iptu" type="text" placeholder="Ex.: R$ 680 ou Isento" class="${INPUT_CLASS}" />
            </div>
            <div>
              <label for="fieldArea" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Área privativa (m²) <span class="text-red-600" aria-hidden="true">*</span></label>
              <input id="fieldArea" name="area" type="text" inputmode="decimal" required aria-describedby="err-area" placeholder="Ex.: 180" class="${INPUT_CLASS}" />
              ${fieldError('area', 'area')}
            </div>
            <div>
              <label for="fieldAreaTotal" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Área total (m²)</label>
              <input id="fieldAreaTotal" name="area_total" type="text" inputmode="decimal" aria-describedby="err-area_total" placeholder="Opcional" class="${INPUT_CLASS}" />
              ${fieldError('area_total', 'area_total')}
            </div>
            <div class="grid grid-cols-2 gap-3 sm:col-span-2 lg:col-span-3 lg:grid-cols-4">
              <div>
                <label for="fieldDormitorios" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Dormitórios</label>
                <input id="fieldDormitorios" name="dormitorios" type="number" min="0" step="1" inputmode="numeric" value="0" aria-describedby="err-dormitorios" class="${INPUT_CLASS}" />
                ${fieldError('dormitorios', 'dormitorios')}
              </div>
              <div>
                <label for="fieldSuites" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Suítes</label>
                <input id="fieldSuites" name="suites" type="number" min="0" step="1" inputmode="numeric" value="0" aria-describedby="err-suites" class="${INPUT_CLASS}" />
                ${fieldError('suites', 'suites')}
              </div>
              <div>
                <label for="fieldBanheiros" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Banheiros</label>
                <input id="fieldBanheiros" name="banheiros" type="number" min="0" step="1" inputmode="numeric" value="0" aria-describedby="err-banheiros" class="${INPUT_CLASS}" />
                ${fieldError('banheiros', 'banheiros')}
              </div>
              <div>
                <label for="fieldVagas" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Vagas</label>
                <input id="fieldVagas" name="vagas" type="number" min="0" step="1" inputmode="numeric" value="0" aria-describedby="err-vagas" class="${INPUT_CLASS}" />
                ${fieldError('vagas', 'vagas')}
              </div>
            </div>
          </div>
        </section>

        <!-- BLOCO 3 — DETALHES -->
        <section class="rounded-3xl border border-minimal-border bg-white p-4 shadow-sm sm:p-6" aria-labelledby="blocoDetalhes">
          ${blockHeading(3, 'blocoDetalhes', 'Detalhes')}
          <div class="mt-5 space-y-5">
            <div>
              <label for="fieldDescricao" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Descrição</label>
              <textarea id="fieldDescricao" name="descricao" rows="6" aria-describedby="descricaoHint" placeholder="Descreva os pontos fortes do imóvel…" class="${TEXTAREA_CLASS}"></textarea>
              <p id="descricaoHint" class="mt-1.5 text-xs text-minimal-muted">Separe parágrafos com uma linha em branco.</p>
            </div>

            <div>
              <label for="fieldDiferencial" class="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-minimal-muted">Diferenciais</label>
              <div class="flex flex-col gap-2 sm:flex-row">
                <input id="fieldDiferencial" type="text" placeholder="Ex.: Piscina aquecida com deck" class="${INPUT_CLASS}" />
                <button
                  type="button"
                  data-action="add-diferencial"
                  class="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                >
                  + Adicionar
                </button>
              </div>
              <p class="mt-1.5 text-xs text-minimal-muted">Pressione Enter, clique em Adicionar ou cole várias linhas de uma vez.</p>
              <ul id="diferenciaisList" data-diferenciais-list class="mt-3 flex flex-wrap gap-2" aria-label="Diferenciais adicionados" aria-live="polite"></ul>
            </div>
          </div>
        </section>

        <!-- BLOCO 4 — FOTOS -->
        <section class="rounded-3xl border border-minimal-border bg-white p-4 shadow-sm sm:p-6" aria-labelledby="blocoFotos">
          <div class="flex flex-wrap items-center justify-between gap-2">
            ${blockHeading(4, 'blocoFotos', 'Fotos do imóvel')}
            <span data-form-photo-count class="rounded-full border border-minimal-border bg-minimal-offwhite px-3 py-1 text-xs font-semibold text-minimal-muted">0 fotos</span>
          </div>
          <p class="mt-3 text-sm leading-relaxed text-minimal-muted">
            A primeira foto é a capa exibida na vitrine. Use as setas ← / → para reordenar (funciona no celular) ou arraste no desktop.
          </p>
          <div data-uploader-container class="mt-4"></div>
        </section>

        <!-- BARRA DE AÇÕES (fixa no mobile) -->
        <div class="fixed inset-x-0 bottom-0 z-30 border-t border-minimal-border bg-white/95 px-4 py-3 shadow-[0_-12px_30px_-22px_rgba(4,27,36,0.55)] backdrop-blur sm:static sm:z-auto sm:rounded-3xl sm:border sm:border-minimal-border sm:bg-white sm:p-4 sm:shadow-sm">
          <div class="mx-auto flex max-w-5xl items-center gap-3 sm:justify-end">
            <button
              type="button"
              data-action="cancel"
              class="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-minimal-border bg-white px-4 text-sm font-semibold text-minimal-ink transition hover:bg-minimal-offwhite disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool sm:flex-none sm:px-5"
            >Cancelar</button>
            <button
              type="submit"
              id="saveImovelBtn"
              class="admin-btn-primary inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool sm:flex-none"
            >
              <span data-save-spinner class="admin-spinner h-4 w-4" aria-hidden="true" hidden></span>
              <span data-save-label>Salvar imóvel</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  `;
}

const FIELD_NAMES = [
  'codigo',
  'titulo',
  'slug',
  'tipo',
  'cidade',
  'bairro',
  'preco',
  'area',
  'area_total',
  'dormitorios',
  'suites',
  'banheiros',
  'vagas',
];

/**
 * Monta o formulário no contêiner. Retorna função de limpeza.
 * @param {HTMLElement} container
 * @param {{
 *   isEdit: boolean,
 *   imovel: any | null,
 *   imovelId: string,
 *   navigate: (to: string, options?: { replace?: boolean }) => Promise<void> | void
 * }} params
 */
function mountForm(container, { isEdit, imovel, imovelId, navigate }) {
  container.innerHTML = formTemplate(isEdit);

  const controller = new AbortController();
  const { signal } = controller;

  const form = /** @type {HTMLFormElement} */ (container.querySelector('#imovelForm'));
  const alertBox = /** @type {HTMLElement} */ (container.querySelector('[data-form-alert]'));
  const alertText = /** @type {HTMLElement} */ (container.querySelector('[data-form-alert-text]'));
  const subtitle = /** @type {HTMLElement} */ (container.querySelector('[data-form-subtitle]'));
  const slugHint = /** @type {HTMLElement} */ (container.querySelector('[data-slug-hint]'));
  const diffInput = /** @type {HTMLInputElement} */ (container.querySelector('#fieldDiferencial'));
  const diffList = /** @type {HTMLElement} */ (container.querySelector('[data-diferenciais-list]'));
  const photoCountBadge = /** @type {HTMLElement} */ (container.querySelector('[data-form-photo-count]'));
  const uploaderContainer = /** @type {HTMLElement} */ (container.querySelector('[data-uploader-container]'));
  const saveButton = /** @type {HTMLButtonElement} */ (container.querySelector('#saveImovelBtn'));
  const saveSpinner = /** @type {HTMLElement} */ (container.querySelector('[data-save-spinner]'));
  const saveLabel = /** @type {HTMLElement} */ (container.querySelector('[data-save-label]'));
  const cancelButton = /** @type {HTMLButtonElement} */ (container.querySelector('[data-action="cancel"]'));

  /** @type {Record<string, HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>} */
  const fields = {};
  for (const name of [...FIELD_NAMES, 'finalidade', 'status', 'destaque', 'uf', 'condominio', 'iptu', 'descricao']) {
    const id = `field${name.charAt(0).toUpperCase()}${name.slice(1).replace(/_([a-z])/g, (_, c) => c.toUpperCase())}`;
    const el = container.querySelector(`#${id}`);
    if (el) fields[name] = /** @type {any} */ (el);
  }

  let destroyed = false;
  let dirty = false;
  let saved = false;
  let saving = false;
  let slugLocked = false;
  /** @type {string[]} */
  let diferenciais = [];
  /** @type {ReturnType<typeof createImageUploader> | null} */
  let uploader = null;
  /** @type {any} */
  let uploaderState = null;

  // --- Valores iniciais ------------------------------------------------------
  if (imovel) {
    fields.codigo.value = String(imovel.codigo ?? '');
    fields.titulo.value = String(imovel.titulo ?? '');
    fields.slug.value = String(imovel.slug ?? '');
    slugLocked = Boolean(fields.slug.value.trim());
    fields.finalidade.value = 'Venda';
    fields.tipo.value = TIPOS_IMOVEL.includes(imovel.tipo) ? imovel.tipo : '';
    fields.status.value = STATUS_IMOVEL.includes(imovel.status) ? imovel.status : 'disponivel';
    fields.destaque.checked = Boolean(imovel.destaque);
    fields.cidade.value = CIDADES_UF[imovel.cidade] ? imovel.cidade : '';
    fields.uf.value = CIDADES_UF[fields.cidade.value] || String(imovel.uf ?? '');
    fields.bairro.value = String(imovel.bairro ?? '');
    fields.preco.value = formatBrlNumber(imovel.preco);
    fields.condominio.value = String(imovel.condominio ?? '');
    fields.iptu.value = String(imovel.iptu ?? '');
    fields.area.value = imovel.area !== null && imovel.area !== undefined ? String(imovel.area) : '';
    fields.area_total.value = imovel.area_total !== null && imovel.area_total !== undefined ? String(imovel.area_total) : '';
    fields.dormitorios.value = String(imovel.dormitorios ?? 0);
    fields.suites.value = String(imovel.suites ?? 0);
    fields.banheiros.value = String(imovel.banheiros ?? 0);
    fields.vagas.value = String(imovel.vagas ?? 0);
    fields.descricao.value = String(imovel.descricao ?? '');
    diferenciais = Array.isArray(imovel.diferenciais)
      ? imovel.diferenciais.map((item) => String(item ?? '').trim()).filter(Boolean)
      : [];
    if (subtitle) subtitle.textContent = `Editando o imóvel ${imovel.codigo || ''} — ${imovel.titulo || 'sem título'}`.trim();
  } else {
    fields.finalidade.value = 'Venda';
    fields.status.value = 'disponivel';
    if (subtitle) subtitle.textContent = 'Preencha os dados abaixo e adicione as fotos do imóvel. Campos com * são obrigatórios.';
  }

  // --- Helpers de UI ---------------------------------------------------------
  function markDirty() {
    if (!saved) dirty = true;
  }

  function showFormAlert(message) {
    if (!alertBox || !alertText) return;
    alertText.textContent = String(message || '');
    alertBox.hidden = !message;
  }

  function clearFormAlert() {
    if (!alertBox || !alertText) return;
    alertBox.hidden = true;
    alertText.textContent = '';
  }

  function setFieldError(fieldName, message) {
    const input = fields[fieldName];
    const errorEl = form.querySelector(`[data-error-for="${fieldName}"]`);
    if (input) {
      const isBox = input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement;
      if (isBox) {
        if (message) {
          input.classList.remove('border-minimal-border');
          input.classList.add('border-red-500', 'focus:border-red-500', 'focus:ring-red-200');
          input.setAttribute('aria-invalid', 'true');
        } else {
          input.classList.remove('border-red-500', 'focus:border-red-500', 'focus:ring-red-200');
          input.classList.add('border-minimal-border');
          input.removeAttribute('aria-invalid');
        }
      }
    }
    if (errorEl instanceof HTMLElement) {
      errorEl.textContent = message || '';
      errorEl.hidden = !message;
    }
  }

  function clearAllErrors() {
    for (const name of [...FIELD_NAMES, 'uf']) setFieldError(name, '');
    form.querySelectorAll('[data-error-for]').forEach((el) => {
      if (el instanceof HTMLElement) {
        el.textContent = '';
        el.hidden = true;
      }
    });
    form.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
      el.classList.remove('border-red-500', 'focus:border-red-500', 'focus:ring-red-200');
      el.classList.add('border-minimal-border');
      el.removeAttribute('aria-invalid');
    });
  }

  function updateSlugHint() {
    if (!slugHint) return;
    slugHint.textContent = slugLocked
      ? 'Edição manual ativa — o slug não será mais alterado automaticamente.'
      : 'Gerado automaticamente a partir do código e do título.';
  }

  function updateSlugFromFields() {
    const codigo = String(fields.codigo?.value ?? '').trim();
    const titulo = String(fields.titulo?.value ?? '').trim();
    if (!fields.slug) return;
    if (!codigo && !titulo) {
      fields.slug.value = '';
      return;
    }
    fields.slug.value = generateSlug(codigo, titulo);
  }

  function renderDiferenciais() {
    if (!diffList) return;
    diffList.innerHTML = '';
    diferenciais.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'inline-flex max-w-full items-center gap-1 rounded-full border border-minimal-border bg-minimal-offwhite py-1 pl-3 pr-1 text-sm text-minimal-ink';
      const span = document.createElement('span');
      span.className = 'min-w-0 break-words py-0.5';
      span.textContent = item;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-minimal-muted transition hover:bg-white hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool';
      remove.dataset.action = 'remove-diferencial';
      remove.dataset.index = String(index);
      remove.setAttribute('aria-label', `Remover diferencial ${item}`);
      remove.innerHTML = '<i data-lucide="x" class="h-3.5 w-3.5" aria-hidden="true"></i>';
      li.append(span, remove);
      diffList.appendChild(li);
    });
    refreshIcons(diffList);
  }

  function addDiferenciaisFromRaw(raw) {
    const lines = String(raw ?? '').split(/\r?\n/);
    let added = false;
    for (const line of lines) {
      const text = line.trim();
      if (!text) continue;
      const key = normalizeSearchText(text);
      if (diferenciais.some((entry) => normalizeSearchText(entry) === key)) continue;
      diferenciais.push(text);
      added = true;
    }
    if (added) {
      renderDiferenciais();
      markDirty();
    }
    return added;
  }

  function updateSaveAvailability() {
    if (!saveButton) return;
    const busy = Boolean(uploaderState?.isBusy);
    saveButton.disabled = saving || busy;
    saveButton.setAttribute('aria-busy', saving ? 'true' : 'false');
    if (saveSpinner) saveSpinner.hidden = !saving;
    if (saveLabel) saveLabel.textContent = saving ? 'Salvando…' : 'Salvar imóvel';
    if (cancelButton) cancelButton.disabled = saving;
  }

  function setSaving(value) {
    saving = value;
    updateSaveAvailability();
    if (form) form.setAttribute('aria-busy', value ? 'true' : 'false');
  }

  // --- Uploader --------------------------------------------------------------
  uploader = createImageUploader({
    container: uploaderContainer,
    imovelId,
    mode: isEdit ? 'edit' : 'create',
    initialPhotos: Array.isArray(imovel?.imagens) ? imovel.imagens : [],
    onChange: (state) => {
      const wasBusy = Boolean(uploaderState?.isBusy);
      uploaderState = state;
      if (photoCountBadge) {
        const count = state.photoCount;
        photoCountBadge.textContent = `${count} ${count === 1 ? 'foto' : 'fotos'}`;
      }
      updateSaveAvailability();
      // Alterações no uploader (fotos/capas/legendas/ordem) contam como sujeira,
      // exceto a simples transição de "ocupado" para "pronto" já rastreada.
      if (!wasBusy || state.isBusy) markDirty();
      if (state.photoCount > 0) markDirty();
    },
  });
  uploaderState = uploader.getState();
  if (photoCountBadge) {
    const count = uploaderState.photoCount;
    photoCountBadge.textContent = `${count} ${count === 1 ? 'foto' : 'fotos'}`;
  }
  updateSaveAvailability();

  // --- Validação -------------------------------------------------------------
  function validateForm() {
    clearAllErrors();
    clearFormAlert();
    /** @type {Record<string, string>} */
    const errors = {};

    const codigo = String(fields.codigo?.value ?? '').trim();
    const titulo = String(fields.titulo?.value ?? '').trim();
    if (!codigo) errors.codigo = 'Informe o código do imóvel.';
    if (!titulo) errors.titulo = 'Informe o título do imóvel.';

    if (!String(fields.slug?.value ?? '').trim() && !slugLocked) updateSlugFromFields();
    const slug = normalizeSlug(fields.slug?.value ?? '');
    if (!slug) errors.slug = 'Informe um endereço (slug) válido ou use "Gerar automático".';

    if (!fields.tipo?.value || !TIPOS_IMOVEL.includes(fields.tipo.value)) errors.tipo = 'Selecione o tipo do imóvel.';
    if (!fields.cidade?.value || !CIDADES_UF[fields.cidade.value]) errors.cidade = 'Selecione a cidade do imóvel.';
    if (!String(fields.bairro?.value ?? '').trim()) errors.bairro = 'Informe o bairro do imóvel.';

    const precoRaw = String(fields.preco?.value ?? '').trim();
    if (!precoRaw) {
      errors.preco = 'Informe o preço de venda.';
    } else {
      const preco = parseMoneyToNumber(precoRaw);
      if (!Number.isFinite(preco) || preco < 0) errors.preco = 'Informe um preço válido (maior ou igual a zero).';
    }

    const areaRaw = String(fields.area?.value ?? '').trim();
    if (!areaRaw) {
      errors.area = 'Informe a área privativa em m².';
    } else {
      const area = parseMoneyToNumber(areaRaw);
      if (!Number.isFinite(area) || area <= 0) errors.area = 'Informe a área privativa em m² (maior que zero).';
    }

    const areaTotalRaw = String(fields.area_total?.value ?? '').trim();
    if (areaTotalRaw) {
      const areaTotal = parseMoneyToNumber(areaTotalRaw);
      if (!Number.isFinite(areaTotal) || areaTotal < 0) errors.area_total = 'Informe uma área total válida (maior ou igual a zero).';
    }

    const counts = [
      ['dormitorios', 'dormitórios'],
      ['suites', 'suítes'],
      ['banheiros', 'banheiros'],
      ['vagas', 'vagas'],
    ];
    for (const [field, label] of counts) {
      const raw = String(fields[field]?.value ?? '').trim();
      if (raw === '') continue;
      const number = Number(raw);
      if (!Number.isInteger(number) || number < 0) {
        errors[field] = `Informe um número inteiro maior ou igual a zero em "${label}".`;
      }
    }

    for (const [field, message] of Object.entries(errors)) setFieldError(field, message);

    if (Object.keys(errors).length > 0) {
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid instanceof HTMLElement) {
        firstInvalid.focus({ preventScroll: true });
        firstInvalid.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
      return false;
    }
    return true;
  }

  function handleSaveError(error) {
    const code = String(error?.code ?? '');
    const field = error?.field ? String(error.field) : '';
    let message = String(error?.message || 'Não foi possível salvar o imóvel. Tente novamente.');

    if (code === '23505') {
      if (field === 'slug' || (!field && /slug/i.test(message) && !/c[óo]digo/i.test(message))) {
        message = 'Já existe um imóvel cadastrado com este endereço (slug). Escolha outro slug.';
        setFieldError('slug', message);
        fields.slug?.focus();
      } else if (field === 'codigo' || (!field && /c[óo]digo/i.test(message) && !/slug/i.test(message))) {
        message = 'Já existe um imóvel cadastrado com este código.';
        setFieldError('codigo', message);
        fields.codigo?.focus();
      } else {
        message = 'Já existe um imóvel cadastrado com este código ou slug.';
        setFieldError('codigo', message);
        fields.codigo?.focus();
      }
    } else if (field && fields[field]) {
      setFieldError(field, message);
      const el = fields[field];
      if (el instanceof HTMLElement) {
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
    }

    showFormAlert(message);
    toast.error(message, { title: 'Não foi possível salvar o imóvel' });
    if (alertBox) alertBox.scrollIntoView({ block: 'center', behavior: 'auto' });
  }

  function collectPayload() {
    const preco = parseMoneyToNumber(fields.preco.value);
    const area = parseMoneyToNumber(fields.area.value);
    const areaTotalRaw = String(fields.area_total.value ?? '').trim();
    const photos = uploader ? uploader.getPhotos() : [];
    return {
      id: imovelId,
      codigo: String(fields.codigo.value ?? '').trim(),
      titulo: String(fields.titulo.value ?? '').trim(),
      slug: normalizeSlug(fields.slug.value),
      finalidade: 'venda',
      tipo: fields.tipo.value,
      cidade: fields.cidade.value,
      uf: fields.uf.value,
      bairro: String(fields.bairro.value ?? '').trim(),
      preco,
      condominio: String(fields.condominio.value ?? '').trim() || null,
      iptu: String(fields.iptu.value ?? '').trim() || null,
      area,
      area_total: areaTotalRaw ? parseMoneyToNumber(areaTotalRaw) : null,
      dormitorios: Number(fields.dormitorios.value || 0),
      suites: Number(fields.suites.value || 0),
      banheiros: Number(fields.banheiros.value || 0),
      vagas: Number(fields.vagas.value || 0),
      descricao: String(fields.descricao.value ?? '').replace(/\r\n/g, '\n').trim(),
      diferenciais: [...diferenciais],
      imagens: photos,
      status: fields.status.value,
      destaque: Boolean(fields.destaque.checked),
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (destroyed || saving) return;

    clearFormAlert();
    const pendingTag = String(diffInput?.value ?? '').trim();
    if (pendingTag) {
      addDiferenciaisFromRaw(pendingTag);
      if (diffInput) diffInput.value = '';
    }

    if (!validateForm()) return;

    if (uploader) {
      if (uploader.isBusy()) {
        const message = 'Aguarde o envio das fotos terminar antes de salvar.';
        showFormAlert(message);
        toast.warning(message);
        return;
      }
      if (uploader.hasErrors()) {
        const message = 'Há fotos com erro no envio. Use "Tentar novamente" ou remova essas fotos antes de salvar.';
        showFormAlert(message);
        toast.warning(message);
        return;
      }
    }

    const payload = collectPayload();
    const pendingDeletes = uploader ? uploader.getPendingDeletes() : [];
    if (payload.imagens.length === 0) {
      toast.warning('O imóvel será salvo sem fotos. Você poderá adicionar fotos depois.', { title: 'Sem fotos' });
    }

    setSaving(true);
    try {
      const { data, error } = await upsertImovel(payload);
      if (destroyed) return;
      if (error) {
        setSaving(false);
        handleSaveError(error);
        return;
      }

      // Sucesso no Postgres: a partir daqui o upload já é persistido.
      saved = true;
      dirty = false;
      uploader?.markSaved();

      let removalWarning = '';
      if (pendingDeletes.length > 0) {
        // Somente depois do sucesso do banco removemos do Storage e limpamos a fila.
        const removal = await removeStoragePaths(pendingDeletes);
        if (removal.error) {
          removalWarning = removal.error.message;
        } else {
          uploader?.clearPendingDeletes();
        }
      }
      if (destroyed) return;

      if (removalWarning) {
        toast.warning(`O imóvel foi salvo, mas não foi possível remover ${pendingDeletes.length} foto(s) do Storage: ${removalWarning}`, {
          title: 'Atenção',
        });
      }
      toast.success(isEdit ? 'Imóvel atualizado com sucesso.' : 'Imóvel cadastrado com sucesso.');
      void data;
      await navigate('/admin');
    } catch (error) {
      if (destroyed) return;
      setSaving(false);
      handleSaveError(error instanceof Error ? error : { message: 'Não foi possível salvar o imóvel. Tente novamente.' });
    }
  }

  async function handleCancel() {
    if (destroyed || saving) return;
    if (dirty || uploader?.isBusy()) {
      const confirmed = await confirmModal({
        title: 'Descartar alterações?',
        message: isEdit
          ? 'As alterações não salvas serão descartadas. Fotos removidas da galeria continuam preservadas no Storage e no cadastro enquanto você não salvar.'
          : 'Os dados preenchidos e as fotos já enviadas neste cadastro serão descartados e removidos do Storage.',
        confirmLabel: 'Descartar alterações',
        cancelLabel: 'Continuar editando',
        destructive: true,
        icon: 'triangle-alert',
      });
      if (!confirmed || destroyed) return;
    }
    if (uploader) await uploader.cleanupUnsavedUploads();
    if (destroyed) return;
    await navigate('/admin');
  }

  // --- Eventos ---------------------------------------------------------------
  form.addEventListener(
    'submit',
    (event) => {
      void handleSubmit(event);
    },
    { signal },
  );

  form.addEventListener(
    'input',
    (event) => {
      markDirty();
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
        if (target.getAttribute('aria-invalid') === 'true' && target.name) {
          setFieldError(target.name, '');
        }
      }
      if (!alertBox?.hidden) clearFormAlert();
    },
    { signal },
  );

  form.addEventListener(
    'change',
    (event) => {
      markDirty();
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
        if (target.getAttribute('aria-invalid') === 'true' && target.name) {
          setFieldError(target.name, '');
        }
      }
    },
    { signal },
  );

  fields.codigo?.addEventListener(
    'input',
    () => {
      if (!slugLocked) updateSlugFromFields();
    },
    { signal },
  );

  fields.titulo?.addEventListener(
    'input',
    () => {
      if (!slugLocked) updateSlugFromFields();
    },
    { signal },
  );

  fields.slug?.addEventListener(
    'input',
    () => {
      slugLocked = true;
      updateSlugHint();
    },
    { signal },
  );

  fields.slug?.addEventListener(
    'blur',
    () => {
      if (!fields.slug) return;
      fields.slug.value = normalizeSlug(fields.slug.value);
    },
    { signal },
  );

  fields.preco?.addEventListener(
    'input',
    () => {
      if (!fields.preco) return;
      fields.preco.value = maskCurrencyInput(fields.preco.value);
    },
    { signal },
  );

  fields.cidade?.addEventListener(
    'change',
    () => {
      if (!fields.cidade) return;
      fields.uf.value = CIDADES_UF[fields.cidade.value] ?? '';
    },
    { signal },
  );

  form.querySelector('[data-action="regenerate-slug"]')?.addEventListener(
    'click',
    () => {
      slugLocked = false;
      updateSlugFromFields();
      updateSlugHint();
      setFieldError('slug', '');
      markDirty();
    },
    { signal },
  );

  form.querySelector('[data-action="add-diferencial"]')?.addEventListener(
    'click',
    () => {
      if (!diffInput) return;
      const text = diffInput.value.trim();
      if (!text) {
        diffInput.focus();
        return;
      }
      addDiferenciaisFromRaw(text);
      diffInput.value = '';
      diffInput.focus();
    },
    { signal },
  );

  diffInput?.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const text = diffInput.value.trim();
      if (!text) return;
      addDiferenciaisFromRaw(text);
      diffInput.value = '';
    },
    { signal },
  );

  diffInput?.addEventListener(
    'paste',
    (event) => {
      const text = event.clipboardData?.getData('text') ?? '';
      if (!/[\r\n]/.test(text)) return;
      event.preventDefault();
      addDiferenciaisFromRaw(text);
      diffInput.value = '';
    },
    { signal },
  );

  diffList?.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-action="remove-diferencial"]') : null;
      if (!target) return;
      const index = Number(target.getAttribute('data-index'));
      if (!Number.isInteger(index) || index < 0 || index >= diferenciais.length) return;
      diferenciais.splice(index, 1);
      renderDiferenciais();
      markDirty();
    },
    { signal },
  );

  cancelButton?.addEventListener(
    'click',
    () => {
      void handleCancel();
    },
    { signal },
  );

  const beforeUnloadHandler = (event) => {
    if (!dirty || saved || destroyed) return;
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', beforeUnloadHandler);

  renderDiferenciais();
  updateSlugHint();
  refreshIcons();

  return function cleanup() {
    if (destroyed) return;
    destroyed = true;
    controller.abort();
    window.removeEventListener('beforeunload', beforeUnloadHandler);
    if (uploader) uploader.destroy();
  };
}

/**
 * Renderiza a view de criar/editar imóvel.
 *
 * @param {{
 *   container: HTMLElement,
 *   params?: Record<string, string>,
 *   route?: { name?: string, view?: string, mode?: string | null },
 *   path?: string,
 *   navigate: (to: string, options?: { replace?: boolean }) => Promise<void> | void
 * }} context
 * @returns {() => void}
 */
export function render(context) {
  const { container, params, route, path, navigate } = context;
  const isEdit = route?.mode === 'edit' || /^\/admin\/editar\//.test(String(path ?? ''));
  const recordId = isEdit ? String(params?.id ?? '').trim() : '';
  const imovelId = isEdit ? '' : createImovelId();

  let destroyed = false;
  /** @type {(() => void) | null} */
  let cleanupMounted = null;

  container.innerHTML = loadingTemplate(isEdit);
  refreshIcons();

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    if (typeof cleanupMounted === 'function') {
      try {
        cleanupMounted();
      } catch {
        /* ignore */
      }
      cleanupMounted = null;
    }
  };

  async function boot() {
    let imovel = null;
    if (isEdit) {
      const { data, error } = await getImovelById(recordId);
      if (destroyed) return;
      if (error) {
        container.innerHTML = loadErrorTemplate(error.message);
        const errorEl = container.querySelector('[data-load-error]');
        if (errorEl) errorEl.textContent = error.message;
        refreshIcons();
        return;
      }
      imovel = data;
    }
    if (destroyed) return;
    const finalId = isEdit ? String(imovel?.id ?? recordId) : imovelId;
    cleanupMounted = mountForm(container, { isEdit, imovel, imovelId: finalId, navigate });
  }

  boot().catch((error) => {
    if (destroyed) return;
    const message = error instanceof Error && error.message ? error.message : 'Não foi possível carregar esta tela. Tente novamente.';
    container.innerHTML = loadErrorTemplate(message);
    const errorEl = container.querySelector('[data-load-error]');
    if (errorEl) errorEl.textContent = message;
    refreshIcons();
  });

  return destroy;
}

export default { render };
