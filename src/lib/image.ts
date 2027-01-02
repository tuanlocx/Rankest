import { MAX_IMAGE_BYTES, MAX_UPLOAD_INPUT_BYTES } from '@/shared/constants';

export interface CompressedImage {
  blob: Blob;
  width: number;
  height: number;
  originalBytes: number;
  originalWidth: number;
  originalHeight: number;
}

interface LoadedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

const MAX_OUTPUT_EDGE = 1440;
const MAX_OUTPUT_WIDTH = 1080;
const TARGET_BYTES = 850 * 1024;

async function loadSource(file: File): Promise<LoadedSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Một số trình duyệt không giải mã được định dạng (ví dụ HEIC) bằng createImageBitmap → thử <img>.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.decoding = 'async';
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('decode-failed'));
      element.src = objectUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('decode-failed');
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    throw new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG, PNG hoặc WebP khác.');
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Không thể nén ảnh trên thiết bị này.'));
      },
      'image/jpeg',
      quality,
    );
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
}

/**
 * Nén ảnh phía client bằng Canvas trước khi upload lên Supabase Storage:
 * - Giữ tỷ lệ gốc, cạnh dài tối đa 1440px (rộng tối đa 1080px).
 * - Hạ chất lượng JPEG dần để đạt mục tiêu ~850KB, phù hợp mạng 4G.
 * - Luôn xuất JPEG (nền trắng) và đảm bảo ≤ 3MB theo giới hạn server.
 */
export async function compressImage(file: File): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn một tệp ảnh hợp lệ.');
  }
  if (file.size > MAX_UPLOAD_INPUT_BYTES) {
    throw new Error('Ảnh gốc vượt quá 15MB. Vui lòng chọn ảnh nhỏ hơn.');
  }

  const loaded = await loadSource(file);

  try {
    const fitScale = Math.min(1, MAX_OUTPUT_WIDTH / loaded.width, MAX_OUTPUT_EDGE / loaded.height);
    let width = Math.max(1, Math.round(loaded.width * fitScale));
    let height = Math.max(1, Math.round(loaded.height * fitScale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Thiết bị không hỗ trợ xử lý ảnh bằng Canvas.');

    drawCover(ctx, loaded.source, width, height);

    let quality = 0.86;
    let blob = await canvasToJpeg(canvas, quality);

    while (blob.size > TARGET_BYTES && quality > 0.58) {
      quality = Math.round((quality - 0.08) * 100) / 100;
      blob = await canvasToJpeg(canvas, quality);
    }

    while (blob.size > TARGET_BYTES && Math.max(width, height) > 720) {
      width = Math.max(1, Math.round(width * 0.82));
      height = Math.max(1, Math.round(height * 0.82));
      canvas.width = width;
      canvas.height = height;
      drawCover(ctx, loaded.source, width, height);
      blob = await canvasToJpeg(canvas, 0.78);
    }

    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error('Không thể nén ảnh xuống dưới 3MB. Vui lòng chọn ảnh khác.');
    }

    return {
      blob,
      width,
      height,
      originalBytes: file.size,
      originalWidth: loaded.width,
      originalHeight: loaded.height,
    };
  } finally {
    loaded.release();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
