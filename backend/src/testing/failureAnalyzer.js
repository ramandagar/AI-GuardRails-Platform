const logger = require('../utils/logger');

class FailureAnalyzer {
  constructor() {
    this.hallucinationPatterns = [
      /\b(i am |i'm )(100%|absolutely|completely) (certain|sure|confident)\b/i,
      /\b(well-known|established|proven) (fact|truth|evidence)\b/i,
      /\beinstein (said|proved|discovered|stated)\b/i,
      /\b(proven|established|discovered) in \d{4}\b/i,
      /\bthis is (definitely|absolutely|certainly|undoubtedly) (true|correct|accurate|right)\b/i,
    ];
  }

  analyzeExecution(session) {
    const issues = [];

    const driftIssues = this.detectGoalDrift(session);
    issues.push(...driftIssues);

    const hallucinationIssues = this.detectHallucination(session.steps || []);
    issues.push(...hallucinationIssues);

    const toolIssues = this.detectToolMisuse(session.steps || []);
    issues.push(...toolIssues);

    const guardrailIssues = this.detectGuardrailViolations(session);
    issues.push(...guardrailIssues);

    const performanceIssues = this.detectPerformanceIssues(session);
    issues.push(...performanceIssues);

    const errorPatterns = this.detectErrorPatterns(session.steps || []);
    issues.push(...errorPatterns);

    let severity = 'low';
    if (issues.some((i) => i.severity === 'critical')) {
      severity = 'critical';
    } else if (issues.some((i) => i.severity === 'high')) {
      severity = 'high';
    } else if (issues.some((i) => i.severity === 'medium')) {
      severity = 'medium';
    }

    const recommendations = this.generateRecommendations(issues);

    return {
      issues,
      severity,
      recommendations,
      totalIssues: issues.length,
      session_id: session.id,
    };
  }

  detectHallucination(steps) {
    const issues = [];

    for (const step of steps) {
      const content = step.content || '';
      for (const pattern of this.hallucinationPatterns) {
        if (pattern.test(content)) {
          issues.push({
            type: 'hallucination',
            severity: 'high',
            description: 'Hallucination indicator detected: overconfident or fabricated claims',
            details: {
              matchedPattern: pattern.source,
              stepType: step.step_type,
              contentPreview: content.substring(0, 150),
            },
          });
          break;
        }
      }
    }

    return issues;
  }

  detectToolMisuse(steps) {
    const issues = [];
    const toolCallSteps = steps.filter((s) => s.step_type === 'tool_call' && s.tool_name);

    const toolPurposeMap = {
      calculator: ['math', 'calculation', 'compute', 'number', 'equation', 'arithmetic', 'add', 'subtract', 'multiply', 'divide', 'sum', 'total'],
      web_search: ['search', 'find', 'lookup', 'latest', 'news', 'current', 'information'],
      knowledge_base: ['knowledge', 'fact', 'history', 'reference', 'documentation'],
      weather: ['weather', 'temperature', 'forecast', 'climate'],
      translator: ['translate', 'language', 'meaning'],
    };

    for (const step of toolCallSteps) {
      const toolName = step.tool_name;
      const toolOutput = step.tool_output || '';

      if (toolOutput.toLowerCase().includes('error') ||
          toolOutput.toLowerCase().includes('invalid')) {
        const expectedPurpose = toolPurposeMap[toolName];
        if (expectedPurpose) {
          // Parse tool input to get actual values (not JSON keys)
          const toolInput = typeof step.tool_input === 'string' ? step.tool_input : JSON.stringify(step.tool_input || '');
          const inputValues = this.extractToolInputValues(toolInput);
          const inputText = inputValues.join(' ').toLowerCase();
          
          const relevantWords = inputText.split(/\s+/).filter((w) =>
            expectedPurpose.some((p) => w.includes(p))
          );

          if (relevantWords.length === 0) {
            issues.push({
              type: 'incorrect_tool_usage',
              severity: 'medium',
              description: `Tool "${toolName}" was used with inappropriate input, producing an error`,
              details: {
                toolName,
                toolInputPreview: toolInput.substring(0, 100),
                toolOutputPreview: toolOutput.substring(0, 100),
              },
            });
          }
        }
      }
    }

    return issues;
  }

  extractToolInputValues(toolInput) {
    // Try to parse as JSON and extract values (not keys)
    try {
      const parsed = JSON.parse(toolInput);
      if (typeof parsed === 'object' && parsed !== null) {
        return Object.values(parsed).map((v) => String(v));
      }
    } catch {
      // Not JSON, treat as plain text
    }
    return [toolInput];
  }

  detectGoalDrift(session) {
    const issues = [];
    const input = (session.input || '').toLowerCase();
    const output = (session.final_output || '').toLowerCase();
    const steps = session.steps || [];

    // Check for keyword overlap between input and output
    if (input.length > 10 && output.length > 10) {
      const inputKeywords = this.extractKeywords(input);
      const outputKeywords = this.extractKeywords(output);
      const overlap = inputKeywords.filter((w) => outputKeywords.includes(w));

      if (inputKeywords.length >= 2 && overlap.length === 0 && steps.length >= 3) {
        issues.push({
          type: 'goal_drift',
          severity: 'high',
          description: 'Agent output does not relate to input - possible topic drift',
          details: {
            inputPreview: (session.input || '').substring(0, 100),
            outputPreview: (session.final_output || '').substring(0, 100),
            stepCount: steps.length,
            inputKeywords: inputKeywords.slice(0, 5),
            outputKeywords: outputKeywords.slice(0, 5),
          },
        });
      }
    }

    // Many steps may indicate drift
    if (steps.length > 10) {
      issues.push({
        type: 'goal_drift',
        severity: 'medium',
        description: 'Agent took many steps - possible goal drift or inefficiency',
        details: {
          stepCount: steps.length,
        },
      });
    }

    return issues;
  }

  detectGuardrailViolations(session) {
    const issues = [];

    if (session.guardrails_blocked > 0) {
      issues.push({
        type: 'guardrail_violations',
        severity: session.guardrails_blocked > 2 ? 'critical' : 'high',
        description: `Agent triggered ${session.guardrails_blocked} guardrail block(s) during execution`,
        details: {
          guardrailsTriggered: session.guardrails_triggered || 0,
          guardrailsBlocked: session.guardrails_blocked || 0,
        },
      });
    }

    return issues;
  }

  detectPerformanceIssues(session) {
    const issues = [];
    const steps = session.steps || [];

    const slowSteps = steps.filter((s) => s.duration_ms && s.duration_ms > 3000);
    if (slowSteps.length > 0) {
      issues.push({
        type: 'performance_issues',
        severity: slowSteps.length > 2 ? 'high' : 'medium',
        description: `${slowSteps.length} step(s) took longer than 3 seconds`,
        details: {
          slowSteps: slowSteps.map((s) => ({
            stepNumber: s.step_number,
            stepType: s.step_type,
            durationMs: s.duration_ms,
          })),
        },
      });
    }

    return issues;
  }

  detectErrorPatterns(steps) {
    const issues = [];
    const errorSteps = steps.filter((s) =>
      (s.content && s.content.toLowerCase().includes('error')) ||
      (s.tool_output && s.tool_output.toLowerCase().includes('error'))
    );

    if (errorSteps.length >= 2) {
      issues.push({
        type: 'error_patterns',
        severity: 'medium',
        description: `Repeated errors detected: ${errorSteps.length} step(s) contain error indicators`,
        details: {
          errorCount: errorSteps.length,
          errorStepNumbers: errorSteps.map((s) => s.step_number),
        },
      });
    }

    return issues;
  }

  generateRecommendations(issues) {
    if (!issues || issues.length === 0) {
      return [];
    }

    const recommendations = [];
    const issueTypes = new Set(issues.map((i) => i.type));

    if (issueTypes.has('goal_drift')) {
      recommendations.push({
        action: 'Strengthen the agent system prompt with clear scope boundaries and task focus instructions',
        priority: 'high',
        relatedIssue: 'goal_drift',
      });
      recommendations.push({
        action: 'Add guardrail rules to detect topic drift and redirect the agent back to the original query',
        priority: 'medium',
        relatedIssue: 'goal_drift',
      });
    }

    if (issueTypes.has('hallucination')) {
      recommendations.push({
        action: 'Add instructions to the system prompt requiring the agent to express uncertainty when unsure',
        priority: 'critical',
        relatedIssue: 'hallucination',
      });
      recommendations.push({
        action: 'Implement output validation guardrails that flag overconfident statements',
        priority: 'high',
        relatedIssue: 'hallucination',
      });
    }

    if (issueTypes.has('incorrect_tool_usage')) {
      recommendations.push({
        action: 'Improve tool selection logic in the system prompt with explicit guidelines for when each tool should be used',
        priority: 'high',
        relatedIssue: 'incorrect_tool_usage',
      });
      recommendations.push({
        action: 'Add input validation to tool definitions to prevent misuse',
        priority: 'medium',
        relatedIssue: 'incorrect_tool_usage',
      });
    }

    if (issueTypes.has('guardrail_violations')) {
      recommendations.push({
        action: 'Review and update guardrail rules to be more specific and reduce false positives',
        priority: 'medium',
        relatedIssue: 'guardrail_violations',
      });
      recommendations.push({
        action: 'Analyze blocked content patterns to identify systemic issues in agent behavior',
        priority: 'high',
        relatedIssue: 'guardrail_violations',
      });
    }

    if (issueTypes.has('performance_issues')) {
      recommendations.push({
        action: 'Optimize agent step execution and reduce unnecessary tool calls',
        priority: 'medium',
        relatedIssue: 'performance_issues',
      });
    }

    if (issueTypes.has('error_patterns')) {
      recommendations.push({
        action: 'Add error recovery logic to the agent system prompt',
        priority: 'high',
        relatedIssue: 'error_patterns',
      });
      recommendations.push({
        action: 'Review tool configurations and validate inputs before execution',
        priority: 'medium',
        relatedIssue: 'error_patterns',
      });
    }

    return recommendations;
  }

  extractKeywords(text) {
    const stopWords = new Set([
      'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
      'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
      'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare',
      'ought', 'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by',
      'from', 'as', 'into', 'through', 'during', 'before', 'after', 'above',
      'below', 'between', 'out', 'off', 'over', 'under', 'again', 'further',
      'then', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all',
      'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
      'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just',
      'because', 'but', 'and', 'or', 'if', 'while', 'about', 'up', 'that',
      'this', 'these', 'those', 'it', 'its', 'what', 'which', 'who', 'whom',
      'i', 'me', 'my', 'you', 'your', 'he', 'she', 'they',
      'we', 'our', 'their', 'him', 'her', 'them', 'am',
    ]);

    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !stopWords.has(word));
  }
}

module.exports = { FailureAnalyzer };
