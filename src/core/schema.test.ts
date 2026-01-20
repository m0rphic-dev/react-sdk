/**
 * @m0rphic/jsx-render - Schema Tests
 */

import { describe, it, expect } from 'vitest';
import {
  generateUITool,
  generateUIVariantsTool,
  modifyUITool,
  getTools,
  getTool,
  createCustomTool,
} from './schema';
import type { ClaudeTool } from './schema';

// ============================================================================
// Tool Definitions
// ============================================================================

describe('Tool Definitions', () => {
  describe('generateUITool', () => {
    it('should have correct name', () => {
      expect(generateUITool.name).toBe('generate_ui');
    });

    it('should have description', () => {
      expect(generateUITool.description).toBeDefined();
      expect(generateUITool.description.length).toBeGreaterThan(0);
    });

    it('should have input_schema with type object', () => {
      expect(generateUITool.input_schema.type).toBe('object');
    });

    it('should have ui property in schema', () => {
      expect(generateUITool.input_schema.properties.ui).toBeDefined();
    });

    it('should have metadata property', () => {
      expect(generateUITool.input_schema.properties.metadata).toBeDefined();
    });

    it('should require ui property', () => {
      expect(generateUITool.input_schema.required).toContain('ui');
    });

    it('should have $defs with element definition', () => {
      expect(generateUITool.input_schema.$defs).toBeDefined();
      expect(generateUITool.input_schema.$defs?.element).toBeDefined();
    });
  });

  describe('generateUIVariantsTool', () => {
    it('should have correct name', () => {
      expect(generateUIVariantsTool.name).toBe('generate_ui_variants');
    });

    it('should have variants property', () => {
      expect(generateUIVariantsTool.input_schema.properties.variants).toBeDefined();
    });

    it('should require variants property', () => {
      expect(generateUIVariantsTool.input_schema.required).toContain('variants');
    });

    it('should have variants as array type', () => {
      const variants = generateUIVariantsTool.input_schema.properties.variants as Record<
        string,
        unknown
      >;
      expect(variants.type).toBe('array');
    });
  });

  describe('modifyUITool', () => {
    it('should have correct name', () => {
      expect(modifyUITool.name).toBe('modify_ui');
    });

    it('should have modifications property', () => {
      expect(modifyUITool.input_schema.properties.modifications).toBeDefined();
    });

    it('should require modifications property', () => {
      expect(modifyUITool.input_schema.required).toContain('modifications');
    });
  });
});

// ============================================================================
// getTools
// ============================================================================

describe('getTools', () => {
  it('should return array of tools', () => {
    const tools = getTools();
    expect(Array.isArray(tools)).toBe(true);
    expect(tools.length).toBeGreaterThan(0);
  });

  it('should include generateUITool', () => {
    const tools = getTools();
    expect(tools.find((t) => t.name === 'generate_ui')).toBeDefined();
  });

  it('should include generateUIVariantsTool', () => {
    const tools = getTools();
    expect(tools.find((t) => t.name === 'generate_ui_variants')).toBeDefined();
  });

  it('should include modifyUITool', () => {
    const tools = getTools();
    expect(tools.find((t) => t.name === 'modify_ui')).toBeDefined();
  });

  it('should include generateStyleTool', () => {
    const tools = getTools();
    expect(tools.find((t) => t.name === 'generate_style')).toBeDefined();
  });

  it('should include generateUIWithStylesTool', () => {
    const tools = getTools();
    expect(tools.find((t) => t.name === 'generate_ui_with_styles')).toBeDefined();
  });

  it('should return all 5 tools', () => {
    const tools = getTools();
    expect(tools.length).toBe(5);
  });
});

// ============================================================================
// getTool
// ============================================================================

describe('getTool', () => {
  it('should return tool by name', () => {
    const tool = getTool('generate_ui');
    expect(tool).toBeDefined();
    expect(tool?.name).toBe('generate_ui');
  });

  it('should return generateUIVariantsTool', () => {
    const tool = getTool('generate_ui_variants');
    expect(tool?.name).toBe('generate_ui_variants');
  });

  it('should return modifyUITool', () => {
    const tool = getTool('modify_ui');
    expect(tool?.name).toBe('modify_ui');
  });

  it('should return generateStyleTool', () => {
    const tool = getTool('generate_style');
    expect(tool?.name).toBe('generate_style');
  });

  it('should return generateUIWithStylesTool', () => {
    const tool = getTool('generate_ui_with_styles');
    expect(tool?.name).toBe('generate_ui_with_styles');
  });

  it('should return undefined for unknown tool', () => {
    const tool = getTool('unknown_tool');
    expect(tool).toBeUndefined();
  });
});

// ============================================================================
// createCustomTool
// ============================================================================

describe('createCustomTool', () => {
  it('should create tool with custom name', () => {
    const tool = createCustomTool('my_custom_tool', 'Custom description');
    expect(tool.name).toBe('my_custom_tool');
  });

  it('should create tool with custom description', () => {
    const tool = createCustomTool('my_tool', 'This is my custom tool');
    expect(tool.description).toBe('This is my custom tool');
  });

  it('should have ui property in schema', () => {
    const tool = createCustomTool('my_tool', 'Description');
    expect(tool.input_schema.properties.ui).toBeDefined();
  });

  it('should require ui property', () => {
    const tool = createCustomTool('my_tool', 'Description');
    expect(tool.input_schema.required).toContain('ui');
  });

  it('should have element definition in $defs', () => {
    const tool = createCustomTool('my_tool', 'Description');
    expect(tool.input_schema.$defs?.element).toBeDefined();
  });

  it('should include additional properties', () => {
    const tool = createCustomTool('my_tool', 'Description', {
      customField: {
        type: 'string',
        description: 'A custom field',
      },
    });
    expect(tool.input_schema.properties.customField).toBeDefined();
  });

  it('should merge additional properties with ui', () => {
    const tool = createCustomTool('my_tool', 'Description', {
      theme: { type: 'string' },
      mode: { type: 'string' },
    });
    expect(tool.input_schema.properties.ui).toBeDefined();
    expect(tool.input_schema.properties.theme).toBeDefined();
    expect(tool.input_schema.properties.mode).toBeDefined();
  });

  it('should have type object in input_schema', () => {
    const tool = createCustomTool('my_tool', 'Description');
    expect(tool.input_schema.type).toBe('object');
  });
});

// ============================================================================
// Schema Structure Validation
// ============================================================================

describe('Schema Structure', () => {
  it('should have valid ClaudeTool structure for all tools', () => {
    const tools = getTools();
    tools.forEach((tool) => {
      expect(tool.name).toBeDefined();
      expect(typeof tool.name).toBe('string');
      expect(tool.description).toBeDefined();
      expect(typeof tool.description).toBe('string');
      expect(tool.input_schema).toBeDefined();
      expect(tool.input_schema.type).toBe('object');
      expect(tool.input_schema.properties).toBeDefined();
    });
  });

  it('should have $defs with element for all UI-related tools', () => {
    const uiTools = ['generate_ui', 'generate_ui_variants', 'modify_ui', 'generate_ui_with_styles'];
    uiTools.forEach((name) => {
      const tool = getTool(name);
      expect(tool?.input_schema.$defs?.element).toBeDefined();
    });
  });
});
