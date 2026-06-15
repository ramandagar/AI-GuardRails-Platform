import React from 'react';
import {
  Shield,
  Network,
  Brain,
  Eye,
  Lock,
  Zap,
} from 'lucide-react';

const features = [
  {
    icon: Shield,
    title: 'Real-Time Guardrails',
    description: 'Enforce security policies across all agent interactions. Block prompt injection, PII leaks, and unauthorized actions before they happen.',
    color: 'from-primary-500 to-indigo-500',
  },
  {
    icon: Network,
    title: 'Trust Graph',
    description: 'Visualize multi-agent delegation chains. Track trust scores as they propagate through Agent A → B → C call paths in real time.',
    color: 'from-indigo-500 to-purple-500',
  },
  {
    icon: Brain,
    title: 'Model Gate',
    description: 'Control which LLMs your agents can access. Enforce model policies, rate limits, and fallback strategies at the infrastructure level.',
    color: 'from-purple-500 to-pink-500',
  },
  {
    icon: Eye,
    title: 'Incident Replay',
    description: 'Full audit trail of every agent action. Step through execution traces, inspect decisions, and understand exactly what happened and why.',
    color: 'from-pink-500 to-rose-500',
  },
  {
    icon: Lock,
    title: 'Agent Identity',
    description: 'Cryptographic identity for every agent. Authenticate, authorize, and audit agent-to-agent communications with verifiable credentials.',
    color: 'from-rose-500 to-orange-500',
  },
  {
    icon: Zap,
    title: 'Action Termination',
    description: 'Instantly halt runaway agents. Automatic circuit breakers and manual kill switches protect your systems from cascading failures.',
    color: 'from-orange-500 to-amber-500',
  },
];

export default function FeaturesSection() {
  return (
    <section className="bg-slate-950 py-24 lg:py-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="text-sm font-semibold text-primary-400 uppercase tracking-widest mb-3">
            Platform Features
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Every layer of the agent stack, secured
          </h2>
          <p className="text-lg text-slate-400">
            From identity to execution to memory — comprehensive protection for autonomous AI agents.
          </p>
        </div>

        {/* Features grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="group relative p-6 rounded-2xl bg-slate-900/50 border border-slate-800 hover:border-slate-700 transition-all duration-300 hover:-translate-y-1"
              >
                {/* Icon */}
                <div className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br ${feature.color} mb-4 shadow-lg`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>

                {/* Content */}
                <h3 className="text-lg font-semibold text-white mb-2 group-hover:text-primary-300 transition-colors">
                  {feature.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
