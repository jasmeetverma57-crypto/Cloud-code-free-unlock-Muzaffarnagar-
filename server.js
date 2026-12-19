/**
 * ULTRA PRO AI - SECURED MCP CLOUD SERVER
 * Node.js 20+
 *
 * Express + MCP + AI Chat + OpenRouter
 * Remote Config + Authentication + Rate Limiting (built-in)
 */

import express from "express";
import cors from "cors";
import { timingSafeEqual } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

import { chat, chatStatus } from "./ai-chat.js";
import { getPublicConfig } from "./app-config.js";

// ==========================================
// RATE LIMITER (built-in)
// In-memory: server restart par reset ho jata hai.
// ==========================================

const WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60000);
const MAX_REQUESTS = Number(process.env.RATE_LIMIT_MAX || 20);
const MAX_AI_REQUESTS = Number(process.env.AI_RATE_LIMIT_MAX || 5);

const rateClients = new Map();

function getClientKey(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function createRateLimiter(options = {}) {
  const maxRequests = options.maxRequests || MAX_REQUESTS;
  const windowMs = options.windowMs || WINDOW_MS;

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const key = `${options.name || "general"}:${getClientKey(req)}`;

    let record = rateClients.get(key);

    if (!record || now - record.start >= windowMs) {
      record = { start: now, count: 0 };
      rateClients.set(key, record);
    }

    record.count++;

    if (record.count > maxRequests) {
      const retryAfter = Math.ceil((windowMs - (now - record.start)) / 1000);

      res.setHeader("Retry-After", String(Math.max(1, retryAfter)));

      return res.status(429).json({
        success: false,
        error: "Too many requests",
        retryAfterSeconds: retryAfter
      });
    }

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader(
      "X-RateLimit-Remaining",
      String(Math.max(0, maxRequests - record.count))
    );

    next();
  };
}

const generalRateLimiter = createRateLimiter({
  name: "general",
  maxRequests: MAX_REQUESTS,
  windowMs: WINDOW_MS
});

const aiRateLimiter = createRateLimiter({
  name: "ai",
  maxRequests: MAX_AI_REQUESTS,
  windowMs: WINDOW_MS
});

// Purane records saaf karta rehta hai taaki memory na bhare
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateClients) {
    if (now - record.start >= WINDOW_MS) {
      rateClients.delete(key);
    }
  }
}, WINDOW_MS).unref();

// ==========================================
// CORE CONFIGURATION
// ==========================================

const APP_NAME = "Ultra Pro AI";
const APP_VERSION = "1.0.0";

const CONFIG_VERSION = process.env.CONFIG_VERSION || "1.0.0";

const PORT = Number(process.env.PORT) || 10000;

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

// ==========================================
// CORS
// ==========================================

const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map((x) => x.trim())
  : "*";

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "MCP-Protocol-Version",
      "MCP-Session-Id",
      "Last-Event-ID"
    ],
    exposedHeaders: ["MCP-Session-Id", "MCP-Protocol-Version"]
  })
);

app.use(
  express.json({
    limit: "1mb",
    strict: true
  })
);

// ==========================================
// AUTHENTICATION
// ==========================================

function requireApiToken(req, res, next) {
  const expected = process.env.MCP_AUTH_TOKEN;

  if (!expected) {
    return res.status(503).json({
      success: false,
      error: "Server authentication is not configured"
    });
  }

  const authorization = req.get("authorization") || "";

  const provided = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  const valid = a.length === b.length && timingSafeEqual(a, b);

  if (!valid) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized"
    });
  }

  next();
}

// ==========================================
// FEATURES
// ==========================================

function getEnabledFeatures() {
  const defaults = [
    "mcp_tools",
    "remote_config",
    "app_status",
    "version_check",
    "ai_chat",
    "openrouter_ai",
    "local_ai_bridge"
  ];

  return (process.env.ENABLED_FEATURES || defaults.join(","))
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

// ==========================================
// APP CONFIGURATION
// ==========================================

function getAppConfig() {
  return {
    name: APP_NAME,
    appVersion: APP_VERSION,
    cloudVersion: APP_VERSION,
    configVersion: CONFIG_VERSION,

    architecture: {
      appFirst: true,
      cloudFirst: true,
      mcpEnabled: true
    },

    connection: {
      protocol: "MCP Streamable HTTP",
      endpoint: "/mcp",
      remoteConfigEnabled: true
    },

    features: getEnabledFeatures(),

    updatePolicy: {
      remoteConfigCanUpdateWithoutAppInstall: true,
      nativeAndroidCodeNeedsAppUpdate: true
    }
  };
}

// ==========================================
// MCP SERVER
// ==========================================

function createMcpServer() {
  const server = new McpServer({
    name: "ultra-pro-ai",
    version: APP_VERSION
  });

  server.registerTool(
    "get_cloud_status",
    {
      description: "Check cloud status",
      inputSchema: {}
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              status: "ONLINE",
              name: APP_NAME,
              version: APP_VERSION,
              uptimeSeconds: Math.floor(process.uptime()),
              timestamp: new Date().toISOString()
            },
            null,
            2
          )
        }
      ]
    })
  );

  server.registerTool(
    "get_app_config",
    {
      description: "Get remote app configuration",
      inputSchema: {}
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(getAppConfig(), null, 2)
        }
      ]
    })
  );

  server.registerTool(
    "list_features",
    {
      description: "List cloud features",
      inputSchema: {}
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              features: getEnabledFeatures(),
              configVersion: CONFIG_VERSION
            },
            null,
            2
          )
        }
      ]
    })
  );

  server.registerTool(
    "check_app_version",
    {
      description: "Check app compatibility",
      inputSchema: {
        appVersion: z.string().min(1).max(40)
      }
    },
    async ({ appVersion }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              clientAppVersion: appVersion,
              cloudVersion: APP_VERSION,
              configVersion: CONFIG_VERSION,
              remoteConfigAvailable: true,
              nativeUpdateRequired: "Compatibility check required",
              note: "Native Android code changes require an app update."
            },
            null,
            2
          )
        }
      ]
    })
  );

  server.registerTool(
    "connection_test",
    {
      description: "Test cloud connection",
      inputSchema: {
        message: z.string().trim().min(1).max(2000)
      }
    },
    async ({ message }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              connected: true,
              receivedMessage: message,
              timestamp: new Date().toISOString()
            },
            null,
            2
          )
        }
      ]
    })
  );

  server.registerTool(
    "get_ai_status",
    {
      description: "Get AI router status",
      inputSchema: {}
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(chatStatus(), null, 2)
        }
      ]
    })
  );

  server.registerResource(
    "app-manifest",
    "ultra-pro://app/manifest",
    {
      title: "Ultra Pro AI App Manifest",
      description: "Latest remote app configuration",
      mimeType: "application/json"
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(getAppConfig(), null, 2)
        }
      ]
    })
  );

  return server;
}

