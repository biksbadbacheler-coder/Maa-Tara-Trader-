/**
 * Validates and compresses uploaded Tax Invoice copies (Photo JPEG/PNG/WebP or PDF)
 * so they fit cleanly under the 750 KB Firestore document payload limit.
 */
export interface PreparedCopy {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

const MAX_BYTES = 750_000;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = src;
  });
}

export async function prepareInvoiceCopyFile(file: File): Promise<PreparedCopy> {
  const safeName = (file.name || 'invoice-copy').trim().slice(0, 160);

  if (file.type === 'application/pdf') {
    if (file.size > 520_000) {
      throw new Error('PDF is too large. Please upload a PDF under 500 KB or upload a photo.');
    }
    const dataUrl = await readAsDataUrl(file);
    if (dataUrl.length > MAX_BYTES) {
      throw new Error('Encoded PDF exceeds limit. Please upload a smaller PDF or photo.');
    }
    return {
      fileName: safeName,
      mimeType: 'application/pdf',
      dataUrl,
      sizeBytes: dataUrl.length,
    };
  }

  if (file.type.startsWith('image/')) {
    const rawUrl = await readAsDataUrl(file);
    if (rawUrl.length <= 450_000) {
      return {
        fileName: safeName,
        mimeType: file.type,
        dataUrl: rawUrl,
        sizeBytes: rawUrl.length,
      };
    }

    // Compress large phone camera photo onto canvas
    const img = await loadImage(rawUrl);
    const maxDim = 1400;
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image compression unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    for (const quality of [0.76, 0.62, 0.48]) {
      const compressed = canvas.toDataURL('image/jpeg', quality);
      if (compressed.length <= MAX_BYTES) {
        return {
          fileName: safeName.replace(/\.[^.]+$/, '.jpg'),
          mimeType: 'image/jpeg',
          dataUrl: compressed,
          sizeBytes: compressed.length,
        };
      }
    }
    throw new Error('Image could not be compressed under 750 KB. Please crop or take a clearer smaller photo.');
  }

  throw new Error('Only PDF or Image (JPG, PNG, WebP) files are supported.');
}
