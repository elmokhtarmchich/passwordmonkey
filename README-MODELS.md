# Model Configuration - PasswordMonkey

This document describes the model configuration for PasswordMonkey, including support for GLM-4.6V-Flash.

## Available Models

### GLM Models
- **GLM-4.6V-Flash** - Specialized model for coding and technical tasks
- **GLM-4.5-Flash** - General-purpose model (recommended default)
- **GLM-4** - Previous generation model

### Claude Models
- **claude-3.5-sonnet-20241022** - Fast and capable general-purpose model
- **claude-3.5-haiku-20241022** - Fastest model for quick responses
- **claude-3-opus-20240229** - Most powerful model for creative tasks
- **claude-3-sonnet-20240229** - Previous generation
- **claude-3-haiku-20240307** - Previous generation

## Model Selection

### Recommended Models by Task Type
- **General Purpose**: `glm-4.5-flash`
- **Creative Tasks**: `claude-3-opus-20240229`
- **Fast Responses**: `claude-3-haiku-20240307`
- **Code Generation**: `glm-4.6V-flash`
- **Analysis**: `claude-3.5-sonnet-20241022`

### GLM-4.6V-Flash
GLM-4.6V-Flash is specially optimized for:
- Code generation and completion
- Technical documentation
- Software development tasks
- Cybersecurity analysis
- Programming assistance

## Configuration Files

### models.json
Main configuration file containing:
- Model lists by provider
- API endpoints
- Recommended models
- Model settings

### config/model-config.mjs
JavaScript module for programmatic access to model configuration.

## Usage Examples

### Basic Usage
```javascript
import { getModel, getRecommendedModel } from './config/model-config.mjs';

// Get model configuration
const model = getModel('glm-4.6V-flash');
console.log(model);

// Get recommended model for coding tasks
const codeModel = getRecommendedModel('code');
console.log('Recommended for coding:', codeModel.name);
```

### Check GLM-4.6V-Flash Availability
```javascript
import { isGlm46VFlashAvailable } from './config/model-config.mjs';

if (isGlm46VFlashAvailable()) {
  console.log('GLM-4.6V-Flash is available for use');
}
```

### Add New Model
```javascript
import { addModel } from './config/model-config.mjs';

// Add a new model
addModel('glm', 'glm-4.7', 'GLM-4.7');
```

## API Keys

You'll need to set the following environment variables:
- `GLM_API_KEY` - For GLM models
- `CLAUDE_API_KEY` - For Claude models
- `ANTHROPIC_API_KEY` - For Anthropic models

## Model Settings

Default configuration:
```json
{
  "temperature": 0.7,
  "maxTokens": 4096,
  "topP": 1.0,
  "topK": 0,
  "presencePenalty": 0,
  "frequencyPenalty": 0
}
```

These settings can be customized in the `models.json` file.

## Integration with PasswordMonkey

The model configuration is integrated with:
- WebMCP tools for AI agent functionality
- News pipeline for content processing
- Content generation tools
- AI-powered features