// ==========================================
// PUBLIC ENDPOINTS
// ==========================================

app.get("/", (req, res) => {
  res.json({
    name: APP_NAME,
    status: "ONLINE",
    version: APP_VERSION,
    mcpEndpoint: "/mcp",
    endpoints: [
      "/",
      "/health",
      "/version",
      "/api/app-config",
      "/api/features",
      "/api/chat/status",
      "/api/chat",
      "/mcp"
    ]
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    server: APP_NAME,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

app.get("/version", (req, res) => {
  res.json({
    appVersion: APP_VERSION,
    cloudVersion: APP_VERSION,
    configVersion: CONFIG_VERSION,
    remoteConfigEnabled: true
  });
});

// ==========================================
// PROTECTED API
// ==========================================

app.use("/api", requireApiToken);
app.use("/api", generalRateLimiter);

// APP CONFIG

app.get("/api/app-config", (req, res) => {
  res.json(getPublicConfig());
});

// FEATURES

app.get("/api/features", (req, res) => {
  res.json({
    features: getEnabledFeatures(),
    configVersion: CONFIG_VERSION
  });
});

// CHAT STATUS

app.get("/api/chat/status", (req, res) => {
  res.json(chatStatus());
});

// ==========================================
// AI CHAT - STRICTER LIMIT
// ==========================================

app.post("/api/chat", aiRateLimiter, async (req, res) => {
  try {
    const result = await chat(req.body);
    res.json(result);
  } catch (error) {
    console.error("AI Chat Error:", error.message);

    res.status(502).json({
      success: false,
      error: "AI request failed",
      message: "Check provider configuration and logs."
    });
  }
});

// ==========================================
// MCP ENDPOINT
// ==========================================

app.post("/mcp", requireApiToken, generalRateLimiter, async (req, res) => {
  const mcpServer = createMcpServer();

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  try {
    await mcpServer.connect(transport);

    await transport.handleRequest(req, res, req.body);

    res.on("close", () => {
      void transport.close().catch(() => {});
      void mcpServer.close().catch(() => {});
    });
  } catch (error) {
    console.error("MCP request error:", error.message);

    void transport.close().catch(() => {});
    void mcpServer.close().catch(() => {});

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error"
        },
        id: null
      });
    }
  }
});

// MCP GET

app.get("/mcp", (req, res) => {
  res.status(405).json({
    error: "Method not allowed",
    message: "Use POST for stateless MCP requests"
  });
});

// MCP DELETE

app.delete("/mcp", (req, res) => {
  res.status(405).json({
    error: "Method not allowed",
    message: "Stateless server does not maintain sessions"
  });
});

// ==========================================
// 404
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Not found",
    path: req.path
  });
});

// ==========================================
// ERROR HANDLER
// ==========================================

app.use((error, req, res, next) => {
  console.error("Application error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    success: false,
    error: "Internal server error"
  });
});

// ==========================================
// SERVER START
// ==========================================

const httpServer = app.listen(PORT, "0.0.0.0", () => {
  console.log("ULTRA PRO AI CLOUD STARTED");
  console.log("Port:", PORT);
  console.log("MCP:", "/mcp");
  console.log("Health:", "/health");
  console.log("AI Chat:", "/api/chat");

  if (!process.env.MCP_AUTH_TOKEN) {
    console.error("SECURITY ERROR: MCP_AUTH_TOKEN missing");
  }

  if (!process.env.OPENROUTER_API_KEY) {
    console.warn("AI WARNING: OPENROUTER_API_KEY missing");
  }
});

// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================

function shutdown(signal) {
  console.log("Shutdown:", signal);

  httpServer.close(() => {
    console.log("Server closed");
    process.exit(0);
  });

  setTimeout(() => {
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));