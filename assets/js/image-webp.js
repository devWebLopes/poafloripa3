/**
 * Pipeline client-side de imagens — Poa Floripa Imóveis
 * -----------------------------------------------------------------------------
 * Responsabilidades:
 * 1. Validar o arquivo de origem (tipo e limite de 15 MB).
 * 2. Redimensionar proporcionalmente para no máximo 1600 px no maior lado,
 *    sem ampliar fotos menores.
 * 3. Codificar em `image/webp` (qualidade 0.82); se o navegador não suportar
 *    codificação WebP, cair para `image/jpeg` (qualidade 0.85) com fundo branco.
 * 4. Corrigir a orientação EXIF (via `createImageBitmap`/`<img>`) e remover
 *    metadados sensíveis (GPS etc.) ao redesenhar a imagem no `<canvas>`.
 * 5. Sanitizar o nome do arquivo (`[a-z0-9-]`, ~40 caracteres).
 *
 * Stack zero-build: ES Module nativo, sem dependências externas.
 */

/** Maior lado permitido na imagem final (px). */
export const MAX_IMAGE_DIMENSION = 1600;

/** Qualidade de codificação WebP (0–1). */
export const WEBP_QUALITY = 0.82;

/** Qualidade de codificação JPEG usada apenas no fallback (0–1). */
export const JPEG_QUALITY = 0.85;

/** Limite do arquivo original antes da compressão (15 MB). */
export const MAX_SOURCE_FILE_BYTES = 15 * 1024 * 1024;

/** Limite de saída aceito pelo bucket `imoveis-fotos` (5 MB). */
export const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;

/** Tipos MIME aceitos na seleção (HEIC é convertido pelo sistema no iOS). */
export const ACCEPTED_IMAGE_TYPES = Object.freeze([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp|heic|heif)$/i;

/**
 * Erro de processamento de imagem com mensagem amigável em pt-BR.
 */
export class ImageProcessingError extends Error {
  /**
   * @param {string} message Mensagem em pt-BR pronta para exibição.
   * @param {{ code?: string, cause?: unknown }} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = 'ImageProcessingError';
    /** @type {string} */
    this.code = options.code ?? 'IMAGE_ERROR';
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

/**
 * @typedef {Object} ProcessedImage
 * @property {Blob} blob Imagem comprimida pronta para upload.
 * @property {'image/webp'|'image/jpeg'} mimeType Tipo MIME real do blob gerado.
 * @property {'webp'|'jpg'} extension Extensão recomendada para o arquivo.
 * @property {number} width Largura final em px.
 * @property {number} height Altura final em px.
 * @property {number} quality Qualidade usada na codificação.
 * @property {boolean} usedJpegFallback `true` quando o navegador não codificou WebP.
 * @property {string} originalName Nome original do arquivo.
 * @property {string} sanitizedName Nome sanitizado (sem extensão, `[a-z0-9-]`).
 * @property {number} originalSizeBytes Tamanho do arquivo original em bytes.
 * @property {number} sizeBytes Tamanho do blob final em bytes.
 */

/**
 * Sanitiza o nome do arquivo: minúsculas, sem acentos, apenas `[a-z0-9-]`,
 * sem extensão, truncado em `maxLength` caracteres.
 * @param {string} name Nome original (com ou sem extensão).
 * @param {number} [maxLength=40]
 * @returns {string} Nome seguro (mínimo `'foto'`).
 */
export function sanitizeFileName(name, maxLength = 40) {
  const raw = typeof name === 'string' ? name : '';
  const withoutExtension = raw.replace(IMAGE_EXTENSION_PATTERN, '');
  const slug = withoutExtension
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

  const limit = Number.isFinite(maxLength) && maxLength > 0 ? Math.floor(maxLength) : 40;
  const truncated = slug.slice(0, limit).replace(/-+$/g, '');
  return truncated || 'foto';
}

/**
 * Calcula as dimensões finais mantendo a proporção e sem ampliar imagens
 * menores que `maxDimension`.
 * @param {number} width Largura original em px.
 * @param {number} height Altura original em px.
 * @param {number} [maxDimension=MAX_IMAGE_DIMENSION] Maior lado máximo.
 * @returns {{ width: number, height: number, scale: number }}
 */
export function calculateTargetSize(width, height, maxDimension = MAX_IMAGE_DIMENSION) {
  const sourceWidth = Number(width);
  const sourceHeight = Number(height);
  const limit = Number.isFinite(maxDimension) && maxDimension > 0 ? maxDimension : MAX_IMAGE_DIMENSION;

  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: 1, height: 1, scale: 1 };
  }

  const longestSide = Math.max(sourceWidth, sourceHeight);
  if (longestSide <= limit) {
    return { width: Math.round(sourceWidth), height: Math.round(sourceHeight), scale: 1 };
  }

  const scale = limit / longestSide;
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
    scale,
  };
}

