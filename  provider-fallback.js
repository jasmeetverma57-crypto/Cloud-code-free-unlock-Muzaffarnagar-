
/**
 * ULTRA PRO AI
 * Provider Fallback & Retry Engine
 * Node.js 20+
 *
 * Uses OpenRouter only.
 * No Gemini or Groq.
 */

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const DEFAULT_MODELS = [
  "openrouter/free"
];

const MAX_RETRIES = 2;
const RETRY_DELAY = 1200;

function getModels() {
  const configured = process.env.OPENROUTER_MODELS;

  if (!configured) {
    return DEFAULT_MODELS;
  }

  const models = configured
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);

  return models.length > 0
    ? models
    : DEFAULT_MODELS;
}

function isRetryable(error) {
  const status = error?.status;

  if (!status) {
    return true;
  }

  return [
    408,
    429,
    500,
    502,
    503,
    504
  ].includes(status);
}

function createProviderError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function requestOpenRouter(
  model,
  messages,
  options = {}
) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw createProviderError(
      "OPENROUTER_API_KEY missing",
      401
    );
  }

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    options.timeout || 60000
  );

  try {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",

        signal: controller.signal,

        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer":
            process.env.APP_URL ||
            "https://github.com",
          "X-Title": "Ultra Pro AI"
        },

        body: JSON.stringify({
          model,
          messages,
          temperature:
            options.temperature ?? 0.7,
          max_tokens:
            options.maxTokens ?? 1200
        })
      }
    );

    const data = await response.json()
      .catch(() => ({}));

    if (!response.ok) {
      throw createProviderError(
        data?.error?.message ||
        `OpenRouter error ${response.status}`,
        response.status
      );
    }

    const answer =
      data?.choices?.[0]?.message?.content;

    if (
      typeof answer !== "string" ||
      !answer.trim()
    ) {
      throw createProviderError(
        "Empty AI response",
        502
      );
    }

    return {
      success: true,
      provider: "openrouter",
      model,
      answer: answer.trim(),
      usage: data.usage || null
    };

  } finally {
    clearTimeout(timeout);
  }
}

export async function generateWithFallback(
  messages,
  options = {}
) {
  if (!Array.isArray(messages)) {
    throw new Error(
      "messages must be an array"
    );
  }

  if (messages.length === 0) {
    throw new Error(
      "messages cannot be empty"
    );
  }

  let lastError;

  const models = getModels();

  for (const model of models) {
    for (
      let attempt = 0;
      attempt <= MAX_RETRIES;
      attempt++
    ) {
      try {
        return await requestOpenRouter(
          model,
          messages,
          options
        );

      } catch (error) {
        lastError = error;

        if (!isRetryable(error)) {
          throw error;
        }

        if (attempt < MAX_RETRIES) {
          await sleep(
            RETRY_DELAY * (attempt + 1)
          );
        }
      }
    }
  }

  throw new Error(
    "All configured AI models failed: " +
    (lastError?.message || "Unknown error")
  );
}

export function getFallbackStatus() {
  return {
    provider: "OpenRouter",
    configured:
      Boolean(process.env.OPENROUTER_API_KEY),
    models: getModels(),
    retries: MAX_RETRIES,
    fallbackEnabled: true
  };
}

export default {
  generateWithFallback,
  getFallbackStatus
};
