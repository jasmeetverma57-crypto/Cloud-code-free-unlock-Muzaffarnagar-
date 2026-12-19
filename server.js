
import express from "express";
import cors from "cors";
import { timingSafeEqual } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

// ==========================================
// ULTRA PRO AI - MCP CLOUD SERVER
// ==========================================

const APP_NAME = "Ultra Pro AI";
const APP_VERSION = "1.0.0";
const CONFIG_VERSION = process.env.CONFIG_VERSION || "1.0.0";
const PORT = Number(process.env.PORT) || 10000;

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

// ==========================================
// CORS AND REQUEST SECURITY
// ==========================================

const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map(x => x.trim())
  : "*";

app.use(cors({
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
  exposedHeaders: [
    "MCP-Session-Id",
    "MCP-Protocol-Version"
  ]
}));

app.use(express.json({
  limit: "1mb",
  strict: true
}));

// ==========================================
// OPTIONAL BEARER TOKEN AUTHENTICATION
// ==========================================

function requireApiToken(req, res, next) {
  const expected = process.env.MCP_AUTH_TOKEN;

  if (!expected) {
    return next();
  }

  const authorization = req.get("authorization") || "";
  const provided = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  const valid =
    a.length === b.length &&
    timingSafeEqual(a, b);

  if (!valid) {
    return res.status(401).json({
      error: "Unauthorized",
      message: "Valid Bearer token required"
    });
  }

  next();
}

// ==========================================
// REMOTE APP CONFIGURATION
// ==========================================

function getEnabledFeatures() {
  const defaults = [
    "mcp_tools",
    "remote_config",
    "app_status",
    "version_check",
    "local_ai_bridge"
  ];

  return (process.env.ENABLED_FEATURES || defaults.join(","))
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
}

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
// MCP SERVER FACTORY
// ==========================================

function createMcpServer() {
  const server = new McpServer({
    name: "ultra-pro-ai",
    version: APP_VERSION
  });

  // Tool 1: Server status

  server.registerTool(
    "get_cloud_status",
    {
      description: "Check Ultra Pro AI cloud server status",
      inputSchema: {}
    },
    async () => ({
      content: [{
        type: "text",
        text: JSON.stringify({
          status: "ONLINE",
          name: APP_NAME,
          version: APP_VERSION,
          uptimeSeconds: Math.floor(process.uptime()),
          timestamp: new Date().toISOString()
        }, null, 2)
      }]
    })
  );

  // Tool 2: App configuration

  server.registerTool(
    "get_app_config",
    {
      description: "Get the latest remote Android app configuration",
      inputSchema: {}
    },
    async () => ({
      content: [{
        type: "text",
        text: JSON.stringify(getAppConfig(), null, 2)
      }]
    })
  );

  // Tool 3: Available features

  server.registerTool(
    "list_features",
    {
      description: "List features enabled by the cloud server",
      inputSchema: {}
    },
    async () => ({
      content: [{
        type: "text",
        text: JSON.stringify({
          features: getEnabledFeatures(),
          configVersion: CONFIG_VERSION
        }, null, 2)
      }]
    })
  );

  // Tool 4: App version compatibility

  server.registerTool(
    "check_app_version",
    {
      description: "Check app version and remote configuration availability",
      inputSchema: {
        appVersion: z.string().min(1).max(40)
      }
    },
    async ({ appVersion }) => ({
      content: [{
        type: "text",
        text: JSON.stringify({
          clientAppVersion: appVersion,
          cloudVersion: APP_VERSION,
          configVersion: CONFIG_VERSION,
          remoteConfigAvailable: true,
          nativeUpdateRequired: "Check app compatibility separately",
          note: "Cloud settings can update remotely. Native Android code requires an app update."
        }, null, 2)
      }]
    })
  );

  // Tool 5: Connection test

  server.registerTool(
    "connection_test",
    {
      description: "Test communication with the Ultra Pro AI cloud",
      inputSchema: {
        message: z.string().trim().min(1).max(2000)
      }
    },
    async ({ message }) => ({
      content: [{
        type: "text",
        text: JSON.stringify({
          connected: true,
          receivedMessage: message,
          timestamp: new Date().toISOString()
        }, null, 2)
      }]
    })
  );

  // MCP Resource: Remote app manifest

  server.registerResource(
    "app-manifest",
    "ultra-pro://app/manifest",
    {
      title: "Ultra Pro AI App Manifest",
      description: "Latest remote app configuration",
      mimeType: "application/json"
    },
    async (uri) => ({
      contents: [{
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(getAppConfig(), null, 2)
      }]
    })
  );

  return server;
}

// ==========================================
// PUBLIC HEALTH AND VERSION ENDPOINTS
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
// ANDROID APP API
// ==========================================

app.use("/api", requireApiToken);

app.get("/api/app-config", (req, res) => {
  res.json(getAppConfig());
});

app.get("/api/features", (req, res) => {
  res.json({
    features: getEnabledFeatures(),
    configVersion: CONFIG_VERSION
  });
});

// ==========================================
// MCP STREAMABLE HTTP ENDPOINT
// ==========================================

app.post("/mcp", requireApiToken, async (req, res) => {
  const mcpServer = createMcpServer();

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  try {
    await mcpServer.connect(transport);

    await transport.handleRequest(
      req,
      res,
      req.body
    );

    res.on("close", () => {
      void transport.close().catch(() => {});
      void mcpServer.close().catch(() => {});
    });

  } catch (error) {
    console.error("MCP request error:", error);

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

// Stateless server does not keep an SSE session.

app.get("/mcp", (req, res) => {
  res.status(405).json({
    error: "Method not allowed",
    message: "Use POST for stateless MCP requests"
  });
});

app.delete("/mcp", (req, res) => {
  res.status(405).json({
    error: "Method not allowed",
    message: "This server uses stateless sessions"
  });
});

// ==========================================
// ERROR HANDLING
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    error: "Not found",
    path: req.path
  });
});

app.use((error, req, res, next) => {
  console.error("Application error:", error);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    error: "Internal server error"
  });
});

// ==========================================
// START SERVER
// ==========================================

const httpServer = app.listen(PORT, "0.0.0.0", () => {
  console.log("-----------------------------------");
  console.log("ULTRA PRO AI CLOUD STARTED");
  console.log("-----------------------------------");
  console.log("Port:", PORT);
  console.log("MCP:", "/mcp");
  console.log("Health:", "/health");
  console.log("Version:", APP_VERSION);

  if (!process.env.MCP_AUTH_TOKEN) {
    console.warn("SECURITY: MCP_AUTH_TOKEN is not configured");
  }
});

function shutdown(signal) {
  console.log("Shutdown requested:", signal);

  httpServer.close(() => {
    console.log("Server closed");
    process.exit(0);
  });

  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