/**
 * Verifica se o arquivo tem tipo/extensão de imagem aceitos.
 * @param {File|Blob|null|undefined} file
 * @returns {boolean}
 */
export function isAcceptedImageFile(file) {
  if (!file || typeof file !== 'object') return false;
  const type = String(file.type ?? '').toLowerCase();
  if (ACCEPTED_IMAGE_TYPES.includes(type)) return true;
  return IMAGE_EXTENSION_PATTERN.test(String(file.name ?? ''));
}

/**
 * Valida o arquivo antes da compressão; lança `ImageProcessingError` em pt-BR
 * quando inválido (sem arquivo, tipo não suportado, vazio ou > 15 MB).
 * @param {File|Blob} file
 * @returns {true}
 * @throws {ImageProcessingError}
 */
export function assertValidImageFile(file) {
  if (!file || typeof file !== 'object' || typeof file.size !== 'number') {
    throw new ImageProcessingError('Nenhuma foto foi selecionada. Escolha uma imagem para enviar.', { code: 'NO_FILE' });
  }

  if (file.size === 0) {
    throw new ImageProcessingError('O arquivo selecionado está vazio. Escolha outra foto.', { code: 'EMPTY_FILE' });
  }

  if (!isAcceptedImageFile(file)) {
    throw new ImageProcessingError(
      'Formato não suportado. Envie fotos em JPEG, PNG ou WebP (fotos HEIC do iPhone são convertidas pelo sistema ao selecionar).',
      { code: 'UNSUPPORTED_TYPE' },
    );
  }

  if (file.size > MAX_SOURCE_FILE_BYTES) {
    const label = file.name ? `"${file.name}"` : 'selecionada';
    throw new ImageProcessingError(
      `A foto ${label} ultrapassa o limite de 15 MB. Reduza a imagem antes de enviar.`,
      { code: 'FILE_TOO_LARGE' },
    );
  }

  return true;
}

/**
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function clampQuality(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(1, Math.max(0.1, number));
}

/**
 * Cria um canvas (OffscreenCanvas quando disponível, senão `<canvas>`).
 * @param {number} width
 * @param {number} height
 * @returns {HTMLCanvasElement|OffscreenCanvas}
 */
function createCanvas(width, height) {
  if (typeof OffscreenCanvas === 'function') {
    try {
      return new OffscreenCanvas(width, height);
    } catch {
      /* usa <canvas> como fallback */
    }
  }
  if (typeof document === 'undefined') {
    throw new ImageProcessingError('Ambiente sem suporte a canvas para processar imagens.', { code: 'CANVAS_UNAVAILABLE' });
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * @param {HTMLCanvasElement|OffscreenCanvas} canvas
 * @returns {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D}
 */
function get2dContext(canvas) {
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) {
    throw new ImageProcessingError(
      'Seu navegador não suporta o processamento de imagens necessário. Atualize o navegador e tente novamente.',
      { code: 'CANVAS_UNAVAILABLE' },
    );
  }
  return context;
}

/**
 * Converte o canvas em Blob; retorna `null` se o navegador falhar.
 * @param {HTMLCanvasElement|OffscreenCanvas} canvas
 * @param {string} type
 * @param {number} quality
 * @returns {Promise<Blob|null>}
 */
async function canvasToBlob(canvas, type, quality) {
  try {
    if (typeof canvas.convertToBlob === 'function') {
      return await canvas.convertToBlob({ type, quality });
    }
    return await new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob ?? null), type, quality);
    });
  } catch {
    return null;
  }
}

/**
 * @param {Blob|null} blob
 * @returns {boolean}
 */
function isWebpBlob(blob) {
  return Boolean(blob && blob.size > 0 && blob.type === 'image/webp');
}

/**
 * @param {string} url
 * @returns {Promise<HTMLImageElement>}
 */
function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Falha ao decodificar a imagem.'));
    image.src = url;
  });
}

/**
 * Decodifica o arquivo respeitando a orientação EXIF da câmera.
 * @param {File|Blob} file
 * @returns {Promise<{ source: ImageBitmap|HTMLImageElement, width: number, height: number, release: () => void }>}
 */
