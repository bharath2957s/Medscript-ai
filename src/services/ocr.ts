import Tesseract from "tesseract.js";

/** Extract plain text from an image (existing behaviour — unchanged) */
export async function extractTextFromImage(imageBase64: string): Promise<string> {
  const result = await Tesseract.recognize(imageBase64, "eng");
  return result.data.text;
}

/** Extract full Tesseract result including word-level bounding boxes */
export async function extractWordsFromImage(imageBase64: string) {
  const result = await Tesseract.recognize(imageBase64, "eng");
  return result.data;
}