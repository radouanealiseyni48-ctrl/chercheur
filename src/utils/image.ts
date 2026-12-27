import {
  MAX_LOGO_DATA_URL_LENGTH,
  MAX_RECEIPT_DATA_URL_LENGTH,
} from '../config/defaults';
import type { AllowedReceiptMimeType } from '../types';
import { validateReceiptFile } from './mzak';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible de charger l'image sélectionnée."));
    img.src = src;
  });
}

async function compressImageToLimit(
  file: File,
  maxDimension: number,
  maxDataUrlLen: number
): Promise<{
  dataUrl: string;
  mimeType: AllowedReceiptMimeType;
  sizeBytes: number;
  fileName: string;
}> {
  const validation = validateReceiptFile(file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (rawDataUrl.length <= maxDataUrlLen && file.size <= 450 * 1024) {
    return {
      dataUrl: rawDataUrl,
      mimeType: validation.mimeType,
      sizeBytes: file.size,
      fileName: (file.name || 'justificatif.jpg').slice(0, 160),
    };
  }

  const img = await loadImage(rawDataUrl);
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  if (targetW > maxDimension || targetH > maxDimension) {
    const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible d'optimiser la photo sur ce navigateur.");
  }

  // White background avoids dark artifacts when converting transparent PNGs to JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const qualities = [0.82, 0.72, 0.62, 0.5, 0.4];
  let best = '';

  for (const q of qualities) {
    const candidate = canvas.toDataURL('image/jpeg', q);
    best = candidate;
    if (candidate.length <= maxDataUrlLen) {
      break;
    }
  }

  if (best.length > maxDataUrlLen) {
    // Shrink dimensions once more if image is extremely dense
    const scale = 0.65;
    canvas.width = Math.max(1, Math.round(targetW * scale));
    canvas.height = Math.max(1, Math.round(targetH * scale));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    best = canvas.toDataURL('image/jpeg', 0.65);
  }

  if (best.length > maxDataUrlLen) {
    throw new Error(
      "L'image reste trop volumineuse après compression. Veuillez prendre une photo plus légère."
    );
  }

  const baseName = (file.name || 'justificatif').replace(/\.[^.]+$/, '');
  return {
    dataUrl: best,
    mimeType: 'image/jpeg',
    sizeBytes: Math.round((best.length * 3) / 4),
    fileName: `${baseName}.jpg`.slice(0, 160),
  };
}

export function compressReceiptImage(file: File) {
  return compressImageToLimit(file, 1280, MAX_RECEIPT_DATA_URL_LENGTH);
}

export function compressLogoImage(file: File) {
  return compressImageToLimit(file, 420, MAX_LOGO_DATA_URL_LENGTH);
}

export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