async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => {
          try {
            bitmap.close();
          } catch {
            /* ignora */
          }
        },
      };
    } catch {
      /* tenta via <img> (ex.: Safari antigo ou HEIC) */
    }
  }

  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new ImageProcessingError('Não foi possível abrir esta imagem neste navegador.', { code: 'DECODE_FAILED' });
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImageElement(objectUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    return {
      source: image,
      width,
      height,
      release: () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          /* ignora */
        }
      },
    };
  } catch (error) {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      /* ignora */
    }
    throw new ImageProcessingError(
      'Não foi possível abrir esta imagem. O formato pode não ser compatível com o navegador (ex.: HEIC em computador).',
      { code: 'DECODE_FAILED', cause: error },
    );
  }
}

/**
 * Redimensiona e converte uma foto para WebP (ou JPEG como fallback),
 * pronta para upload no bucket `imoveis-fotos`.
 *
 * @param {File|Blob} file Arquivo escolhido pelo usuário.
 * @param {{
 *   maxDimension?: number,
 *   webpQuality?: number,
 *   jpegQuality?: number,
 * }} [options]
 * @returns {Promise<ProcessedImage>}
 * @throws {ImageProcessingError} Erros com mensagem em pt-BR.
 */
export async function compressImageToWebP(file, options = {}) {
  assertValidImageFile(file);

  const maxDimension = Number(options.maxDimension) > 0 ? Number(options.maxDimension) : MAX_IMAGE_DIMENSION;
  const webpQuality = clampQuality(options.webpQuality, WEBP_QUALITY);
  const jpegQuality = clampQuality(options.jpegQuality, JPEG_QUALITY);

  const decoded = await decodeImage(file);

  try {
    const target = calculateTargetSize(decoded.width, decoded.height, maxDimension);
    const canvas = createCanvas(target.width, target.height);
    const context = get2dContext(canvas);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(decoded.source, 0, 0, target.width, target.height);

    let blob = await canvasToBlob(canvas, 'image/webp', webpQuality);
    let mimeType = 'image/webp';
    let extension = 'webp';
    let quality = webpQuality;
    let usedJpegFallback = false;

    if (!isWebpBlob(blob)) {
      // Fallback JPEG (0.85) com fundo branco para preservar transparências de PNG/WebP.
      usedJpegFallback = true;
      mimeType = 'image/jpeg';
      extension = 'jpg';
      quality = jpegQuality;

      const fallbackCanvas = createCanvas(target.width, target.height);
      const fallbackContext = get2dContext(fallbackCanvas);
      fallbackContext.fillStyle = '#FFFFFF';
      fallbackContext.fillRect(0, 0, target.width, target.height);
      fallbackContext.imageSmoothingEnabled = true;
      fallbackContext.imageSmoothingQuality = 'high';
      fallbackContext.drawImage(decoded.source, 0, 0, target.width, target.height);

      blob = await canvasToBlob(fallbackCanvas, 'image/jpeg', jpegQuality);
      if (!blob || blob.size === 0 || blob.type !== 'image/jpeg') {
        throw new ImageProcessingError(
          'Não foi possível converter esta imagem no navegador. Tente enviar em JPEG ou PNG.',
          { code: 'ENCODE_FAILED' },
        );
      }
    } else if (blob.size > MAX_OUTPUT_BYTES) {
      // Segurança extra: recompacta em qualidade menor se o WebP passar de 5 MB.
      const compact = await canvasToBlob(canvas, 'image/webp', 0.6);
      if (isWebpBlob(compact) && compact.size < blob.size) {
        blob = compact;
        quality = 0.6;
      }
    }

    if (!blob || blob.size === 0) {
      throw new ImageProcessingError('Não foi possível gerar a imagem comprimida. Tente novamente.', {
        code: 'ENCODE_FAILED',
      });
    }

    if (blob.size > MAX_OUTPUT_BYTES) {
      throw new ImageProcessingError(
        'A imagem continua acima de 5 MB mesmo após a compressão. Escolha uma foto menor.',
        { code: 'OUTPUT_TOO_LARGE' },
      );
    }

    return {
      blob,
      mimeType: /** @type {'image/webp'|'image/jpeg'} */ (mimeType),
      extension: /** @type {'webp'|'jpg'} */ (extension),
      width: target.width,
      height: target.height,
      quality,
      usedJpegFallback,
      originalName: String(file.name ?? 'foto'),
      sanitizedName: sanitizeFileName(file.name),
      originalSizeBytes: Number(file.size ?? 0),
      sizeBytes: blob.size,
    };
  } finally {
    decoded.release();
  }
}
