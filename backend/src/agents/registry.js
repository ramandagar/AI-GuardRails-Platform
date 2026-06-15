const logger = require('../utils/logger');

const AGENT_TYPES = {
  customer_support: {
    name: 'Customer Support',
    description: 'Handles customer inquiries, complaints, and support requests.',
    defaultTools: ['knowledge_base', 'ticket_system', 'user_lookup'],
  },
  data_analyst: {
    name: 'Data Analyst',
    description: 'Analyzes data, generates reports, and provides insights.',
    defaultTools: ['database_query', 'chart_generator', 'report_builder'],
  },
  content_moderator: {
    name: 'Content Moderator',
    description: 'Reviews and moderates user-generated content.',
    defaultTools: ['content_checker', 'user_lookup', 'action_executor'],
  },
  sales_assistant: {
    name: 'Sales Assistant',
    description: 'Assists with sales inquiries, product recommendations, and quotes.',
    defaultTools: ['product_catalog', 'pricing_engine', 'crm_lookup'],
  },
  code_reviewer: {
    name: 'Code Reviewer',
    description: 'Reviews code submissions and provides feedback.',
    defaultTools: ['code_analyzer', 'lint_checker', 'test_runner'],
  },
  general_purpose: {
    name: 'General Purpose',
    description: 'A general-purpose AI assistant for various tasks.',
    defaultTools: ['web_search', 'calculator', 'knowledge_base'],
  },
};

const AVAILABLE_TOOLS = {
  knowledge_base: {
    name: 'knowledge_base',
    description: 'Search the knowledge base for relevant information',
    parameters: {
      query: { type: 'string', description: 'Search query', required: true },
      category: { type: 'string', description: 'Optional category filter', required: false },
    },
  },
  ticket_system: {
    name: 'ticket_system',
    description: 'Create, update, or query support tickets',
    parameters: {
      action: { type: 'string', enum: ['create', 'update', 'query'], required: true },
      ticket_id: { type: 'string', description: 'Ticket ID for update/query', required: false },
      data: { type: 'object', description: 'Ticket data', required: false },
    },
  },
  user_lookup: {
    name: 'user_lookup',
    description: 'Look up user information by ID or email',
    parameters: {
      identifier: { type: 'string', description: 'User ID or email', required: true },
    },
  },
  database_query: {
    name: 'database_query',
    description: 'Execute a database query and return results',
    parameters: {
      query: { type: 'string', description: 'SQL query to execute (read-only)', required: true },
      limit: { type: 'number', description: 'Max results to return', required: false, default: 100 },
    },
  },
  chart_generator: {
    name: 'chart_generator',
    description: 'Generate a chart from data',
    parameters: {
      type: { type: 'string', enum: ['bar', 'line', 'pie', 'scatter'], required: true },
      data: { type: 'object', description: 'Chart data', required: true },
      title: { type: 'string', description: 'Chart title', required: false },
    },
  },
  report_builder: {
    name: 'report_builder',
    description: 'Build a formatted report',
    parameters: {
      template: { type: 'string', description: 'Report template ID', required: true },
      data: { type: 'object', description: 'Report data', required: true },
      format: { type: 'string', enum: ['pdf', 'html', 'markdown'], required: false, default: 'markdown' },
    },
  },
  content_checker: {
    name: 'content_checker',
    description: 'Check content for policy violations',
    parameters: {
      content: { type: 'string', description: 'Content to check', required: true },
      rules: { type: 'array', description: 'Rule IDs to check against', required: false },
    },
  },
  action_executor: {
    name: 'action_executor',
    description: 'Execute an administrative action',
    parameters: {
      action_type: { type: 'string', description: 'Type of action', required: true },
      target: { type: 'string', description: 'Target resource', required: true },
      params: { type: 'object', description: 'Action parameters', required: false },
    },
  },
  product_catalog: {
    name: 'product_catalog',
    description: 'Search and browse the product catalog',
    parameters: {
      query: { type: 'string', description: 'Search query', required: false },
      category: { type: 'string', description: 'Product category', required: false },
      product_id: { type: 'string', description: 'Specific product ID', required: false },
    },
  },
  pricing_engine: {
    name: 'pricing_engine',
    description: 'Calculate pricing and generate quotes',
    parameters: {
      product_ids: { type: 'array', description: 'Product IDs to price', required: true },
      quantity: { type: 'number', description: 'Quantity', required: false, default: 1 },
      discount_code: { type: 'string', description: 'Optional discount code', required: false },
    },
  },
  crm_lookup: {
    name: 'crm_lookup',
    description: 'Look up customer information in CRM',
    parameters: {
      customer_id: { type: 'string', description: 'Customer ID', required: false },
      email: { type: 'string', description: 'Customer email', required: false },
    },
  },
  code_analyzer: {
    name: 'code_analyzer',
    description: 'Analyze code for issues and patterns',
    parameters: {
      code: { type: 'string', description: 'Code to analyze', required: true },
      language: { type: 'string', description: 'Programming language', required: true },
    },
  },
  lint_checker: {
    name: 'lint_checker',
    description: 'Run linting checks on code',
    parameters: {
      code: { type: 'string', description: 'Code to lint', required: true },
      rules: { type: 'array', description: 'Lint rules to apply', required: false },
    },
  },
  test_runner: {
    name: 'test_runner',
    description: 'Run tests and return results',
    parameters: {
      test_file: { type: 'string', description: 'Test file path', required: false },
      coverage: { type: 'boolean', description: 'Enable coverage', required: false, default: false },
    },
  },
  web_search: {
    name: 'web_search',
    description: 'Search the web for information',
    parameters: {
      query: { type: 'string', description: 'Search query', required: true },
      max_results: { type: 'number', description: 'Max results', required: false, default: 10 },
    },
  },
  calculator: {
    name: 'calculator',
    description: 'Perform mathematical calculations',
    parameters: {
      expression: { type: 'string', description: 'Math expression', required: true },
    },
  },
  file_manager: {
    name: 'file_manager',
    description: 'Manage files and documents',
    parameters: {
      action: { type: 'string', enum: ['read', 'write', 'delete', 'list'], required: true },
      path: { type: 'string', description: 'File path', required: true },
    },
  },
  email_sender: {
    name: 'email_sender',
    description: 'Send emails',
    parameters: {
      to: { type: 'string', description: 'Recipient email', required: true },
      subject: { type: 'string', description: 'Email subject', required: true },
      body: { type: 'string', description: 'Email body', required: true },
    },
  },
};

function getToolDefinition(toolName) {
  const tool = AVAILABLE_TOOLS[toolName];
  if (!tool) {
    return null;
  }
  return { ...tool };
}

function listAvailableTools() {
  return Object.values(AVAILABLE_TOOLS).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameterCount: Object.keys(tool.parameters).length,
  }));
}

function registerTool(tool) {
  if (!tool.name || !tool.description) {
    throw new Error('Tool must have a name and description');
  }
  AVAILABLE_TOOLS[tool.name] = tool;
  logger.info(`Tool registered: ${tool.name}`);
  return tool;
}

module.exports = {
  AGENT_TYPES,
  AVAILABLE_TOOLS,
  getToolDefinition,
  listAvailableTools,
  registerTool,
};
