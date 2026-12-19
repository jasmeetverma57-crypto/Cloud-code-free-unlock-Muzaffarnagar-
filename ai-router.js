
/**
 * ULTRA PRO AI
 * AI Router + Provider Fallback
 * Node.js 20+
 */

import {
  generateWithFallback,
  getFallbackStatus
} from "./provider-fallback.js";

const CONFIG = {
  provider: "openrouter",
  maxTokens: 1500,
  temperature: 0.7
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

export async function generateAI(messages, options = {}) {
  const validatedMessages = validateMessages(messages);

  const result = await generateWithFallback(validatedMessages, {
    temperature: options.temperature ?? CONFIG.temperature,
    maxTokens: options.maxTokens ?? CONFIG.maxTokens,
    timeout: options.timeout ?? 60000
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
