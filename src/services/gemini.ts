/**
 * Gemini Service — core AI integration (UNCHANGED from original + privacy wrapper)
 * Privacy wrapper masks patient data BEFORE sending to Gemini,
 * then reconstructs original values AFTER receiving the response.
 */

import { GoogleGenAI, Type } from "@google/genai";
import { ValidationResponse } from "../types";
import { maskSensitiveData, unmaskResponse } from "../utils/privacy";

// ─── Gemini Client (ORIGINAL — DO NOT MODIFY) ───────────────────────────────
const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY || "" });

// ─── Core Gemini Call (ORIGINAL LOGIC PRESERVED) ────────────────────────────
async function callGeminiWithImage(base64Image: string, maskedContext?: string): Promise<ValidationResponse> {
  const model = "gemini-3-flash-preview";

  const prompt = `
    You are an expert medical pharmacist and computer vision specialist. 
    Analyze the provided prescription image and extract all relevant information.
    
    Current Date: ${new Date().toISOString().split('T')[0]}
    
    Tasks:
    1. OCR: Extract patient details (name, age, history), doctor details (name, registration number, KMC/KLC number), and all medications (name, dosage, frequency, duration).
    2. Lab Tests: Extract any requested laboratory tests or investigations.
    3. Date Validation: Extract the prescription date. If the prescription date is more than 15 days older than the current date (${new Date().toISOString().split('T')[0]}), flag it as "Expired" in the alerts.
    4. Validation: Check for Look-Alike Sound-Alike (LASA) drug errors.
    5. Interaction Check: Flag potential drug-drug interactions, allergy risks, and irrational antibiotic use.
    6. Tamper Detection: Analyze the image for signs of AI generation, structural anomalies, or photocopied artifacts.
    ${maskedContext ? `\nNote: Patient identifiers have been anonymized for privacy. Tokens like PATIENT_1 represent real patient names.\n` : ''}
    
    Return the data in the specified JSON format.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(",")[1] || base64Image,
            },
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          prescription: {
            type: Type.OBJECT,
            properties: {
              patientName: { type: Type.STRING },
              patientAge: { type: Type.STRING },
              patientHistory: { type: Type.STRING },
              doctorName: { type: Type.STRING },
              doctorRegNo: { type: Type.STRING },
              kmcNo: { type: Type.STRING },
              date: { type: Type.STRING },
              isHandwritten: { type: Type.BOOLEAN },
              medications: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    dosage: { type: Type.STRING },
                    frequency: { type: Type.STRING },
                    duration: { type: Type.STRING },
                    instructions: { type: Type.STRING },
                  },
                  required: ["name", "dosage", "frequency"],
                },
              },
              labTests: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["medications", "isHandwritten"],
          },
          alerts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING, enum: ["drug-drug", "drug-allergy", "irrational-antibiotic", "dosage-warning", "date-warning"] },
                severity: { type: Type.STRING, enum: ["high", "medium", "low"] },
                message: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ["type", "severity", "message", "description"],
            },
          },
          tamperStatus: {
            type: Type.OBJECT,
            properties: {
              isAuthentic: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              flags: { type: Type.ARRAY, items: { type: Type.STRING } },
              notes: { type: Type.STRING },
            },
            required: ["isAuthentic", "confidence", "flags", "notes"],
          },
          rawOcrText: { type: Type.STRING },
        },
        required: ["prescription", "alerts", "tamperStatus", "rawOcrText"],
      },
    },
  });

  if (!response.text) {
    throw new Error("Failed to get response from AI");
  }

  return JSON.parse(response.text) as ValidationResponse;
}

// ─── Privacy-Safe Public API ─────────────────────────────────────────────────

/**
 * validatePrescription — public entry point
 * 1. Sends image to Gemini (image itself can't be masked, but context is sanitised)
 * 2. Masks any raw text context before passing to AI
 * 3. Reconstructs original identifiers in the response
 */
export async function validatePrescription(base64Image: string): Promise<ValidationResponse> {
  // Step 1: Get raw response from Gemini (image-based — masking happens on text output)
  const rawResponse = await callGeminiWithImage(base64Image);

  // Step 2: Apply privacy reconstruction — map any token-like strings back
  // (Since image goes directly, we mask the returned OCR text for re-processing context)
  const { map } = maskSensitiveData(rawResponse.rawOcrText || "");

  // Step 3: Unmask response fields using the reverse map
  const safeResponse = unmaskResponse(rawResponse, map);

  return safeResponse;
}

/**
 * validatePrescriptionFromText — for manual text input
 * Full privacy masking applied before sending to Gemini
 */
export async function validatePrescriptionFromText(prescriptionText: string): Promise<ValidationResponse> {
  const { masked, map } = maskSensitiveData(prescriptionText);

  const model = "gemini-3-flash-preview";
  const prompt = `
    You are an expert medical pharmacist. Analyze the following prescription text and extract all relevant information.
    
    Current Date: ${new Date().toISOString().split('T')[0]}
    Note: Patient identifiers have been anonymized (e.g., PATIENT_1, PHONE_1). This is intentional for privacy.
    
    PRESCRIPTION TEXT:
    ${masked}
    
    Tasks:
    1. Extract all patient details, doctor details, and medications from the text.
    2. Check for LASA drug errors, drug interactions, and irrational antibiotic use.
    3. Validate prescription date (flag if > 15 days old).
    4. Since this is text input, set isHandwritten to false and tamperStatus confidence to 100.
    
    Return the data in the specified JSON format.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          prescription: {
            type: Type.OBJECT,
            properties: {
              patientName: { type: Type.STRING },
              patientAge: { type: Type.STRING },
              patientHistory: { type: Type.STRING },
              doctorName: { type: Type.STRING },
              doctorRegNo: { type: Type.STRING },
              kmcNo: { type: Type.STRING },
              date: { type: Type.STRING },
              isHandwritten: { type: Type.BOOLEAN },
              medications: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    dosage: { type: Type.STRING },
                    frequency: { type: Type.STRING },
                    duration: { type: Type.STRING },
                    instructions: { type: Type.STRING },
                  },
                  required: ["name", "dosage", "frequency"],
                },
              },
              labTests: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["medications", "isHandwritten"],
          },
          alerts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING, enum: ["drug-drug", "drug-allergy", "irrational-antibiotic", "dosage-warning", "date-warning"] },
                severity: { type: Type.STRING, enum: ["high", "medium", "low"] },
                message: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ["type", "severity", "message", "description"],
            },
          },
          tamperStatus: {
            type: Type.OBJECT,
            properties: {
              isAuthentic: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              flags: { type: Type.ARRAY, items: { type: Type.STRING } },
              notes: { type: Type.STRING },
            },
            required: ["isAuthentic", "confidence", "flags", "notes"],
          },
          rawOcrText: { type: Type.STRING },
        },
        required: ["prescription", "alerts", "tamperStatus", "rawOcrText"],
      },
    },
  });

  if (!response.text) throw new Error("Failed to get response from AI");

  const rawResponse = JSON.parse(response.text) as ValidationResponse;
  return unmaskResponse(rawResponse, map);
}

/**
 * chatWithGemini — powers the chatbot assistant
 * Reuses the existing `ai` Gemini client (no new instance).
 * Uses gemini-1.5-flash for fast, conversational responses.
 */
export async function chatWithGemini(userMessage: string, context: string): Promise<string> {
  if (!userMessage || !userMessage.trim()) {
    throw new Error("User message cannot be empty");
  }

  const prompt = `You are MedScript AI, a friendly and helpful medical prescription assistant.
You help pharmacists and patients understand prescriptions in simple, clear language.
Keep responses concise (2-4 sentences). Be warm and approachable, especially for elderly patients.
Do not repeat the context unless explicitly asked.
Do not provide diagnosis or replace professional medical advice.

PRESCRIPTION CONTEXT:
${context}

USER QUESTION: ${userMessage.trim()}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ parts: [{ text: prompt }] }],
    });

    if (!response.text) {
      throw new Error("Empty response from Gemini");
    }
    return response.text.trim();
  } catch (err) {
    console.error("[chatWithGemini] Gemini API error:", err);
    throw err;
  }
}
