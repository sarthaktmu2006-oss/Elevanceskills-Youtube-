const GOOGLE_TRANSLATE_URL = "https://translation.googleapis.com/language/translate/v2";

export const translateText = async (text, targetLanguage) => {
  const apiKey = process.env.GOOGLE_CLOUD_TRANSLATION_API_KEY?.trim();
  if (!apiKey) throw new Error("Google Cloud Translation is not configured");
  const endpoint = new URL(GOOGLE_TRANSLATE_URL);
  endpoint.searchParams.set("key", apiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ q: text, target: targetLanguage, format: "text" }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error("Google Cloud Translation request failed");
      error.status = response.status;
      throw error;
    }
    const translation = payload?.data?.translations?.[0];
    if (typeof translation?.translatedText !== "string") {
      throw new Error("Google Cloud Translation returned no translation");
    }
    return {
      translatedText: translation.translatedText,
      detectedLanguage: translation.detectedSourceLanguage || null,
    };
  } finally {
    clearTimeout(timer);
  }
};
