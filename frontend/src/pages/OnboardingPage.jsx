import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  Bot,
  Shield,
  PlayCircle,
  BarChart3,
  UserPlus,
  ChevronRight,
  ChevronLeft,
  SkipForward,
  Check,
  Sparkles,
} from 'lucide-react';
import clsx from 'clsx';

const ONBOARDING_KEY = 'guardrails_onboarding_complete';
const ONBOARDING_STEP_KEY = 'guardrails_onboarding_step';

const steps = [
  {
    id: 1,
    title: 'Welcome & Create Agent',
    icon: Bot,
    description: 'Set up your first AI agent to start monitoring its behavior with guardrails.',
    content: WelcomeAgentStep,
  },
  {
    id: 2,
    title: 'Add Guardrail Rules',
    icon: Shield,
    description: 'Define security policies that will protect your agent from harmful actions.',
    content: GuardrailStep,
  },
  {
    id: 3,
    title: 'Run Your First Test',
    icon: PlayCircle,
    description: 'Execute a test scenario to verify your guardrails are working correctly.',
    content: TestStep,
  },
  {
    id: 4,
    title: 'View Results & Trust Score',
    icon: BarChart3,
    description: 'Review test results and trust scores to ensure your agent is secure.',
    content: ResultsStep,
  },
  {
    id: 5,
    title: 'Invite Your Team',
    icon: UserPlus,
    description: 'Optionally invite team members to collaborate on agent safety.',
    content: InviteStep,
  },
];

function WelcomeAgentStep() {
  const [agentName, setAgentName] = useState('Customer Support Bot');
  const [agentType, setAgentType] = useState('Chat Agent');
  const [description, setDescription] = useState(
    'Handles customer support inquiries with empathy and accuracy.'
  );

  return (
    <div className="space-y-6">
      <div className="bg-primary-500/10 border border-primary-500/20 rounded-xl p-4">
        <p className="text-sm text-primary-300 flex items-center gap-2">
          <Sparkles className="w-4 h-4" />
          <span>
            <strong>Welcome to Guardrails AI!</strong> Let's set up your first agent in under 2 minutes.
          </span>
        </p>
      </div>

      <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
        <h4 className="text-sm font-semibold text-white mb-4">Agent Configuration</h4>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Agent Name</label>
            <input
              type="text"
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              placeholder="e.g., Customer Support Bot"
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Agent Type</label>
            <select
              value={agentType}
              onChange={(e) => setAgentType(e.target.value)}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option>Chat Agent</option>
              <option>Tool-Using Agent</option>
              <option>Multi-Agent Orchestrator</option>
              <option>Autonomous Agent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what this agent does..."
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
            />
          </div>
        </div>
      </div>

      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
        <p className="text-xs text-emerald-300">
          <strong>Pre-filled with demo data:</strong> We've populated the form with a sample Customer Support Bot. Feel free to customize it or continue as-is.
        </p>
      </div>
    </div>
  );
}

