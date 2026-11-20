// Model Configuration for PasswordMonkey
// Provides configuration for different AI models including GLM-4.6V-Flash

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const modelsConfigPath = path.join(__dirname, '..', '..', 'models.json');

// Default configuration
const defaultConfig = {
  models: {
    claude: {
      models: [
        "claude-3.5-sonnet-20241022",
        "claude-3.5-haiku-20241022",
        "claude-3-opus-20240229",
        "claude-3-sonnet-20240229",
        "claude-3-haiku-20240307"
      ],
      default: "claude-3.5-sonnet-20241022"
    },
    glm: {
      models: [
        "glm-4.5-flash",
        "glm-4.6V-flash",
        "glm-4"
      ],
      default: "glm-4.5-flash"
    },
    anthropic: {
      models: [
        "claude-3.5-sonnet-20241022",
        "claude-3.5-haiku-20241022",
        "claude-3-opus-20240229",
        "claude-3-sonnet-20240229",
        "claude-3-haiku-20240307"
      ],
      default: "claude-3.5-sonnet-20241022"
    }
  },
  modelProviders: {
    claude: {
      name: "Claude",
      baseUrl: "https://api.anthropic.com",
      apiKey: process.env.CLAUDE_API_KEY,
      enabled: true
    },
    glm: {
      name: "GLM",
      baseUrl: "https://open.bigmodel.cn",
      apiKey: process.env.GLM_API_KEY,
      enabled: true
    },
    anthropic: {
      name: "Anthropic",
      baseUrl: "https://api.anthropic.com",
      apiKey: process.env.ANTHROPIC_API_KEY,
      enabled: true
    }
  },
  modelSettings: {
    temperature: 0.7,
    maxTokens: 4096,
    topP: 1.0,
    topK: 0,
    presencePenalty: 0,
    frequencyPenalty: 0
  },
  recommendedModels: {
    generalPurpose: "glm-4.5-flash",
    creative: "claude-3-opus-20240229",
    fast: "claude-3-haiku-20240307",
    code: "glm-4.6V-flash",
    analysis: "claude-3.5-sonnet-20241022"
  }
};

// Load configuration from file or use defaults
let config;
try {
  if (fs.existsSync(modelsConfigPath)) {
    const configData = fs.readFileSync(modelsConfigPath, 'utf8');
    config = JSON.parse(configData);
    // Merge with defaults to ensure all fields exist
    config = { ...defaultConfig, ...config };
  } else {
    config = defaultConfig;
    // Create the config file
    fs.writeFileSync(modelsConfigPath, JSON.stringify(defaultConfig, null, 2));
  }
} catch (error) {
  console.error('Error loading model configuration:', error);
  config = defaultConfig;
}

// Model selection functions
export const getModelConfig = () => config;

export const getAllModels = () => {
  const models = [];
  for (const [provider, providerConfig] of Object.entries(config.models)) {
    for (const model of providerConfig.models) {
      models.push({
        id: model,
        name: model,
        provider: provider,
        providerName: config.modelProviders[provider]?.name || provider
      });
    }
  }
  return models;
};

export const getModel = (modelId) => {
  for (const [provider, providerConfig] of Object.entries(config.models)) {
    if (providerConfig.models.includes(modelId)) {
      return {
        id: modelId,
        name: modelId,
        provider: provider,
        providerName: config.modelProviders[provider]?.name || provider,
        providerConfig: config.modelProviders[provider]
      };
    }
  }
  return null;
};

export const getRecommendedModel = (taskType) => {
  const recommendedModel = config.recommendedModels[taskType];
  if (recommendedModel) {
    return getModel(recommendedModel);
  }
  return getModel('glm-4.5-flash'); // Fallback
};

export const addModel = (provider, modelId, modelName = modelId) => {
  if (!config.models[provider]) {
    config.models[provider] = { models: [], default: null };
  }
  if (!config.models[provider].models.includes(modelId)) {
    config.models[provider].models.push(modelId);
    config.models[provider].default = modelId;
  }

  // Save configuration
  fs.writeFileSync(modelsConfigPath, JSON.stringify(config, null, 2));
  return true;
};

export const setModelAsDefault = (provider, modelId) => {
  if (config.models[provider]) {
    config.models[provider].default = modelId;
    fs.writeFileSync(modelsConfigPath, JSON.stringify(config, null, 2));
    return true;
  }
  return false;
};

// GLM-4.6V-Flash specific utilities
export const isGlm46VFlashAvailable = () => {
  const glmModels = config.models?.glm?.models || [];
  return glmModels.includes('glm-4.6V-flash');
};

export const getGlmModels = () => {
  return config.models?.glm?.models || [];
};

// Update configuration to add GLM-4.6V-Flash
if (!isGlm46VFlashAvailable()) {
  addModel('glm', 'glm-4.6V-flash', 'GLM-4.6V-Flash');
}

export default {
  getModelConfig,
  getAllModels,
  getModel,
  getRecommendedModel,
  addModel,
  setModelAsDefault,
  isGlm46VFlashAvailable,
  getGlmModels
};