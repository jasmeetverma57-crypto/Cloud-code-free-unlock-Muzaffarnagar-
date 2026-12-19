/**
 * ULTRA PRO AI
 * AI Router + Built-in Provider Fallback
 * Node.js 20+
 */

const CONFIG = {
  provider: "openrouter",
  apiUrl: "https://openrouter.ai/api/v1/chat/completions",
  maxTokens: 1500,
  temperature: 0.7,
  timeout: 60000
};

// Models ki list Render ke env var OPENROUTER_MODELS me comma se alag karke de sakte ho.
// Pehla fail ho to agla try hota hai.
const MODELS = (process.env.OPENROUTER_MODELS || "openrouter/auto")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const fallbackState = {
  lastModel: null,
  lastError: null,
  lastSuccessAt: null,
  totalFailures: 0
};

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("Messages must be a non-empty array");
  }

  if (messages.length > 50) {
    throw new Error("Maximum 50 messages allowed");
  }

  for (const message of messages) {
    if (
      !message ||
      !["system", "user", "assistant"].includes(message.role) ||
      typeof message.content !== "string" ||
      message.content.length > 12000
    ) {
      throw new Error("Invalid message format");
    }
  }

  return messages;
}

async function callModel(model, messages, { temperature, maxTokens, timeout }) {
  const res = await fetch(CONFIG.apiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens
    }),
    signal: AbortSignal.timeout(timeout)
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const answer = data?.choices?.[0]?.message?.content;

  if (!answer) {
    throw new Error("Empty response from model");
  }

  return {
    provider: CONFIG.provider,
    model: data.model || model,
    answer,
    usage: data.usage || null
  };
}

async function generateWithFallback(messages, options) {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  let lastError;

  for (const model of MODELS) {
    try {
      const result = await callModel(model, messages, options);
      fallbackState.lastModel = result.model;
      fallbackState.lastSuccessAt = new Date().toISOString();
      fallbackState.lastError = null;
      return result;
    } catch (err) {
      lastError = err;
      fallbackState.totalFailures += 1;
      fallbackState.lastError = err.message;
      console.error(`Model failed: ${model} -> ${err.message}`);

      // Galat API key ho to dusre model try karne ka fayda nahi
      if (err.status === 401 || err.status === 403) break;
    }
  }

  throw lastError || new Error("All models failed");
}

function getFallbackStatus() {
  return {
    models: MODELS,
    ...fallbackState
  };
}

export async function generateAI(messages, options = {}) {
  const validatedMessages = validateMessages(messages);

  const result = await generateWithFallback(validatedMessages, {
    temperature: options.temperature ?? CONFIG.temperature,
    maxTokens: options.maxTokens ?? CONFIG.maxTokens,
    timeout: options.timeout ?? CONFIG.timeout
  });

  return {
    success: true,
    provider: result.provider,
    model: result.model,
    answer: result.answer,
    usage: result.usage || null
  };
}

export function getRouterStatus() {
  return {
    router: "Ultra Pro AI",
    provider: CONFIG.provider,
    fallback: getFallbackStatus(),
    configured: Boolean(process.env.OPENROUTER_API_KEY),
    status: "ready"
  };
}

export default {
  generateAI,
  getRouterStatus
};