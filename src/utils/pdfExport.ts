/**
 * PDF Export Utility — generates structured, clean PDF reports
 * Uses jsPDF directly (no html2canvas) for reliable, cross-platform output
 */

import jsPDF from 'jspdf';
import { ValidationResponse } from '../types';

const BRAND_DARK = [15, 23, 42] as [number, number, number];     // slate-900
const BRAND_MED = [71, 85, 105] as [number, number, number];     // slate-600  
const BRAND_LIGHT = [148, 163, 184] as [number, number, number]; // slate-400
const ACCENT = [99, 102, 241] as [number, number, number];       // indigo-500
const SUCCESS = [34, 197, 94] as [number, number, number];       // green-500
const DANGER = [239, 68, 68] as [number, number, number];        // red-500
const WARNING = [234, 179, 8] as [number, number, number];       // yellow-500
const BG_LIGHT = [248, 250, 252] as [number, number, number];    // slate-50
const WHITE = [255, 255, 255] as [number, number, number];

function setFont(doc: jsPDF, size: number, style: 'normal' | 'bold' = 'normal', color = BRAND_DARK) {
  doc.setFontSize(size);
  doc.setFont('helvetica', style);
  doc.setTextColor(...color);
}

function drawRect(doc: jsPDF, x: number, y: number, w: number, h: number, color: [number, number, number], radius = 0) {
  doc.setFillColor(...color);
  if (radius > 0) {
    doc.roundedRect(x, y, w, h, radius, radius, 'F');
  } else {
    doc.rect(x, y, w, h, 'F');
  }
}

function drawLine(doc: jsPDF, x1: number, y1: number, x2: number, y2: number, color = BRAND_LIGHT, width = 0.3) {
  doc.setDrawColor(...color);
  doc.setLineWidth(width);
  doc.line(x1, y1, x2, y2);
}

