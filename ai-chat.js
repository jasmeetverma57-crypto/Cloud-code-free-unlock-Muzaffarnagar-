
import { generateAI, getRouterStatus } from "./ai-router.js";

const SYSTEM_PROMPT = `
You are Ultra Pro AI, a helpful and intelligent AI assistant.
Give accurate, clear, practical answers.
Never invent facts or claim actions you did not perform.
Protect user privacy and API keys.
`;

export async function chat(input = {}) {
  const messages = Array.isArray(input.messages)
    ? input.messages
    : typeof input.message === "string"
      ? [{ role: "user", content: input.message }]
      : [];

  if (!messages.length) {
    throw new Error("Messages or message are required.");
  }

  const safeMessages = messages.map((message) => {
    if (
      !message ||
      !["system", "user", "assistant"].includes(message.role) ||
      typeof message.content !== "string"
    ) {
      throw new Error("Invalid message format.");
    }

    return {
      role: message.role,
      content: message.content.slice(0, 12000)
    };
  });

  const conversation = [
    { role: "system", content: SYSTEM_PROMPT },
    ...safeMessages.filter((m) => m.role !== "system")
  ];

  const result = await generateAI(conversation);

  return {
    success: true,
    reply: result.text ?? result.content ?? String(result),
    model: result.model ?? "openrouter/free"
  };
}

export function chatStatus() {
  return getRouterStatus();
}
