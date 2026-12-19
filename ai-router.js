
/**
 * ULTRA PRO AI
 * AI Router + Provider Fallback
 * Node.js 20+
 *
 * Gemini: Disabled
 * Groq: Disabled
 * Provider: OpenRouter
 */

import {
  generateWithFallback,
  getFallbackStatus
} from "./provider-fallback.js";

// ==========================================
// ROUTER CONFIG
// ==========================================

const CONFIG = {
  provider: "openrouter",
  maxTokens: 1500,
  temperature: 0.7
};

// ==========================================
// MESSAGE VALIDATION
// ==========================================

function validateMessages(messages) {
  if (!Array.isArray(messages)) {
    throw new Error("Messages must be an array");
  }

  if (messages.length === 0) {
    throw new Error("Messages cannot be empty");
  }

  if (messages.length > 50) {
    throw new Error("Maximum 50 messages allowed");
  }

  for (const message of messages) {
    if (
      !message ||
      !["system", "user", "assistant"].includes(message.role) ||
      typeof message.content !== "string"
    ) {
      throw new Error("Invalid message format");
    }

    if (message.content.length > 12000) {
      throw new Error("Message is too long");
    }
  }

  return messages;
}

// ==========================================
// AI GENERATION
// ==========================================

export async function generateAI(messages, options = {}) {
  const validatedMessages = validateMessages(messages);

  const result = await generateWithFallback(
    validatedMessages,
    {
      temperature:
        options.temperature ?? CONFIG.temperature,

      maxTokens:
        options.maxTokens ?? CONFIG.maxTokens,

      timeout:
        options.timeout ?? 60000
    }
  );

  return {
    success: true,
    provider: result.provider,
    model: result.model,
    answer: result.answer,
    usage: result.usage || null
  };
}

// ==========================================
// ROUTER STATUS
// ==========================================

export function getRouterStatus() {
  return {
    router: "Ultra Pro AI",
    provider: CONFIG.provider,
    fallback: getFallbackStatus(),
    configured:
      Boolean(process.env.OPENROUTER_API_KEY),
    status: "ready"
  };
}

// ==========================================
// DEFAULT EXPORT
// ==========================================

export default {
  generateAI,
  getRouterStatus
};