export async function downloadPDFReport(result: ValidationResponse, prescriptionImage?: string | null): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 16;
  const contentW = pageW - margin * 2;
  let y = 0;

  // ── PAGE 1: HEADER + PATIENT INFO ───────────────────────────────────────

  // Header gradient bar
  drawRect(doc, 0, 0, pageW, 52, BRAND_DARK);

  // Logo area
  doc.setFillColor(99, 102, 241);
  doc.roundedRect(margin, 12, 26, 26, 4, 4, 'F');
  setFont(doc, 14, 'bold', WHITE);
  doc.text('Rx', margin + 13, 28, { align: 'center' });

  // App name
  setFont(doc, 18, 'bold', WHITE);
  doc.text('MedScript AI', margin + 32, 22);
  setFont(doc, 7, 'normal', [148, 163, 184]);
  doc.text('PRESCRIPTION VALIDATION REPORT  •  POWERED BY GEMINI AI', margin + 32, 30);

  // Report meta
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  setFont(doc, 7, 'normal', [148, 163, 184]);
  doc.text(`Generated: ${dateStr}  ${timeStr}`, pageW - margin, 20, { align: 'right' });

  const reportId = `RPT-${Date.now().toString(36).toUpperCase()}`;
  setFont(doc, 8, 'bold', [199, 210, 254]);
  doc.text(reportId, pageW - margin, 28, { align: 'right' });

  // Privacy badge
  drawRect(doc, pageW - margin - 56, 33, 56, 10, [30, 41, 59], 2);
  setFont(doc, 6, 'bold', [99, 102, 241]);
  doc.text('🔒  PRIVACY-PROTECTED REPORT', pageW - margin - 28, 39.5, { align: 'center' });

  y = 60;

  // ── STATUS SUMMARY CARDS ────────────────────────────────────────────────
  const cardW = (contentW - 8) / 3;
  const cards = [
    {
      label: 'AUTHENTICITY',
      value: result.tamperStatus.isAuthentic ? 'PASSED' : 'FAILED',
      sub: `${result.tamperStatus.confidence}% confidence`,
      color: result.tamperStatus.isAuthentic ? SUCCESS : DANGER,
    },
    {
      label: 'SAFETY ALERTS',
      value: String(result.alerts.length),
      sub: result.alerts.filter(a => a.severity === 'high').length > 0
        ? `${result.alerts.filter(a => a.severity === 'high').length} high severity`
        : 'No high severity',
      color: result.alerts.length > 0 ? WARNING : SUCCESS,
    },
    {
      label: 'PRESCRIPTION TYPE',
      value: result.prescription.isHandwritten ? 'HANDWRITTEN' : 'DIGITAL',
      sub: 'OCR processed',
      color: ACCENT,
    },
  ];

  cards.forEach((card, i) => {
    const cx = margin + i * (cardW + 4);
    drawRect(doc, cx, y, cardW, 28, BG_LIGHT, 3);
    doc.setDrawColor(...card.color);
    doc.setLineWidth(0.5);
    doc.roundedRect(cx, y, cardW, 28, 3, 3, 'S');

    // Color top bar
    drawRect(doc, cx, y, cardW, 3, card.color, 3);

    setFont(doc, 6, 'bold', BRAND_LIGHT);
    doc.text(card.label, cx + 6, y + 10);

    setFont(doc, 11, 'bold', card.color);
    doc.text(card.value, cx + 6, y + 20);

    setFont(doc, 6, 'normal', BRAND_LIGHT);
    doc.text(card.sub, cx + 6, y + 26);
  });

  y += 36;

  // ── PATIENT & DOCTOR DETAILS ─────────────────────────────────────────────
  const rx = result.prescription;
  drawRect(doc, margin, y, contentW, 7, BRAND_DARK, 2);
  setFont(doc, 8, 'bold', WHITE);
  doc.text('PATIENT & PRESCRIBER INFORMATION', margin + 5, y + 5);
  y += 11;

  drawRect(doc, margin, y, contentW, 38, BG_LIGHT, 2);

  const fields = [
    ['Patient Name', rx.patientName || 'Not Detected'],
    ['Patient Age', rx.patientAge || 'Not Detected'],
    ['Doctor / Clinic', rx.doctorName || 'Not Detected'],
    ['Reg. / KMC No.', rx.kmcNo || rx.doctorRegNo || 'Not Detected'],
    ['Prescription Date', rx.date || 'Not Detected'],
    ['Clinical Notes', rx.patientHistory || '—'],
  ];

  const colW = contentW / 2;
  fields.forEach((field, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const fx = margin + 5 + col * colW;
    const fy = y + 7 + row * 12;

    setFont(doc, 6, 'bold', BRAND_LIGHT);
    doc.text(field[0].toUpperCase(), fx, fy);
    setFont(doc, 7, 'normal', BRAND_DARK);
    const truncated = field[1].length > 38 ? field[1].substring(0, 38) + '…' : field[1];
    doc.text(truncated, fx, fy + 5);
  });

  y += 44;

  // ── MEDICATIONS TABLE ────────────────────────────────────────────────────
  drawRect(doc, margin, y, contentW, 7, BRAND_DARK, 2);
  setFont(doc, 8, 'bold', WHITE);
  doc.text('MEDICATIONS', margin + 5, y + 5);
  y += 11;

  // Table header
  const cols = [8, 58, 25, 35, 30, 22];
  const headers = ['#', 'MEDICATION', 'DOSAGE', 'FREQUENCY', 'DURATION', 'ROUTE'];
  let cx = margin;

  drawRect(doc, margin, y, contentW, 8, [241, 245, 249], 2);
  headers.forEach((h, i) => {
    setFont(doc, 6, 'bold', BRAND_MED);
    doc.text(h, cx + 2, y + 5.5);
    cx += cols[i];
  });
  y += 10;

  rx.medications.forEach((med, idx) => {
    if (y > pageH - 40) {
      doc.addPage();
      y = 20;
    }

    const rowBg = idx % 2 === 0 ? WHITE : BG_LIGHT;
    drawRect(doc, margin, y, contentW, 9, rowBg);

    cx = margin;
    const cells = [
      String(idx + 1).padStart(2, '0'),
      med.name.toUpperCase(),
      med.dosage || '—',
      med.frequency || '—',
      med.duration || '—',
      med.instructions || '—',
    ];

    cells.forEach((cell, i) => {
      setFont(doc, i === 1 ? 7 : 6.5, i === 1 ? 'bold' : 'normal', BRAND_DARK);
      const maxW = cols[i] - 3;
      const truncated = doc.getTextWidth(cell) > maxW
        ? cell.substring(0, Math.floor(cell.length * maxW / doc.getTextWidth(cell)) - 1) + '…'
        : cell;
      doc.text(truncated, cx + 2, y + 6);
      cx += cols[i];
    });
    y += 9;
  });

  drawLine(doc, margin, y, margin + contentW, y);
  y += 6;

  // Lab tests
  if (rx.labTests && rx.labTests.length > 0) {
    if (y > pageH - 30) { doc.addPage(); y = 20; }
    setFont(doc, 7, 'bold', BRAND_DARK);
    doc.text('LAB TESTS REQUESTED:', margin, y + 4);
    y += 8;
    rx.labTests.forEach((test, i) => {
      setFont(doc, 6.5, 'normal', BRAND_MED);
      doc.text(`• ${test}`, margin + 4, y + 3);
      y += 6;
    });
    y += 4;
  }

  // ── SAFETY ALERTS ────────────────────────────────────────────────────────
  if (result.alerts.length > 0) {
    if (y > pageH - 50) { doc.addPage(); y = 20; }

    drawRect(doc, margin, y, contentW, 7, BRAND_DARK, 2);
    setFont(doc, 8, 'bold', WHITE);
    doc.text('SAFETY & INTERACTION ALERTS', margin + 5, y + 5);
    y += 11;

    const sorted = [...result.alerts].sort((a, b) => {
      const p = { high: 0, medium: 1, low: 2 };
      return p[a.severity as keyof typeof p] - p[b.severity as keyof typeof p];
    });

    sorted.forEach((alert) => {
      if (y > pageH - 30) { doc.addPage(); y = 20; }

      const severityColor = alert.severity === 'high' ? DANGER : alert.severity === 'medium' ? WARNING : ACCENT;
      const bgColor: [number, number, number] = alert.severity === 'high'
        ? [254, 242, 242] : alert.severity === 'medium' ? [255, 251, 235] : [238, 242, 255];

      drawRect(doc, margin, y, contentW, 20, bgColor, 2);
      doc.setDrawColor(...severityColor);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, y, contentW, 20, 2, 2, 'S');

      // Severity pill
      drawRect(doc, margin + 4, y + 4, 20, 6, severityColor, 1.5);
      setFont(doc, 5.5, 'bold', WHITE);
      doc.text(alert.severity.toUpperCase(), margin + 14, y + 8, { align: 'center' });

      setFont(doc, 7, 'bold', BRAND_DARK);
      doc.text(alert.message, margin + 28, y + 8);

      setFont(doc, 6, 'normal', BRAND_MED);
      const descLines = doc.splitTextToSize(alert.description, contentW - 32);
      doc.text(descLines[0] || '', margin + 28, y + 15);

      y += 24;
    });

    y += 4;
  }

  // ── TAMPER ANALYSIS ──────────────────────────────────────────────────────
  if (y > pageH - 50) { doc.addPage(); y = 20; }

  drawRect(doc, margin, y, contentW, 7, BRAND_DARK, 2);
  setFont(doc, 8, 'bold', WHITE);
  doc.text('FORENSIC AUTHENTICITY ANALYSIS', margin + 5, y + 5);
  y += 11;

  drawRect(doc, margin, y, contentW, 32, BG_LIGHT, 2);

  const authColor = result.tamperStatus.isAuthentic ? SUCCESS : DANGER;
  drawRect(doc, margin + 4, y + 4, 30, 10, authColor, 2);
  setFont(doc, 7, 'bold', WHITE);
  doc.text(result.tamperStatus.isAuthentic ? '✓  AUTHENTIC' : '✗  FLAGGED', margin + 19, y + 10.5, { align: 'center' });

  setFont(doc, 7, 'bold', BRAND_DARK);
  doc.text(`Confidence: ${result.tamperStatus.confidence}%`, margin + 40, y + 10);

  setFont(doc, 6, 'normal', BRAND_MED);
  const noteLines = doc.splitTextToSize(result.tamperStatus.notes || 'No forensic notes available.', contentW - 44);
  doc.text(noteLines.slice(0, 2), margin + 40, y + 18);

  if (result.tamperStatus.flags.length > 0) {
    setFont(doc, 6, 'bold', BRAND_LIGHT);
    doc.text('Flags: ' + result.tamperStatus.flags.join('  •  '), margin + 4, y + 28);
  }
  y += 38;

  // ── OCR TEXT ────────────────────────────────────────────────────────────
  if (result.rawOcrText) {
    if (y > pageH - 60) { doc.addPage(); y = 20; }

    drawRect(doc, margin, y, contentW, 7, BRAND_DARK, 2);
    setFont(doc, 8, 'bold', WHITE);
    doc.text('EXTRACTED OCR TEXT', margin + 5, y + 5);
    y += 11;

    const ocrLines = doc.splitTextToSize(result.rawOcrText.substring(0, 600), contentW - 8);
    const ocrH = Math.min(ocrLines.length * 4.5 + 8, 60);
    drawRect(doc, margin, y, contentW, ocrH, BG_LIGHT, 2);
    setFont(doc, 5.5, 'normal', BRAND_MED);
    doc.text(ocrLines.slice(0, 12), margin + 4, y + 7);
    y += ocrH + 6;
  }

  // ── FOOTER on each page ──────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawRect(doc, 0, pageH - 12, pageW, 12, BRAND_DARK);
    setFont(doc, 5.5, 'normal', [148, 163, 184]);
    doc.text(
      'MedScript AI — Confidential Medical Report  •  This report is generated by AI and should be reviewed by a licensed pharmacist.',
      pageW / 2,
      pageH - 5,
      { align: 'center' }
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 5, { align: 'right' });
  }

  const filename = `MedScript_${rx.patientName?.replace(/\s+/g, '_') || 'Patient'}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
}
