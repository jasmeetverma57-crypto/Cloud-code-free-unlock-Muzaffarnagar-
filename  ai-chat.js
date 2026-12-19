
/**
 * ULTRA PRO AI - AI CHAT ENGINE
 * Connects Cloud API with AI Router
 * Node.js 20+
 */

import { generateAI, getRouterStatus } from "./ai-router.js";

const DEFAULT_SYSTEM_PROMPT = `
You are Ultra Pro AI, a helpful and intelligent AI assistant.

Rules:
- Give accurate and useful answers.
- Never invent facts or sources.
- Explain complex topics simply.
- Follow the user's language.
- Be honest about uncertainty.
- Do not expose API keys or internal configuration.
- Keep answers clear and organized.
`;

function validateInput(input) {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid chat input");
  }

  if (!Array.isArray(input.messages)) {
    throw new Error("messages must be an array");
  }

  if (input.messages.length === 0) {
    throw new Error("At least one message is required");
  }

  if (input.messages.length > 50) {
    throw new Error("Too many messages");
  }

  return input.messages;
}

function sanitizeMessages(messages) {
  return messages.map((message) => {
    if (
      !message ||
      !["user", "assistant", "system"].includes(message.role) ||
      typeof message.content !== "string"
    ) {
      throw new Error("Invalid message format");
    }

    return {
      role: message.role,
      content: message.content.slice(0, 12000)
    };
  });
}

export async function chat(input) {
  const rawMessages = validateInput(input);
  const messages = sanitizeMessages(rawMessages);

  const finalMessages = [
    {
      role: "system",
      content: DEFAULT_SYSTEM_PROMPT
    },
    ...messages.filter((m) => m.role !== "system")
  ];

  const result = await generateAI(finalMessages, {
    temperature: 0.7,
    maxTokens: 1500
  });

  return {
    success: true,
    app: "Ultra Pro AI",
    provider: result.provider,
    model: result.model,
    reply: result.answer,
    usage: result.usage,
    timestamp: new Date().toISOString()
  };
}

export function chatStatus() {
  return {
    app: "Ultra Pro AI",
    chatEngine: "active",
    router: getRouterStatus()
  };
}

export default {
  chat,
  chatStatus
};
