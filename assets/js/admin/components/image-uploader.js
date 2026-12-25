/**
 * Uploader de fotos do imóvel — Poa Floripa Imóveis (`/admin`)
 * -----------------------------------------------------------------------------
 * - Drag-and-drop no desktop + botão grande acessível no mobile.
 * - Compressão client-side (WebP ≤ 1600 px) via `/assets/js/image-webp.js`.
 * - Progresso individual: Comprimindo… → Enviando… → Concluído / Erro.
 * - Capa = índice 0; "Definir como capa"; reordenação por ←/→ e drag-and-drop.
 * - Exclusão segura (AT3):
 *     · edição de imóvel existente: remove da lista visual e enfileira o `path`
 *       em `pendingDeletes` (o Storage só é tocado depois de salvar com sucesso);
 *     · cadastro novo: rastreia `sessionUploadedPaths` para limpar arquivos
 *       enviados se o usuário cancelar/sair sem salvar.
 *
 * Contrato:
 *   const uploader = createImageUploader({
 *     container, imovelId, mode: 'create' | 'edit', initialPhotos, onChange(state)
 *   });
 *   uploader.getPhotos()               // [{ url, path, caption }] (índice 0 = capa)
 *   uploader.getPendingDeletes()       // string[] (paths a apagar após salvar)
 *   uploader.getSessionUploadedPaths() // string[]
 *   uploader.isBusy() / uploader.hasErrors()
 *   uploader.markSaved()               // confirma persistência (não limpa pendingDeletes)
 *   uploader.clearPendingDeletes()
 *   uploader.cleanupUnsavedUploads()   // remove paths enviados sem salvar
 *   uploader.destroy()
 *
 * @module admin/components/image-uploader
 */

import {
  IMOVEIS_BUCKET,
  buildPhotoPath,
  escapeHtml,
  removeStoragePaths,
  translateSupabaseError,
} from '/assets/js/imoveis-service.js';
import { compressImageToWebP } from '/assets/js/image-webp.js';
import { getSupabaseClient } from '/assets/js/supabase-client.js';
import { confirmDestructive } from '/assets/js/admin/components/confirm-modal.js';
import { toast } from '/assets/js/admin/components/toast.js';

const FILE_INPUT_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic';
const MAX_CONCURRENT_UPLOADS = 3;
const CAPTION_MAX_LENGTH = 160;

/** @type {number} */
let photoSequence = 0;

function nextPhotoId() {
  photoSequence += 1;
  return `photo-${Date.now().toString(36)}-${photoSequence}`;
}

function refreshIcons(scope) {
  const lucide = /** @type {any} */ (window).lucide;
  if (!lucide || typeof lucide.createIcons !== 'function') return;
  try {
    lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* ícones são decorativos */
  }
  void scope;
}

function errorMessageFrom(error, context = 'upload') {
  if (error && typeof error === 'object' && /** @type {any} */ (error).name === 'ImageProcessingError') {
    return String(/** @type {any} */ (error).message || 'Não foi possível processar a imagem.');
  }
  return translateSupabaseError(error, context).message;
}

function revokePreview(item) {
  if (item?.previewUrl) {
    try {
      URL.revokeObjectURL(item.previewUrl);
    } catch {
      /* ignore */
    }
    item.previewUrl = '';
  }
}

/**
 * Cria o componente de upload/gerenciamento de fotos.
 *
 * @param {{
 *   container: HTMLElement,
 *   imovelId: string,
 *   mode?: 'create' | 'edit',
 *   initialPhotos?: Array<{ url: string, path: string, caption?: string }>,
 *   onChange?: (state: {
 *     photos: Array<{ url: string, path: string, caption: string }>,
 *     pendingDeletes: string[],
 *     sessionUploadedPaths: string[],
 *     photoCount: number,
 *     isBusy: boolean,
 *     hasErrors: boolean
 *   }) => void
 * }} options
 */
