
/**
 * ULTRA PRO AI - SMART AI ROUTER
 * OpenRouter LLM Integration
 * Node.js 20+
 *
 * Features:
 * - OpenRouter API connection
 * - Multiple model fallback
 * - Automatic retry
 * - Timeout protection
 * - Rate limit handling
 * - Secure API key via environment variable
 */

import https from "node:https";

const CONFIG = {
  provider: "openrouter",
  apiUrl: "https://openrouter.ai/api/v1/chat/completions",
  timeout: 60000,
  maxRetries: 2,

  // Models in fallback order
  models: [
    "openrouter/free"
  ]
};

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

function getApiKey() {
  const key = process.env.OPENROUTER_API_KEY;

  if (!key) {
    throw new Error(
      "OPENROUTER_API_KEY missing in server environment"
    );
  }

  return key.trim();
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("Messages must be a non-empty array");
  }

  for (const message of messages) {
    if (
      !message ||
      typeof message.content !== "string" ||
      !["system", "user", "assistant"].includes(message.role)
    ) {
      throw new Error("Invalid chat message format");
    }
  }

  return messages;
}

async function requestModel(model, messages, options = {}) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    CONFIG.timeout
  );

  try {
    const response = await fetch(CONFIG.apiUrl, {
      method: "POST",
      signal: controller.signal,

      headers: {
        "Authorization": `Bearer ${getApiKey()}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.APP_URL || "https://github.com",
        "X-Title": "Ultra Pro AI"
      },

      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 1200
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(
        data?.error?.message || `Provider error ${response.status}`
      );

      error.status = response.status;
      throw error;
    }

    const answer = data?.choices?.[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("Provider returned an empty answer");
    }

    return {
      success: true,
      provider: CONFIG.provider,
      model,
      answer: answer.trim(),
      usage: data.usage || null
    };

  } finally {
    clearTimeout(timer);
  }
}

export async function generateAI(messages, options = {}) {
  validateMessages(messages);

  let lastError;

  for (const model of CONFIG.models) {
    for (let attempt = 0; attempt <= CONFIG.maxRetries; attempt++) {
      try {
        return await requestModel(model, messages, options);

      } catch (error) {
        lastError = error;

        // Don't retry authentication or invalid request errors
        if (
          error.status === 401 ||
          error.status === 403 ||
          error.status === 400
        ) {
          throw error;
        }

        if (attempt < CONFIG.maxRetries) {
          await sleep(1000 * (attempt + 1));
        }
      }
    }
  }

  throw new Error(
    `All AI attempts failed: ${lastError?.message || "Unknown error"}`
  );
}

export function getRouterStatus() {
  return {
    provider: CONFIG.provider,
    configured: Boolean(process.env.OPENROUTER_API_KEY),
    models: CONFIG.models,
    status: "ready"
  };
}
