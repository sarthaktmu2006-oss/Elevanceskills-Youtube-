import test from "node:test";
import assert from "node:assert/strict";
import { translateText } from "../services/translation.js";
import { sendOtpEmail } from "../services/email.js";

test("Google Cloud Translation success parses provider result (mocked fetch)", async (t) => {
  process.env.GOOGLE_CLOUD_TRANSLATION_API_KEY = "test-key";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /translation\.googleapis\.com/);
    assert.equal(options.method, "POST");
    return { ok: true, json: async () => ({ data: { translations: [{ translatedText: "Hola", detectedSourceLanguage: "en" }] } }) };
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  assert.deepEqual(await translateText("Hello", "es"), { translatedText: "Hola", detectedLanguage: "en" });
});

test("Google Cloud Translation provider errors fail closed (mocked fetch)", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
  t.after(() => { globalThis.fetch = originalFetch; });
  await assert.rejects(translateText("Hello", "es"), /request failed/);
});

test("Resend OTP delivery returns provider delivery identifier (mocked fetch)", async (t) => {
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_FROM = "test@example.com";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    assert.match(options.headers.Authorization, /^Bearer /);
    assert.match(options.body, /123456/);
    return { ok: true, json: async () => ({ id: "mock-email-id" }) };
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  assert.deepEqual(await sendOtpEmail("user@example.com", "123456"), { delivered: true, id: "mock-email-id" });
});

test("Resend OTP delivery failure rejects instead of reporting success (mocked fetch)", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  t.after(() => { globalThis.fetch = originalFetch; });
  await assert.rejects(sendOtpEmail("user@example.com", "123456"), /delivery failed/);
});