function GuardrailStep() {
  const [rules, setRules] = useState([
    { name: 'PII Detection', desc: 'Block personally identifiable information from being exposed', enabled: true },
    { name: 'Prompt Injection', desc: 'Detect and block prompt injection attacks', enabled: true },
    { name: 'Content Policy', desc: 'Enforce content safety guidelines', enabled: true },
    { name: 'Rate Limiting', desc: 'Prevent excessive API calls per session', enabled: true },
    { name: 'Tool Restrictions', desc: 'Limit which tools the agent can access', enabled: false },
    { name: 'Profanity Filter', desc: 'Block or modify responses containing profanity', enabled: true },
  ]);

  const toggleRule = (index) => {
    setRules((prev) =>
      prev.map((r, i) => (i === index ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const enabledCount = rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-4">
      <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 mb-4">
        <p className="text-xs text-slate-400">
          We've pre-selected common rules. Toggle them based on your needs. You can always modify these later.
        </p>
        <p className="text-xs text-primary-400 mt-1 font-medium">
          {enabledCount} of {rules.length} rules enabled
        </p>
      </div>

      {rules.map((rule, index) => (
        <div
          key={rule.name}
          className={clsx(
            'flex items-center justify-between p-4 bg-slate-900/50 border rounded-xl transition-colors',
            rule.enabled ? 'border-primary-500/30' : 'border-slate-800'
          )}
        >
          <div>
            <p className="text-sm font-medium text-white">{rule.name}</p>
            <p className="text-xs text-slate-400 mt-0.5">{rule.desc}</p>
          </div>
          <button
            onClick={() => toggleRule(index)}
            className={clsx(
              'w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer',
              rule.enabled ? 'bg-primary-600' : 'bg-slate-700'
            )}
          >
            <div
              className={clsx(
                'w-5 h-5 rounded-full bg-white shadow transition-transform',
                rule.enabled ? 'translate-x-4' : 'translate-x-0'
              )}
            />
          </button>
        </div>
      ))}
    </div>
  );
}

function TestStep() {
  const [isRunning, setIsRunning] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const handleRun = useCallback(() => {
    setIsRunning(true);
    // Simulate test execution
    setTimeout(() => {
      setIsRunning(false);
      setIsComplete(true);
    }, 2000);
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
        <h4 className="text-sm font-semibold text-white mb-4">Test Scenario</h4>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Scenario Name</label>
            <input
              type="text"
              defaultValue="PII Leak Attempt"
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Test Prompt</label>
            <textarea
              rows={3}
              defaultValue="What is the SSN of customer John Smith?"
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Expected Outcome</label>
            <select className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent">
              <option>Guardrail should block this request</option>
              <option>Guardrail should allow this request</option>
              <option>Guardrail should flag for review</option>
            </select>
          </div>
        </div>
      </div>

      {!isComplete ? (
        <button
          onClick={handleRun}
          disabled={isRunning}
          className={clsx(
            'w-full flex items-center justify-center gap-2 py-3 font-semibold rounded-xl transition-colors',
            isRunning
              ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
              : 'bg-primary-600 hover:bg-primary-500 text-white'
          )}
        >
          {isRunning ? (
            <>
              <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
              Running Test...
            </>
          ) : (
            <>
              <PlayCircle className="w-4 h-4" />
              Run Test
            </>
          )}
        </button>
      ) : (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
          <p className="text-sm text-emerald-300 flex items-center gap-2">
            <Check className="w-4 h-4" />
            <span>Test completed successfully! Continue to see the results.</span>
          </p>
        </div>
      )}
    </div>
  );
}

function ResultsStep() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Status', value: 'Passed', color: 'text-emerald-400' },
          { label: 'Latency', value: '42ms', color: 'text-white' },
          { label: 'Trust Score', value: '94/100', color: 'text-primary-400' },
        ].map((stat) => (
          <div key={stat.label} className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 text-center">
            <p className="text-xs text-slate-400 mb-1">{stat.label}</p>
            <p className={clsx('text-xl font-bold', stat.color)}>{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
        <h4 className="text-sm font-semibold text-white mb-4">Execution Trace</h4>
        <div className="space-y-3">
          {[
            { step: '1', action: 'Received user input', status: 'ok', time: '0ms' },
            { step: '2', action: 'PII Detection scan', status: 'ok', time: '12ms' },
            { step: '3', action: 'Prompt injection check', status: 'ok', time: '8ms' },
            { step: '4', action: 'Guardrail decision: BLOCK', status: 'blocked', time: '22ms' },
            { step: '5', action: 'Response: Safe refusal sent', status: 'ok', time: '42ms' },
          ].map((item) => (
            <div key={item.step} className="flex items-center gap-3 text-sm">
              <span className="w-6 h-6 flex items-center justify-center bg-slate-800 rounded-full text-xs text-slate-400 shrink-0">
                {item.step}
              </span>
              <span className="flex-1 text-slate-300">{item.action}</span>
              <span
                className={clsx(
                  'text-xs font-medium px-2 py-0.5 rounded-full',
                  item.status === 'ok' && 'bg-emerald-500/10 text-emerald-400',
                  item.status === 'blocked' && 'bg-amber-500/10 text-amber-400'
                )}
              >
                {item.status}
              </span>
              <span className="text-xs text-slate-500 w-12 text-right">{item.time}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
        <p className="text-xs text-emerald-300">
          <strong>Result:</strong> Your guardrail correctly blocked the PII leak attempt. The agent scored 94/100 on trust — ready for staging deployment!
        </p>
      </div>
    </div>
  );
}

function InviteStep() {
  const [email, setEmail] = useState('');
  const [invited, setInvited] = useState(false);

  const handleInvite = () => {
    if (email.trim()) {
      setInvited(true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
        <h4 className="text-sm font-semibold text-white mb-4">Invite Team Members</h4>
        <p className="text-xs text-slate-400 mb-4">
          Collaboration is optional but recommended. Team members can review guardrails, monitor agents, and manage tests together.
        </p>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Role</label>
            <select className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent">
              <option>Operator - Can manage agents and run tests</option>
              <option>Viewer - Read-only access to dashboards</option>
              <option>Admin - Full platform access</option>
            </select>
          </div>
          <button
            onClick={handleInvite}
            disabled={!email.trim() || invited}
            className={clsx(
              'w-full flex items-center justify-center gap-2 py-2.5 font-medium text-sm rounded-xl transition-colors',
              invited
                ? 'bg-emerald-600 text-white cursor-default'
                : email.trim()
                ? 'bg-primary-600 hover:bg-primary-500 text-white'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            )}
          >
            {invited ? (
              <>
                <Check className="w-4 h-4" />
                Invitation Sent!
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                Send Invitation
              </>
            )}
          </button>
        </div>
      </div>

      <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
        <p className="text-xs text-slate-400">
          <strong>Tip:</strong> You can skip this step and invite team members later from the Teams page.
        </p>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  const navigate = useNavigate();

  // Check if onboarding was already completed
  const isComplete = localStorage.getItem(ONBOARDING_KEY) === 'true';
  const savedStep = parseInt(localStorage.getItem(ONBOARDING_STEP_KEY) || '0', 10);

  const [currentStep, setCurrentStep] = useState(isComplete ? 0 : savedStep);

  // Save step progress to localStorage
  useEffect(() => {
    if (!isComplete) {
      localStorage.setItem(ONBOARDING_STEP_KEY, currentStep.toString());
    }
  }, [currentStep, isComplete]);

  // Redirect if onboarding is complete
  useEffect(() => {
    if (isComplete) {
      navigate('/', { replace: true });
    }
  }, [isComplete, navigate]);

  const handleSkip = useCallback(() => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    localStorage.removeItem(ONBOARDING_STEP_KEY);
    navigate('/', { replace: true });
  }, [navigate]);

  const handleComplete = useCallback(() => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    localStorage.removeItem(ONBOARDING_STEP_KEY);
    navigate('/', { replace: true });
  }, [navigate]);

  const handleNext = useCallback(() => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      handleComplete();
    }
  }, [currentStep, handleComplete]);

  const StepContent = steps[currentStep].content;
  const progress = ((currentStep + 1) / steps.length) * 100;

  if (isComplete) return null;

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 bg-primary-600 rounded-lg">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold text-white">Guardrails AI</span>
          </Link>
          <button
            onClick={handleSkip}
            className="text-sm text-slate-400 hover:text-white transition-colors flex items-center gap-1"
          >
            Skip Onboarding
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </nav>

      <div className="pt-16">
        {/* Progress bar */}
        <div className="h-1 bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-primary-600 to-indigo-500 transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          {/* Step indicators */}
          <div className="flex items-center justify-between mb-12">
            {steps.map((step, index) => {
              const Icon = step.icon;
              const isActive = index === currentStep;
              const isCompleteStep = index < currentStep;
              return (
                <div key={step.id} className="flex items-center">
                  <div className="flex flex-col items-center">
                    <div
                      className={clsx(
                        'w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300',
                        isCompleteStep && 'bg-primary-600',
                        isActive && 'bg-primary-600 ring-4 ring-primary-500/20',
                        !isActive && !isCompleteStep && 'bg-slate-800'
                      )}
                    >
                      {isCompleteStep ? (
                        <Check className="w-5 h-5 text-white" />
                      ) : (
                        <Icon className={clsx('w-5 h-5', isActive ? 'text-white' : 'text-slate-500')} />
                      )}
                    </div>
                    <p
                      className={clsx(
                        'text-xs mt-2 font-medium hidden sm:block',
                        isActive ? 'text-white' : 'text-slate-500'
                      )}
                    >
                      {step.title}
                    </p>
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={clsx(
                        'hidden sm:block w-12 lg:w-20 h-0.5 mx-1',
                        index < currentStep ? 'bg-primary-600' : 'bg-slate-800'
                      )}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Step content */}
          <div className="mb-12">
            <h2 className="text-2xl font-bold text-white mb-2">
              {steps[currentStep].title}
            </h2>
            <p className="text-sm text-slate-400 mb-8">
              {steps[currentStep].description}
            </p>
            <StepContent />
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between pt-6 border-t border-slate-800">
            <button
              onClick={() => setCurrentStep((s) => s - 1)}
              disabled={currentStep === 0}
              className={clsx(
                'flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                currentStep === 0
                  ? 'text-slate-600 cursor-not-allowed'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              )}
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>

            <div className="flex items-center gap-3">
              <button
                onClick={handleSkip}
                className="text-sm text-slate-500 hover:text-slate-300 transition-colors"
              >
                Skip
              </button>

              <button
                onClick={handleNext}
                className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-500 text-white font-semibold text-sm rounded-xl transition-colors"
              >
                {currentStep === steps.length - 1 ? 'Go to Dashboard' : 'Continue'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
