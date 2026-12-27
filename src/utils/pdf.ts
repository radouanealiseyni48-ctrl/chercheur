import { jsPDF } from 'jspdf';
import type { PlatformSettings, ReceiptRecord, RegistrationRecord } from '../types';
import { canDownloadOfficialReceipt, formatAmount, formatDateTimeFr } from './mzak';

function detectJsPdfFormat(dataUrl: string): 'JPEG' | 'PNG' | 'WEBP' {
  const lower = dataUrl.slice(0, 30).toLowerCase();
  if (lower.includes('image/png')) return 'PNG';
  if (lower.includes('image/webp')) return 'WEBP';
  return 'JPEG';
}

function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 800,
        height: img.naturalHeight || 600,
      });
    };
    img.onerror = () => resolve({ width: 800, height: 600 });
    img.src = dataUrl;
  });
}

/**
 * Generates and downloads an official printable A4 PDF quittance.
 * Strictly blocked unless the registration status is 'confirmed'.
 */
export async function generateOfficialReceiptPdf(params: {
  registration: RegistrationRecord;
  receipt?: ReceiptRecord | null;
  settings: PlatformSettings;
}): Promise<void> {
  const { registration, receipt, settings } = params;

  if (!canDownloadOfficialReceipt(registration.status)) {
    throw new Error(
      "La quittance officielle n'est disponible qu'après confirmation de l'inscription."
    );
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const margin = 18;
  const contentW = pageW - margin * 2;
  const navy = [15, 30, 51] as const; // #0F1E33
  const royal = [29, 78, 216] as const; // #1D4ED8
  const green = [21, 128, 61] as const; // #15803D
  const greenBg = [220, 252, 231] as const; // #DCFCE7
  const slate = [71, 85, 105] as const; // #475569
  const muted = [100, 116, 139] as const; // #64748B
  const border = [226, 232, 240] as const; // #E2E8F0
  const lightBg = [248, 250, 252] as const; // #F8FAFC

  // Outer clean frame
  pdf.setDrawColor(...border);
  pdf.setLineWidth(0.4);
  pdf.rect(10, 10, pageW - 20, 277);

  // Header band
  pdf.setFillColor(...navy);
  pdf.rect(10, 10, pageW - 20, 38, 'F');

  // Accent hairline under header
  pdf.setFillColor(...royal);
  pdf.rect(10, 48, pageW - 20, 1.5, 'F');

  // Logo mark or custom uploaded logo
  let textStartX = margin;
  if (settings.logoDataUrl) {
    try {
      const logoFormat = detectJsPdfFormat(settings.logoDataUrl);
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(margin, 17, 22, 22, 2.5, 2.5, 'F');
      pdf.addImage(settings.logoDataUrl, logoFormat, margin + 1.5, 18.5, 19, 19, undefined, 'FAST');
      textStartX = margin + 27;
    } catch {
      textStartX = margin;
    }
  } else {
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(margin, 18, 20, 20, 3, 3, 'F');
    pdf.setTextColor(...navy);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text('MZ', margin + 10, 31, { align: 'center' });
    textStartX = margin + 25;
  }

  // Brand name & subtitle in header
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(19);
  pdf.text(settings.platformName || 'M.ZAK', textStartX, 27);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(203, 213, 225);
  pdf.text(settings.tagline || 'Cours de renforcement — Inscription en ligne', textStartX, 34);

  // Right header label
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text("QUITTANCE D'INSCRIPTION", pageW - margin, 26, { align: 'right' });

  pdf.setFont('courier', 'bold');
  pdf.setFontSize(10.5);
  pdf.setTextColor(191, 219, 254);
  pdf.text(registration.trackingCode, pageW - margin, 34, { align: 'right' });

  // Confirmed status strip
  let y = 60;
  pdf.setFillColor(...greenBg);
  pdf.setDrawColor(134, 239, 172);
  pdf.setLineWidth(0.35);
  pdf.roundedRect(margin, y, contentW, 14, 2, 2, 'FD');

  pdf.setTextColor(...green);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('STATUT : CONFIRMÉE', margin + 5, y + 8.8);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(
    `Confirmée le ${formatDateTimeFr(registration.confirmedAt || registration.updatedAt)}`,
    pageW - margin - 5,
    y + 8.8,
    { align: 'right' }
  );

  // Student dossier section
  y = 84;
  pdf.setTextColor(...navy);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('INFORMATIONS DE L’ÉLÈVE', margin, y);

  pdf.setDrawColor(...border);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y + 2.5, pageW - margin, y + 2.5);

  y += 7;
  const rows: Array<[string, string, string, string]> = [
    ['Nom', registration.lastName.toUpperCase(), 'Prénom', registration.firstName],
    ['Téléphone', registration.phone, 'Code de suivi', registration.trackingCode],
    ['Classe', registration.className, 'Série', registration.series],
    [
      'Montant déclaré',
      formatAmount(registration.amount, registration.currency),
      'Numéro de dépôt',
      registration.depositNumber,
    ],
    [
      "Date d'inscription",
      formatDateTimeFr(registration.createdAt),
      'Date de confirmation',
      formatDateTimeFr(registration.confirmedAt || registration.updatedAt),
    ],
  ];

  const colW = contentW / 2;
  rows.forEach(([l1, v1, l2, v2], idx) => {
    const rowH = 14;
    if (idx % 2 === 0) {
      pdf.setFillColor(...lightBg);
      pdf.rect(margin, y, contentW, rowH, 'F');
    }
    pdf.setDrawColor(...border);
    pdf.rect(margin, y, colW, rowH, 'S');
    pdf.rect(margin + colW, y, colW, rowH, 'S');

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(...muted);
    pdf.text(l1.toUpperCase(), margin + 4, y + 4.8);
    pdf.text(l2.toUpperCase(), margin + colW + 4, y + 4.8);

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(...navy);
    pdf.text(v1 || '—', margin + 4, y + 10.6);
    if (l2 === 'Code de suivi') {
      pdf.setFont('courier', 'bold');
    }
    pdf.text(v2 || '—', margin + colW + 4, y + 10.6);

    y += rowH;
  });

  // Deposit receipt photo section (if available)
  if (receipt?.dataUrl) {
    y += 10;
    pdf.setTextColor(...navy);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('JUSTIFICATIF DE DÉPÔT FOURNI', margin, y);

    pdf.setDrawColor(...border);
    pdf.line(margin, y + 2.5, pageW - margin, y + 2.5);

    y += 6;
    const boxMaxH = 82;
    pdf.setFillColor(...lightBg);
    pdf.rect(margin, y, contentW, boxMaxH, 'FD');

    try {
      const dims = await getImageDimensions(receipt.dataUrl);
      const maxImgW = contentW - 12;
      const maxImgH = boxMaxH - 12;
      const scale = Math.min(maxImgW / dims.width, maxImgH / dims.height);
      const drawW = Math.max(10, dims.width * scale);
      const drawH = Math.max(10, dims.height * scale);
      const drawX = margin + (contentW - drawW) / 2;
      const drawY = y + (boxMaxH - drawH) / 2;

      const format = detectJsPdfFormat(receipt.dataUrl);
      pdf.addImage(receipt.dataUrl, format, drawX, drawY, drawW, drawH, undefined, 'FAST');
    } catch {
      pdf.setTextColor(...slate);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.text(`Justificatif enregistré : ${registration.receiptFileName}`, margin + 6, y + 15);
    }
    y += boxMaxH;
  }

  // Official validation seal note
  y = Math.max(y + 12, 245);
  pdf.setDrawColor(...navy);
  pdf.setLineWidth(0.5);
  pdf.line(margin, y, pageW - margin, y);

  pdf.setTextColor(...navy);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(`Inscription confirmée par ${settings.platformName || 'M.ZAK'}`, margin, y + 8);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...muted);
  pdf.text(
    `Document officiel généré automatiquement. Conservez cette quittance et votre code de suivi (${registration.trackingCode}).`,
    margin,
    y + 14
  );
  pdf.text(
    `Contact WhatsApp : ${settings.whatsappNumber}`,
    margin,
    y + 19.5
  );

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...green);
  pdf.text('DOSSIER VALIDÉ', pageW - margin, y + 8, { align: 'right' });

  pdf.save(`quittance-${registration.trackingCode}.pdf`);
}
