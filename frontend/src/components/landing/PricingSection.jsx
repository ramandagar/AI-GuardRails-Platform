import React from 'react';
import { Link } from 'react-router-dom';
import { Check, ArrowRight } from 'lucide-react';
import clsx from 'clsx';

const tiers = [
  {
    name: 'Free',
    price: '$0',
    period: '/mo',
    description: 'For individuals exploring agent guardrails.',
    features: [
      'Up to 3 agents',
      '100 guardrail checks/day',
      'Basic guardrails (PII, prompt injection)',
      '7-day data retention',
      'Community support',
      '1 team member',
    ],
    cta: 'Get Started Free',
    popular: false,
  },
  {
    name: 'Starter',
    price: '$99',
    period: '/mo',
    description: 'For small teams getting started with agent security.',
    features: [
      'Up to 10 agents',
      '10,000 guardrail checks/month',
      'All guardrails',
      '30-day data retention',
      'Email support',
      '3 team members',
      'Trust graph (basic)',
      'Memory Shield',
      'Agent Identity',
    ],
    cta: 'Start Free Trial',
    popular: false,
  },
  {
    name: 'Professional',
    price: '$499',
    period: '/mo',
    description: 'For growing teams with production agent deployments.',
    features: [
      'Up to 50 agents',
      '100,000 guardrail checks/month',
      'All guardrails + custom rules',
      '90-day data retention',
      'Priority support',
      '10 team members',
      'Full trust graph',
      'All AI-native features',
      'Incident replay',
      'Model safety gate',
      'Action termination',
    ],
    cta: 'Start Free Trial',
    popular: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'For organizations with critical agent infrastructure.',
    features: [
      'Unlimited agents',
      'Unlimited checks',
      'All features',
      '1-year data retention',
      'Dedicated support',
      'Unlimited team members',
      'SSO/SAML',
      'Custom integrations',
      'SLA guarantee',
      'On-premise option',
    ],
    cta: 'Contact Sales',
    popular: false,
  },
];

export default function PricingSection() {
  return (
    <section className="bg-slate-900 py-24 lg:py-32">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="text-sm font-semibold text-primary-400 uppercase tracking-widest mb-3">
            Pricing
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-lg text-slate-400">
            Start free. Scale as your agent fleet grows.
          </p>
        </div>

        {/* Pricing cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 max-w-7xl mx-auto">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={clsx(
                'relative flex flex-col p-6 rounded-2xl border transition-all duration-300',
                tier.popular
                  ? 'bg-slate-800/80 border-primary-500 shadow-xl shadow-primary-500/10 scale-[1.02]'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
              )}
            >
              {tier.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="inline-block px-4 py-1 bg-primary-600 text-white text-xs font-semibold rounded-full">
                    Most Popular
                  </span>
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-xl font-bold text-white mb-2">{tier.name}</h3>
                <p className="text-sm text-slate-400 mb-4">{tier.description}</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-bold text-white">{tier.price}</span>
                  {tier.period && (
                    <span className="text-slate-400">{tier.period}</span>
                  )}
                </div>
              </div>

              <ul className="flex-1 space-y-3 mb-8">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-sm">
                    <Check className="w-4 h-4 text-primary-400 mt-0.5 shrink-0" />
                    <span className="text-slate-300">{feature}</span>
                  </li>
                ))}
              </ul>

              <Link
                to={tier.cta === 'Contact Sales' ? '/pricing' : '/login'}
                className={clsx(
                  'flex items-center justify-center gap-2 w-full py-3 rounded-xl font-semibold text-sm transition-all duration-200',
                  tier.popular
                    ? 'bg-primary-600 hover:bg-primary-500 text-white shadow-lg shadow-primary-600/25'
                    : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'
                )}
              >
                {tier.cta}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
