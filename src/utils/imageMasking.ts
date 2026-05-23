/**
 * imageMasking.ts — Privacy-safe image redaction pipeline
 *
 * Flow:
 *   1. Run Tesseract.js OCR on the raw image to get word-level bounding boxes
 *   2. Multi-strategy sensitive-data detection (regex + heuristics + context)
 *   3. Draw solid black rectangles over matched words on an HTML Canvas
 *   4. Return the redacted image as a base64 DataURL
 *
 * The returned image is what gets sent to Gemini Vision — the raw image never
 * leaves the browser.
 */

import Tesseract from 'tesseract.js';

// ─── Regex Patterns ───────────────────────────────────────────────────────────
// Title-Case names: "Rahul Sharma"
const NAME_TITLE   = /\b([A-Z][a-z]{1,}(?:\s[A-Z][a-z]{1,}){1,3})\b/g;
// ALL-CAPS names: "RAHUL SHARMA" (common in Indian printed forms)
const NAME_CAPS    = /\b([A-Z]{2,}(?:\s[A-Z]{2,}){1,3})\b/g;
// Indian mobile: 10 digits starting 6-9, with optional +91 prefix
const PHONE_IN     = /(?:\+91[-\s]?)?[6-9]\d{9}/g;
// US-style phone: 000-000-0000
const PHONE_US     = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g;
// Aadhaar: 12 digits optionally in groups of 4
const AADHAAR      = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
// Any long digit run that looks like an ID (10-16 digits)
const LONG_DIGITS  = /\b\d{10,16}\b/g;
// Registration IDs
const REG_ID       = /\b(?:KMC|KLC|MCI|NMC|REGD?|REG\.?\s*NO\.?|LIC)\s*[:#]?\s*[\w\d/-]{4,20}\b/gi;
// Words immediately after context keywords (Patient, Name, Ph, Mob, Aadhaar, DOB, Age, D\.O\.B)
const CONTEXT_KW   = /(?:patient|pt\.?|name|dr\.?|doctor|ph\.?|mob\.?|phone|mobile|aadhaar|uid|address|addr)\s*[:\-]?\s*([A-Za-z0-9][\w\s,.-]{1,60})/gi;

// ─── Types ────────────────────────────────────────────────────────────────────
export interface WordBBox {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface MaskingResult {
  maskedDataUrl: string;
  sensitiveRegionCount: number;
  ocrText: string;
}

// ─── Step 1: OCR with word-level bounding boxes ───────────────────────────────
export async function runOCRWithBBoxes(
  imageDataUrl: string
): Promise<{ fullText: string; words: WordBBox[] }> {
  const result = await Tesseract.recognize(imageDataUrl, 'eng');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = result.data as any;

  // In Tesseract.js v4+, words live at data.lines[].words[].
  // data.words[] also exists but may be empty depending on the version/build.
  // We walk BOTH sources and deduplicate by coordinates.
  const wordSet = new Map<string, WordBBox>();

  const addWord = (w: any) => {
    if (!w || !w.bbox || typeof w.text !== 'string') return;
    const text = w.text.trim();
    if (!text) return;
    const key = `${w.bbox.x0},${w.bbox.y0},${w.bbox.x1},${w.bbox.y1}`;
    if (!wordSet.has(key)) {
      wordSet.set(key, {
        text,
        x0: w.bbox.x0,
        y0: w.bbox.y0,
        x1: w.bbox.x1,
        y1: w.bbox.y1,
      });
    }
  };

  // Source 1: data.words (Tesseract v2/v3 style)
  if (Array.isArray(data.words)) {
    data.words.forEach(addWord);
  }

  // Source 2: data.lines[].words (Tesseract v4/v5/v7 style — primary source)
  if (Array.isArray(data.lines)) {
    for (const line of data.lines) {
      if (Array.isArray(line.words)) line.words.forEach(addWord);
    }
  }

  // Source 3: data.blocks[].paragraphs[].lines[].words (full hierarchy)
  if (Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      if (!Array.isArray(block.paragraphs)) continue;
      for (const para of block.paragraphs) {
        if (!Array.isArray(para.lines)) continue;
        for (const line of para.lines) {
          if (Array.isArray(line.words)) line.words.forEach(addWord);
        }
      }
    }
  }

  const words = [...wordSet.values()];

  console.debug(
    '[Privacy] OCR words:', words.length,
    '| Sample:', words.slice(0, 12).map(w => w.text).join(' ')
  );

  return { fullText: data.text ?? result.data.text, words };
}

// ─── Step 2: Multi-strategy sensitive region detection ────────────────────────
export function detectSensitiveRegions(
  words: WordBBox[],
  fullText: string
): WordBBox[] {
  const norm = (s: string) => s.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

  // ── Strategy A: collect all text spans matched by every pattern ─────────────
  const sensitiveSpans: string[] = [];

  const collectMatches = (pattern: RegExp, text: string) => {
    // Always reset lastIndex; clone with global flag
    const flags = pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g';
    const re = new RegExp(pattern.source, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const match = (m[1] ?? m[0]).trim();
      if (match) sensitiveSpans.push(match);
    }
  };

  collectMatches(NAME_TITLE,   fullText);
  collectMatches(NAME_CAPS,    fullText);
  collectMatches(PHONE_IN,     fullText);
  collectMatches(PHONE_US,     fullText);
  collectMatches(AADHAAR,      fullText);
  collectMatches(LONG_DIGITS,  fullText);
  collectMatches(REG_ID,       fullText);
  collectMatches(CONTEXT_KW,   fullText);

  console.debug('[Privacy] Sensitive spans found:', sensitiveSpans);

  // Build a normalised token set: every individual "word" from every span
  const sensitiveNorm = new Set<string>();
  for (const span of sensitiveSpans) {
    // Add the whole span (e.g. "Rahul Sharma" → "rahulsharma")
    const spanNorm = norm(span);
    if (spanNorm.length >= 2) sensitiveNorm.add(spanNorm);
    // Add each whitespace-delimited token (e.g. "Rahul", "Sharma")
    span.split(/\s+/).forEach(token => {
      const tn = norm(token);
      if (tn.length >= 2) sensitiveNorm.add(tn);
    });
  }

  console.debug('[Privacy] Normalised sensitive token set:', [...sensitiveNorm].slice(0, 20));

  // ── Strategy B: sliding-window consecutive-word matching ────────────────────
  // For name patterns: check pairs/triples of consecutive OCR words
  const sensitiveWordIndices = new Set<number>();

  // Check individual words + consecutive pairs/triples against name patterns
  const nameRe1 = new RegExp(NAME_TITLE.source, 'g');
  const nameRe2 = new RegExp(NAME_CAPS.source, 'g');

  for (let i = 0; i < words.length; i++) {
    // Single word
    const w1 = words[i].text;
    // Pair
    const w2 = i + 1 < words.length ? `${w1} ${words[i + 1].text}` : '';
    // Triple
    const w3 = i + 2 < words.length ? `${w1} ${words[i + 1].text} ${words[i + 2].text}` : '';

    const testStrings = [w2, w3].filter(Boolean);
    for (const combo of testStrings) {
      nameRe1.lastIndex = 0; nameRe2.lastIndex = 0;
      if (nameRe1.test(combo) || nameRe2.test(combo)) {
        // All words in this combo are sensitive
        const tokenCount = combo.split(' ').length;
        for (let k = 0; k < tokenCount; k++) sensitiveWordIndices.add(i + k);
      }
    }
  }

  // ── Strategy C: per-word pattern + heuristic tests ──────────────────────────
  const isSensitiveWord = (word: WordBBox, idx: number): boolean => {
    const t = word.text;
    if (!t || t.length < 2) return false;
    const tn = norm(t);

    // Already flagged by sliding window
    if (sensitiveWordIndices.has(idx)) return true;

    // Normalised token set match
    if (tn.length >= 2 && sensitiveNorm.has(tn)) return true;

    // Check if this word's normalised text appears as a substring of any sensitive span
    if (tn.length >= 3) {
      for (const span of sensitiveSpans) {
        if (norm(span).includes(tn)) return true;
      }
    }

    // Direct pattern test: phone numbers
    const phoneRe = new RegExp(PHONE_IN.source, '');
    const phoneUsRe = new RegExp(PHONE_US.source, '');
    if (phoneRe.test(t) || phoneUsRe.test(t)) return true;

    // Direct pattern test: Aadhaar
    const aadhaarRe = new RegExp(AADHAAR.source, '');
    if (aadhaarRe.test(t)) return true;

    // Heuristic: any word that is purely digits and length 10–16 → phone/Aadhaar
    if (/^\d{10,16}$/.test(t.replace(/[\s\-]/g, ''))) return true;

    // Heuristic: any word that is purely digits and length >= 10 (even with noise chars)
    const digitsOnly = t.replace(/\D/g, '');
    if (digitsOnly.length >= 10 && digitsOnly.length <= 16 && t.replace(/\d/g, '').length <= 3) return true;

    // Direct pattern test: registration IDs
    const regRe = new RegExp(REG_ID.source, 'i');
    if (regRe.test(t)) return true;

    return false;
  };

  const sensitiveWords = words.filter((w, i) => isSensitiveWord(w, i));

  console.debug(
    '[Privacy] Sensitive words detected:',
    sensitiveWords.length,
    sensitiveWords.map(w => w.text)
  );

  return sensitiveWords;
}

// ─── Step 3: Draw redaction rectangles on canvas ─────────────────────────────
export function applyRedactionToCanvas(
  imageDataUrl: string,
  regions: WordBBox[],
  padding = 5
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth;
      canvas.height = img.naturalHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('Canvas 2D context unavailable')); return; }

      ctx.drawImage(img, 0, 0);

      if (regions.length > 0) {
        ctx.fillStyle = '#000000';
        for (const r of regions) {
          const x = Math.max(0, r.x0 - padding);
          const y = Math.max(0, r.y0 - padding);
          const w = Math.min(canvas.width  - x, r.x1 - r.x0 + padding * 2);
          const h = Math.min(canvas.height - y, r.y1 - r.y0 + padding * 2);
          ctx.fillRect(x, y, w, h);
        }
      }

      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => reject(new Error('Failed to load image for redaction'));
    img.src = imageDataUrl;
  });
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────
export async function maskImageForPrivacy(
  imageDataUrl: string
): Promise<MaskingResult> {
  const { fullText, words } = await runOCRWithBBoxes(imageDataUrl);

  console.debug('[Privacy] Full OCR text:\n', fullText);

  const sensitiveRegions = detectSensitiveRegions(words, fullText);

  const maskedDataUrl = await applyRedactionToCanvas(imageDataUrl, sensitiveRegions);

  return {
    maskedDataUrl,
    sensitiveRegionCount: sensitiveRegions.length,
    ocrText: fullText,
  };
}
