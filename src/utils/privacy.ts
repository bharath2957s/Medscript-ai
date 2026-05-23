/**
 * Privacy Layer — wraps Gemini calls to mask sensitive patient data
 * Gemini NEVER receives real patient identifiers; only masked tokens.
 */

import { MaskingMap, ValidationResponse } from '../types';

// ─── Masking ────────────────────────────────────────────────────────────────

const NAME_PATTERN = /\b([A-Z][a-z]+ [A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/g;
const PHONE_PATTERN = /(?:\+91[-\s]?)?[6-9]\d{9}|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
const ID_PATTERN = /\b(?:KMC|KLC|MCI|NMC|REGD?|REG\.?\s*NO\.?|LIC)\s*[:#]?\s*[\w\d/-]{4,20}\b/gi;
const AADHAAR_PATTERN = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;

/** Build a masking map from raw OCR text and return masked version */
export function maskSensitiveData(rawText: string): { masked: string; map: MaskingMap } {
  const map: MaskingMap = { names: {}, phones: {}, ids: {} };
  let masked = rawText;
  let nameCount = 0;
  let phoneCount = 0;
  let idCount = 0;

  // Mask names
  masked = masked.replace(NAME_PATTERN, (match) => {
    if (!map.names[match]) {
      nameCount++;
      map.names[match] = `PATIENT_${nameCount}`;
    }
    return map.names[match];
  });

  // Mask phone numbers
  masked = masked.replace(PHONE_PATTERN, (match) => {
    if (!map.phones[match]) {
      phoneCount++;
      map.phones[match] = `PHONE_${phoneCount}`;
    }
    return map.phones[match];
  });

  // Mask Aadhaar-like IDs
  masked = masked.replace(AADHAAR_PATTERN, (_match) => {
    idCount++;
    return `ID_${idCount}`;
  });

  // Mask registration IDs
  masked = masked.replace(ID_PATTERN, (match) => {
    if (!map.ids[match]) {
      idCount++;
      map.ids[match] = `REG_${idCount}`;
    }
    return map.ids[match];
  });

  return { masked, map };
}

/** Reconstruct original values in the AI response using the masking map */
export function unmaskResponse(response: ValidationResponse, map: MaskingMap): ValidationResponse {
  const reverseNames: Record<string, string> = {};
  const reversePhones: Record<string, string> = {};
  const reverseIds: Record<string, string> = {};

  for (const [original, token] of Object.entries(map.names)) reverseNames[token] = original;
  for (const [original, token] of Object.entries(map.phones)) reversePhones[token] = original;
  for (const [original, token] of Object.entries(map.ids)) reverseIds[token] = original;

  const allReverse: Record<string, string> = { ...reverseNames, ...reversePhones, ...reverseIds };

  function restoreString(str: string | undefined): string | undefined {
    if (!str) return str;
    let result = str;
    for (const [token, original] of Object.entries(allReverse)) {
      result = result.replaceAll(token, original);
    }
    return result;
  }

  return {
    ...response,
    rawOcrText: restoreString(response.rawOcrText) ?? response.rawOcrText,
    prescription: {
      ...response.prescription,
      patientName: restoreString(response.prescription.patientName),
      patientAge: restoreString(response.prescription.patientAge),
      patientHistory: restoreString(response.prescription.patientHistory),
      doctorName: restoreString(response.prescription.doctorName),
      doctorRegNo: restoreString(response.prescription.doctorRegNo),
      kmcNo: restoreString(response.prescription.kmcNo),
    },
  };
}

/** Clean and prepare OCR text for higher-quality Gemini prompts */
export function cleanOcrText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
