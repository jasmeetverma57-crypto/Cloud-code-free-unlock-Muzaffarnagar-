
import {
  generateAI,
  getRouterStatus
} from "./ai-router.js";

const SYSTEM_PROMPT = `
You are Ultra Pro AI.
Give helpful, accurate and practical answers.
Use clear language.
Never invent facts or claim actions you did not perform.
Protect user privacy and API keys.
`;

export async function chat(input = {}) {
  const messages = Array.isArray(input.messages)
    ? input.messages
    : typeof input.message === "string"
      ? [{ role: "user", content: input.message }]
      : [];

  if (messages.length === 0) {
    throw new Error("A message is required.");
  }

  const conversation = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages.filter(m => m.role !== "system")
  ];

  const result = await generateAI(conversation);

  return {
    success: true,
    reply: result.answer,
    provider: result.provider,
    model: result.model,
    usage: result.usage
  };
}

export function chatStatus() {
  return getRouterStatus();
}
