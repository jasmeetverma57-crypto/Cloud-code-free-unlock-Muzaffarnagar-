
/**
 * ULTRA PRO AI
 * Dynamic Cloud App Configuration
 * Node.js 20+
 */

const DEFAULT_CONFIG = {
  appName: "Ultra Pro AI",
  version: "1.0.0",
  minimumAppVersion: "1.0.0",
  cloudEnabled: true,
  mcpEnabled: true,
  aiEnabled: true,

  features: {
    aiChat: true,
    codeAssistant: true,
    cloudSync: true,
    dynamicConfig: true,
    providerFallback: true,
    localAI: false
  },

  limits: {
    maxMessages: 50,
    maxMessageLength: 12000,
    maxOutputTokens: 1500
  },

  maintenance: {
    enabled: false,
    message: ""
  }
};

export function getAppConfig() {
  return {
    ...DEFAULT_CONFIG,

    version:
      process.env.CONFIG_VERSION ||
      DEFAULT_CONFIG.version,

    features: {
      ...DEFAULT_CONFIG.features,

      ...(process.env.ENABLED_FEATURES
        ? JSON.parse(process.env.ENABLED_FEATURES)
        : {})
    },

    cloudEnabled:
      process.env.CLOUD_ENABLED !== "false",

    mcpEnabled:
      process.env.MCP_ENABLED !== "false",

    aiEnabled:
      process.env.AI_ENABLED !== "false",

    maintenance: {
      enabled:
        process.env.MAINTENANCE_MODE === "true",

      message:
        process.env.MAINTENANCE_MESSAGE || ""
    }
  };
}

export function getPublicConfig() {
  const config = getAppConfig();

  return {
    appName: config.appName,
    version: config.version,
    minimumAppVersion: config.minimumAppVersion,
    cloudEnabled: config.cloudEnabled,
    mcpEnabled: config.mcpEnabled,
    aiEnabled: config.aiEnabled,
    features: config.features,
    limits: config.limits,
    maintenance: config.maintenance
  };
}

export function isFeatureEnabled(featureName) {
  const config = getAppConfig();

  return config.features[featureName] === true;
}

export default {
  getAppConfig,
  getPublicConfig,
  isFeatureEnabled
};