export function createImageUploader(options) {
  const {
    container,
    imovelId,
    mode = 'create',
    initialPhotos = [],
    onChange = () => {},
  } = options ?? {};

  if (!container || !(container instanceof HTMLElement)) {
    throw new TypeError('createImageUploader: informe um contêiner válido.');
  }

  const imovelKey = String(imovelId ?? '').trim();
  const isEditMode = mode === 'edit';

  /** @type {Array<Record<string, any>>} */
  const items = [];
  /** @type {Set<string>} */
  const pendingDeletes = new Set();
  /** @type {Set<string>} */
  const sessionUploadedPaths = new Set();
  /** @type {Array<Record<string, any>>} */
  const queue = [];

  let disposed = false;
  let saved = false;
  let cleanupRequested = false;
  let activeUploads = 0;

  const controller = new AbortController();
  const { signal } = controller;

  // Fotos já persistidas no banco (edição)
  for (const photo of Array.isArray(initialPhotos) ? initialPhotos : []) {
    const url = String(photo?.url ?? '').trim();
    const path = String(photo?.path ?? '').trim();
    if (!url && !path) continue;
    items.push({
      id: nextPhotoId(),
      file: null,
      name: 'foto',
      url,
      path,
      caption: String(photo?.caption ?? ''),
      status: 'done',
      progress: 100,
      errorMessage: '',
      previewUrl: '',
      isExisting: true,
    });
  }

  // --- Estrutura HTML --------------------------------------------------------
  container.innerHTML = `
    <div data-image-uploader class="space-y-4">
      <div
        data-dropzone
        class="rounded-3xl border-2 border-dashed border-minimal-border bg-minimal-offwhite/70 p-4 text-center transition sm:p-6"
      >
        <input
          type="file"
          data-file-input
          class="sr-only"
          accept="${FILE_INPUT_ACCEPT}"
          multiple
          tabindex="-1"
          aria-hidden="true"
        />
        <div class="flex flex-col items-center gap-3">
          <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-pool-light text-pool-secondary" aria-hidden="true">
            <i data-lucide="image-plus" class="h-6 w-6"></i>
          </span>
          <div class="max-w-xl">
            <p class="text-sm font-semibold text-minimal-ink">Arraste as fotos para cá ou selecione no seu dispositivo</p>
            <p class="mt-1 text-xs leading-relaxed text-minimal-muted">
              JPEG, PNG, WebP ou HEIC • até 15 MB por foto • conversão automática para WebP (máx. 1600 px)
            </p>
          </div>
          <button
            type="button"
            data-pick-button
            class="admin-btn-primary inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool sm:w-auto"
          >
            <i data-lucide="upload" class="h-4 w-4" aria-hidden="true"></i>
            Selecionar fotos
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <p data-upload-summary class="text-sm font-medium text-minimal-ink" aria-live="polite">Nenhuma foto adicionada ainda.</p>
        <p data-pending-note hidden class="text-xs font-medium text-amber-800">
          As fotos removidas só serão excluídas do Storage ao salvar.
        </p>
      </div>

      <div
        data-gallery
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-live="polite"
      ></div>
    </div>
  `;

  const dropzone = /** @type {HTMLElement} */ (container.querySelector('[data-dropzone]'));
  const fileInput = /** @type {HTMLInputElement} */ (container.querySelector('[data-file-input]'));
  const pickButton = /** @type {HTMLButtonElement} */ (container.querySelector('[data-pick-button]'));
  const summaryElement = /** @type {HTMLElement} */ (container.querySelector('[data-upload-summary]'));
  const pendingNote = /** @type {HTMLElement} */ (container.querySelector('[data-pending-note]'));
  const gallery = /** @type {HTMLElement} */ (container.querySelector('[data-gallery]'));

  // --- Estado / callbacks ----------------------------------------------------
  function getPhotos() {
    return items
      .filter((item) => item.status === 'done' && item.url && item.path)
      .map((item) => ({
        url: String(item.url),
        path: String(item.path),
        caption: String(item.caption ?? '').trim(),
      }));
  }

  function getPendingDeletes() {
    return [...pendingDeletes];
  }

  function getSessionUploadedPaths() {
    return [...sessionUploadedPaths];
  }

  function isBusy() {
    return items.some((item) => item.status === 'compressing' || item.status === 'uploading');
  }

  function hasErrors() {
    return items.some((item) => item.status === 'error');
  }

  function getState() {
    const photos = getPhotos();
    return {
      photos,
      pendingDeletes: getPendingDeletes(),
      sessionUploadedPaths: getSessionUploadedPaths(),
      photoCount: photos.length,
      isBusy: isBusy(),
      hasErrors: hasErrors(),
    };
  }

  function notifyChange() {
    if (disposed && saved) return;
    try {
      onChange(getState());
    } catch {
      /* callback da view nunca deve derrubar o uploader */
    }
  }

  /**
   * Remove do Storage um caminho recém-enviado que não pertence ao banco.
   * @param {string} path
   * @returns {Promise<boolean>}
   */
  async function removeUnsavedPath(path) {
    const clean = String(path ?? '').trim();
    if (!clean) return true;
    sessionUploadedPaths.delete(clean);
    const result = await removeStoragePaths([clean]);
    if (result.error) {
      // Mantém rastreado para nova tentativa na limpeza da sessão.
      sessionUploadedPaths.add(clean);
      return false;
    }
    return true;
  }

  // --- Renderização da galeria -----------------------------------------------
  function renderGallery() {
    const doneItems = items.filter((item) => item.status === 'done');
    const coverId = doneItems[0]?.id ?? null;
    const busyCount = items.filter((item) => item.status === 'compressing' || item.status === 'uploading').length;
    const errorCount = items.filter((item) => item.status === 'error').length;
    const doneCount = doneItems.length;

    if (summaryElement) {
      if (doneCount === 0 && busyCount === 0 && errorCount === 0) {
        summaryElement.textContent = 'Nenhuma foto adicionada ainda.';
      } else {
        const parts = [];
        if (doneCount > 0) {
          parts.push(`${doneCount} ${doneCount === 1 ? 'foto pronta' : 'fotos prontas'} • a primeira é a capa`);
        }
        if (busyCount > 0) parts.push(`${busyCount} em envio`);
        if (errorCount > 0) parts.push(`${errorCount} com erro`);
        summaryElement.textContent = parts.join(' • ');
      }
    }
    if (pendingNote) pendingNote.hidden = pendingDeletes.size === 0;

    // Preserva foco/seleção do campo de legenda durante re-renderizações.
    const active = document.activeElement;
    const focusInfo =
      active instanceof HTMLInputElement &&
      gallery.contains(active) &&
      active.matches('[data-action="caption"]')
        ? {
            id: active.dataset.photoId,
            start: active.selectionStart,
            end: active.selectionEnd,
          }
        : null;

    if (items.length === 0) {
      gallery.innerHTML = `
        <div class="col-span-full rounded-2xl border border-dashed border-minimal-border bg-white/60 px-4 py-8 text-center">
          <p class="text-sm font-medium text-minimal-muted">As fotos adicionadas aparecerão aqui.</p>
          <p class="mt-1 text-xs text-minimal-muted">A primeira foto da lista é a capa exibida na vitrine.</p>
        </div>
      `;
      return;
    }

    gallery.innerHTML = items
      .map((item, index) => {
        const id = String(item.id);
        const isCover = item.id === coverId;
        const isDone = item.status === 'done';
        const isBusyItem = item.status === 'compressing' || item.status === 'uploading';
        const previewSrc = item.url || item.previewUrl || '';
        const altText = String(item.caption || item.name || 'Foto do imóvel');
        const statusLabel = item.status === 'compressing' ? 'Comprimindo…' : 'Enviando…';
        const progress = Math.max(0, Math.min(100, Number(item.progress) || 0));
        const isFirst = index === 0;
        const isLast = index === items.length - 1;
        const canDrag = isDone;

        const badge = isCover
          ? '<span class="rounded-full bg-pool px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-pool-abyss shadow">Capa</span>'
          : `<span class="rounded-full bg-white/90 px-2 py-1 text-[11px] font-semibold text-minimal-muted shadow">${index + 1}</span>`;

        const progressBlock = isBusyItem
          ? `
            <div>
              <div class="flex items-center justify-between gap-2 text-xs font-semibold text-pool-secondary">
                <span>${statusLabel}</span>
                <span>${progress}%</span>
              </div>
              <div
                class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-pool-light"
                role="progressbar"
                aria-label="${statusLabel} ${escapeHtml(altText)}"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow="${progress}"
              >
                <span class="block h-full rounded-full bg-pool transition-all" style="width:${progress}%"></span>
              </div>
            </div>
          `
          : '';

        const doneBlock = isDone
          ? `
            <p class="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <i data-lucide="circle-check" class="h-3.5 w-3.5" aria-hidden="true"></i>
              Concluído
            </p>
          `
          : '';

        const errorBlock =
          item.status === 'error'
            ? `
              <div class="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700" role="alert">
                <p class="font-semibold">Não foi possível enviar esta foto.</p>
                <p class="mt-1 break-words">${escapeHtml(item.errorMessage || 'Tente novamente.')}</p>
                <button
                  type="button"
                  data-action="retry"
                  data-photo-id="${escapeHtml(id)}"
                  class="mt-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white transition hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  <i data-lucide="rotate-cw" class="h-3.5 w-3.5" aria-hidden="true"></i>
                  Tentar novamente
                </button>
              </div>
            `
            : '';

        const coverButton =
          isDone && !isCover
            ? `
              <button
                type="button"
                data-action="make-cover"
                data-photo-id="${escapeHtml(id)}"
                class="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-pool/40 bg-pool-light px-2.5 text-xs font-semibold text-pool-secondary transition hover:bg-pool/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
              >
                <i data-lucide="image" class="h-3.5 w-3.5" aria-hidden="true"></i>
                Definir como capa
              </button>
            `
            : '';

        return `
          <article
            data-photo-card
            data-photo-id="${escapeHtml(id)}"
            draggable="${canDrag ? 'true' : 'false'}"
            class="flex flex-col overflow-hidden rounded-2xl border border-minimal-border bg-white shadow-sm transition ${isCover ? 'ring-2 ring-pool' : ''}"
            aria-label="Foto ${index + 1}${isCover ? ' (capa)' : ''}"
          >
            <div class="relative aspect-[4/3] w-full overflow-hidden bg-minimal-offwhite">
              ${
                previewSrc
                  ? `<img src="${escapeHtml(previewSrc)}" alt="${escapeHtml(altText)}" class="h-full w-full object-cover" draggable="false" loading="lazy" decoding="async" />`
                  : `<div class="flex h-full w-full items-center justify-center text-minimal-muted"><i data-lucide="image" class="h-8 w-8" aria-hidden="true"></i></div>`
              }
              <div class="absolute left-2 top-2 flex items-center gap-1.5">${badge}</div>
              ${
                canDrag
                  ? `<span class="absolute right-2 top-2 flex h-8 w-8 cursor-grab items-center justify-center rounded-full bg-white/90 text-minimal-muted shadow" title="Arraste para reordenar" aria-hidden="true"><i data-lucide="grip-vertical" class="h-4 w-4"></i></span>`
                  : ''
              }
            </div>

            <div class="flex flex-1 flex-col gap-3 p-3">
              ${doneBlock}
              ${progressBlock}
              ${errorBlock}

              <div>
                <label for="photo-caption-${escapeHtml(id)}" class="mb-1 block text-[10px] font-semibold uppercase tracking-[0.12em] text-minimal-muted">
                  Legenda (opcional)
                </label>
                <input
                  id="photo-caption-${escapeHtml(id)}"
                  type="text"
                  data-action="caption"
                  data-photo-id="${escapeHtml(id)}"
                  value="${escapeHtml(item.caption || '')}"
                  maxlength="${CAPTION_MAX_LENGTH}"
                  placeholder="Ex.: Fachada contemporânea"
                  class="min-h-[44px] w-full rounded-xl border border-minimal-border bg-white px-3 text-sm text-minimal-ink placeholder:text-minimal-muted/70 transition focus:border-pool focus:outline-none focus:ring-2 focus:ring-pool/30"
                />
              </div>

              <div class="mt-auto flex flex-wrap items-center gap-1.5 border-t border-minimal-border pt-2.5">
                ${coverButton}
                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    data-action="move-left"
                    data-photo-id="${escapeHtml(id)}"
                    ${isFirst ? 'disabled' : ''}
                    aria-label="Mover foto ${index + 1} para a esquerda"
                    title="Mover para a esquerda"
                    class="flex h-11 w-11 items-center justify-center rounded-xl border border-minimal-border bg-white text-base font-semibold text-minimal-ink transition hover:bg-minimal-offwhite disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                  >←</button>
                  <button
                    type="button"
                    data-action="move-right"
                    data-photo-id="${escapeHtml(id)}"
                    ${isLast ? 'disabled' : ''}
                    aria-label="Mover foto ${index + 1} para a direita"
                    title="Mover para a direita"
                    class="flex h-11 w-11 items-center justify-center rounded-xl border border-minimal-border bg-white text-base font-semibold text-minimal-ink transition hover:bg-minimal-offwhite disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pool"
                  >→</button>
                </div>
                <button
                  type="button"
                  data-action="remove"
                  data-photo-id="${escapeHtml(id)}"
                  aria-label="Remover foto ${index + 1}"
                  title="Remover foto"
                  class="ml-auto flex h-11 w-11 items-center justify-center rounded-xl border border-minimal-border bg-white text-red-600 transition hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  <i data-lucide="trash-2" class="h-4 w-4" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    refreshIcons(gallery);

    if (focusInfo?.id) {
      const input = gallery.querySelector(`[data-action="caption"][data-photo-id="${focusInfo.id}"]`);
      if (input instanceof HTMLInputElement) {
        input.focus({ preventScroll: true });
        try {
          input.setSelectionRange(focusInfo.start ?? input.value.length, focusInfo.end ?? input.value.length);
        } catch {
          /* ignore */
        }
      }
    }
  }

  // --- Upload ----------------------------------------------------------------
  function pumpQueue() {
    while (!disposed && activeUploads < MAX_CONCURRENT_UPLOADS && queue.length > 0) {
      const item = queue.shift();
      if (!item || !items.includes(item)) continue;
      activeUploads += 1;
      uploadItem(item).finally(() => {
        activeUploads -= 1;
        pumpQueue();
      });
    }
  }

  async function uploadItem(item) {
    item.status = 'compressing';
    item.progress = 25;
    item.errorMessage = '';
    renderGallery();
    notifyChange();

    try {
      const processed = await compressImageToWebP(item.file);
      if (disposed || cleanupRequested || !items.includes(item)) return;

      item.status = 'uploading';
      item.progress = 70;
      renderGallery();
      notifyChange();

      const client = getSupabaseClient();
      if (!client) {
        throw translateSupabaseError({ code: 'NOT_CONFIGURED' }, 'upload');
      }

      const path = buildPhotoPath(imovelKey, processed.sanitizedName, processed.extension);
      const { error: uploadError } = await client.storage.from(IMOVEIS_BUCKET).upload(path, processed.blob, {
        cacheControl: '31536000',
        contentType: processed.mimeType,
        upsert: false,
      });
      if (uploadError) throw translateSupabaseError(uploadError, 'upload');

      const { data: publicUrlData } = client.storage.from(IMOVEIS_BUCKET).getPublicUrl(path);
      const url = String(publicUrlData?.publicUrl ?? '');
      if (!url) {
        await removeStoragePaths([path]);
        throw new Error('Não foi possível obter a URL pública da foto enviada.');
      }

      // Foto removida/cancelada durante o envio: não deixa órfão no Storage.
      if (disposed || cleanupRequested || !items.includes(item)) {
        await removeStoragePaths([path]);
        return;
      }

      item.url = url;
      item.path = path;
      item.status = 'done';
      item.progress = 100;
      item.errorMessage = '';
      sessionUploadedPaths.add(path);
      revokePreview(item);
      renderGallery();
      notifyChange();
    } catch (error) {
      if (disposed || !items.includes(item)) return;
      item.status = 'error';
      item.progress = 0;
      item.errorMessage = errorMessageFrom(error, 'upload');
      renderGallery();
      notifyChange();
    }
  }

  /**
   * @param {FileList|File[]|null|undefined} fileList
   */
  function handleFiles(fileList) {
    if (disposed) return;
    const files = Array.from(fileList ?? []).filter(Boolean);
    if (files.length === 0) return;

    for (const file of files) {
      let previewUrl = '';
      try {
        previewUrl = URL.createObjectURL(file);
      } catch {
        previewUrl = '';
      }
      const item = {
        id: nextPhotoId(),
        file,
        name: String(file.name || 'foto'),
        url: '',
        path: '',
        caption: '',
        status: 'compressing',
        progress: 25,
        errorMessage: '',
        previewUrl,
        isExisting: false,
      };
      items.push(item);
      queue.push(item);
    }
    renderGallery();
    notifyChange();
    pumpQueue();
  }

  // --- Ordenação / remoção ---------------------------------------------------
  function moveItem(photoId, targetIndex) {
    const from = items.findIndex((item) => item.id === photoId);
    if (from === -1) return false;
    const clamped = Math.max(0, Math.min(items.length - 1, targetIndex));
    if (clamped === from) return false;
    const [moved] = items.splice(from, 1);
    items.splice(clamped, 0, moved);
    renderGallery();
    notifyChange();
    return true;
  }

  async function removeItem(item) {
    if (!item || disposed) return;
    const isPersisted = Boolean(item.isExisting && isEditMode);
    const position = items.indexOf(item) + 1;

    const details = item.caption
      ? [{ label: 'Legenda', value: String(item.caption) }]
      : isPersisted
        ? [{ label: 'Foto', value: `Foto ${position} da galeria` }]
        : item.name
          ? [{ label: 'Arquivo', value: String(item.name) }]
          : [];

    const confirmed = await confirmDestructive({
      title: 'Remover foto?',
      message: isPersisted
        ? 'A foto sairá da galeria e será excluída do Storage somente quando você salvar o imóvel. Se cancelar, ela permanece preservada.'
        : 'A foto será removida do envio e excluída do Storage.',
      details,
      confirmLabel: 'Remover foto',
      icon: 'trash-2',
    });
    if (!confirmed || disposed) return;

    const index = items.indexOf(item);
    if (index === -1) return;
    items.splice(index, 1);
    revokePreview(item);

    if (isPersisted && item.path) {
      // AT3: NÃO apaga no Storage agora — apenas enfileira para depois do save.
      pendingDeletes.add(String(item.path));
    } else if (item.path) {
      // Upload feito nesta sessão e ainda não persistido: pode apagar já.
      const removed = await removeUnsavedPath(String(item.path));
      if (!removed) {
        toast.warning('Não foi possível remover a foto do Storage agora. Tentaremos novamente ao sair.');
      }
    }

    renderGallery();
    notifyChange();
  }

  function retryItem(item) {
    if (!item || disposed || !item.file) return;
    if (!items.includes(item)) return;
    queue.push(item);
    renderGallery();
    notifyChange();
    pumpQueue();
  }

  // --- Eventos ---------------------------------------------------------------
  function setDropActive(active) {
    if (!dropzone) return;
    dropzone.classList.toggle('border-pool', active);
    dropzone.classList.toggle('bg-pool-light/60', active);
    dropzone.classList.toggle('border-minimal-border', !active);
    dropzone.classList.toggle('bg-minimal-offwhite/70', !active);
  }

  pickButton?.addEventListener(
    'click',
    () => {
      if (disposed) return;
      fileInput?.click();
    },
    { signal },
  );

  fileInput?.addEventListener(
    'change',
    () => {
      const files = fileInput.files;
      handleFiles(files);
      fileInput.value = '';
    },
    { signal },
  );

  const hasFilesInDrag = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

  dropzone?.addEventListener(
    'dragenter',
    (event) => {
      if (!hasFilesInDrag(event)) return;
      event.preventDefault();
      setDropActive(true);
    },
    { signal },
  );

  dropzone?.addEventListener(
    'dragover',
    (event) => {
      if (!hasFilesInDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      setDropActive(true);
    },
    { signal },
  );

  dropzone?.addEventListener(
    'dragleave',
    (event) => {
      const next = /** @type {Node|null} */ (event.relatedTarget);
      if (next && dropzone.contains(next)) return;
      setDropActive(false);
    },
    { signal },
  );

  dropzone?.addEventListener(
    'drop',
    (event) => {
      if (!hasFilesInDrag(event)) return;
      event.preventDefault();
      setDropActive(false);
      handleFiles(event.dataTransfer?.files);
    },
    { signal },
  );

  gallery?.addEventListener(
    'click',
    async (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
      if (!target || !gallery.contains(target)) return;
      const action = target.getAttribute('data-action');
      const photoId = target.getAttribute('data-photo-id');
      const item = items.find((entry) => entry.id === photoId);
      if (!item) return;

      const index = items.indexOf(item);
      if (action === 'make-cover') {
        moveItem(item.id, 0);
      } else if (action === 'move-left') {
        moveItem(item.id, index - 1);
      } else if (action === 'move-right') {
        moveItem(item.id, index + 1);
      } else if (action === 'remove') {
        await removeItem(item);
      } else if (action === 'retry') {
        retryItem(item);
      }
    },
    { signal },
  );

  gallery?.addEventListener(
    'input',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.getAttribute('data-action') !== 'caption') return;
      const item = items.find((entry) => entry.id === target.dataset.photoId);
      if (!item) return;
      item.caption = target.value.slice(0, CAPTION_MAX_LENGTH);
      notifyChange();
    },
    { signal },
  );

  // Drag-and-drop de reordenação (desktop)
  let draggingId = null;

  gallery?.addEventListener(
    'dragstart',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-photo-card]') : null;
      if (!target) return;
      const card = /** @type {HTMLElement} */ (target);
      const item = items.find((entry) => entry.id === card.dataset.photoId);
      if (!item || item.status !== 'done') {
        event.preventDefault();
        return;
      }
      draggingId = item.id;
      card.classList.add('opacity-50');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', item.id);
      }
    },
    { signal },
  );

  gallery?.addEventListener(
    'dragend',
    () => {
      draggingId = null;
      gallery.querySelectorAll('[data-photo-card]').forEach((card) => {
        card.classList.remove('opacity-50', 'ring-2', 'ring-pool');
      });
    },
    { signal },
  );

  gallery?.addEventListener(
    'dragover',
    (event) => {
      if (!draggingId) return;
      const target = event.target instanceof Element ? event.target.closest('[data-photo-card]') : null;
      if (!target || target.getAttribute('data-photo-id') === draggingId) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    },
    { signal },
  );

  gallery?.addEventListener(
    'drop',
    (event) => {
      if (!draggingId) return;
      const target = event.target instanceof Element ? event.target.closest('[data-photo-card]') : null;
      if (!target) return;
      event.preventDefault();
      const targetId = target.getAttribute('data-photo-id');
      const from = items.findIndex((item) => item.id === draggingId);
      const to = items.findIndex((item) => item.id === targetId);
      draggingId = null;
      if (from === -1 || to === -1 || from === to) return;
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved);
      renderGallery();
      notifyChange();
    },
    { signal },
  );

  // --- API pública -----------------------------------------------------------
  function markSaved() {
    saved = true;
    cleanupRequested = false;
    sessionUploadedPaths.clear();
    for (const item of items) {
      if (item.status === 'done') item.isExisting = true;
    }
    notifyChange();
  }

  function clearPendingDeletes() {
    pendingDeletes.clear();
    renderGallery();
    notifyChange();
  }

  async function cleanupUnsavedUploads() {
    if (saved) return;
    cleanupRequested = true;
    const paths = [...sessionUploadedPaths];
    sessionUploadedPaths.clear();
    if (paths.length === 0) return;
    const result = await removeStoragePaths(paths);
    if (result.error) {
      for (const path of paths) sessionUploadedPaths.add(path);
    }
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    queue.length = 0;
    for (const item of items) revokePreview(item);
    if (!saved) {
      // Limpeza best-effort dos uploads da sessão não salvos (cadastro novo/edit).
      void cleanupUnsavedUploads();
    }
  }

  renderGallery();
  refreshIcons(container);

  return {
    getPhotos,
    getPendingDeletes,
    getSessionUploadedPaths,
    isBusy,
    hasErrors,
    getState,
    markSaved,
    clearPendingDeletes,
    cleanupUnsavedUploads,
    destroy,
  };
}

export default createImageUploader;
