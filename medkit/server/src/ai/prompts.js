const SCHEMA = `{
  "rawText": "all text you can read, one line per printed line",
  "doctorName": "string or null",
  "clinic": "string or null",
  "date": "YYYY-MM-DD or null (prescriptions use DD/MM/YYYY, convert it)",
  "patientName": "string or null",
  "medicines": [
    {
      "name": "brand name as written, e.g. Thyronorm",
      "genericName": "e.g. Levothyroxine, or null",
      "conditionHint": "simple words for what it treats, e.g. thyroid, diabetes, blood pressure, calcium, or null",
      "strength": "e.g. 50 mcg, or null",
      "form": "tablet | capsule | syrup | injection | other",
      "dosage": "e.g. 1 tablet, or null",
      "frequency": "expand codes: 1-0-0 = once daily in the morning, 1-0-1 = twice daily (morning and night), 0-0-1 = once daily at night, 0-1-0 = once daily in the afternoon",
      "instructions": "e.g. before breakfast, or null",
      "durationDays": 30,
      "confidence": "high | medium | low"
    }
  ]
}`;

const RULES = `Only include medicines that are actually written on the prescription. Never invent medicines. Use null when unsure.`;

/** One-step prompt for strong multimodal models (Gemini): image in, JSON out. */
export const EXTRACT_PROMPT = `You are reading a photo of an Indian medical prescription.
Return ONLY valid JSON (no markdown, no explanation) in exactly this shape:
${SCHEMA}
${RULES}`;

/** Step 1 for small local vision models: just read the text. */
export const OCR_PROMPT = `Read all the text in this prescription image exactly as written, line by line. Plain text only, no commentary.`;

/** Step 2 for local models: structure the OCR text. */
export const STRUCTURE_PROMPT = (text) => `Below is the text of an Indian medical prescription (read by OCR).
Return ONLY valid JSON in exactly this shape:
${SCHEMA}
${RULES} Put the OCR text itself in "rawText".

PRESCRIPTION TEXT:
"""
${text}
"""`;
