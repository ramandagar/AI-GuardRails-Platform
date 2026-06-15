import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Headphones,
  Mail,
  Loader2,
} from 'lucide-react';
import clsx from 'clsx';
import Footer from '../components/landing/Footer';
import billingService from '../services/billingService';

const tiers = [
  {
    name: 'Free',
    planId: 'free',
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
    excluded: [
      'Trust graph',
      'AI-native features',
      'Custom rules',
      'Incident replay',
      'SSO / SAML',
    ],
    cta: 'Get Started Free',
    popular: false,
  },
  {
    name: 'Starter',
    planId: 'starter',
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
    excluded: [
      'Custom guardrail rules',
      'Incident replay',
      'Action termination',
      'SSO / SAML',
    ],
    cta: 'Start Free Trial',
    popular: false,
  },
  {
    name: 'Professional',
    planId: 'professional',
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
    excluded: [
      'SSO / SAML',
      'On-premise deployment',
    ],
    cta: 'Start Free Trial',
    popular: true,
  },
  {
    name: 'Enterprise',
    planId: 'enterprise',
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
    excluded: [],
    cta: 'Contact Sales',
    popular: false,
  },
];

const comparisonRows = [
  { feature: 'Agents', free: 'Up to 3', starter: 'Up to 10', pro: 'Up to 50', enterprise: 'Unlimited' },
  { feature: 'Guardrail Checks', free: '100/day', starter: '10K/mo', pro: '100K/mo', enterprise: 'Unlimited' },
  { feature: 'Guardrails', free: 'Basic', starter: 'All', pro: 'All + Custom', enterprise: 'Full Custom' },
  { feature: 'Data Retention', free: '7 days', starter: '30 days', pro: '90 days', enterprise: '1 year' },
  { feature: 'Trust Graph', free: false, starter: 'Basic', pro: 'Full', enterprise: 'Full + API' },
  { feature: 'Memory Shield', free: false, starter: true, pro: true, enterprise: true },
  { feature: 'Agent Identity', free: false, starter: true, pro: true, enterprise: true },
  { feature: 'Incident Replay', free: false, starter: false, pro: true, enterprise: true },
  { feature: 'Action Termination', free: false, starter: false, pro: true, enterprise: true },
  { feature: 'Model Safety Gate', free: false, starter: false, pro: true, enterprise: true },
  { feature: 'SSO / SAML', free: false, starter: false, pro: false, enterprise: true },
  { feature: 'Team Members', free: '1', starter: '3', pro: '10', enterprise: 'Unlimited' },
  { feature: 'Support', free: 'Community', starter: 'Email', pro: 'Priority', enterprise: 'Dedicated' },
  { feature: 'SLA', free: '—', starter: '—', pro: '—', enterprise: 'Guaranteed' },
  { feature: 'On-Premise', free: false, starter: false, pro: false, enterprise: true },
];

const faqs = [
  {
    q: 'Is there a free trial?',
    a: 'Yes! All plans include a 14-day free trial with full access to features. No credit card required to start.',
  },
  {
    q: 'Can I switch plans later?',
    a: 'Absolutely. You can upgrade or downgrade at any time. Changes take effect at the start of your next billing cycle.',
  },
  {
    q: 'What happens when I exceed my agent limit?',
    a: 'You\'ll receive a notification and a 7-day grace period to upgrade. Your existing agents continue to work, but you won\'t be able to add new ones.',
  },
  {
    q: 'Do you offer annual billing?',
    a: 'Yes, annual billing comes with a 20% discount. Contact our sales team for annual plans.',
  },
  {
    q: 'What does "on-premise deployment" mean?',
    a: 'Enterprise customers can deploy Guardrails AI on their own infrastructure (AWS, GCP, Azure, or bare metal) for maximum data control and compliance.',
  },
  {
    q: 'Is my data secure?',
    a: 'Absolutely. We\'re SOC 2 Type II certified, use encryption at rest and in transit, and follow zero-trust principles. We never store raw agent payloads unless you opt in.',
  },
];

function FAQItem({ item }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-slate-800 last:border-0">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full py-5 text-left"
      >
        <span className="text-sm font-medium text-slate-200 pr-4">{item.q}</span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>
      {open && (
        <p className="pb-5 text-sm text-slate-400 leading-relaxed">{item.a}</p>
      )}
    </div>
  );
}

function CellValue({ value }) {
  if (value === true) return <Check className="w-4 h-4 text-primary-400" />;
  if (value === false) return <X className="w-4 h-4 text-slate-600" />;
  return <span className="text-sm text-slate-300">{value}</span>;
}

export default function PricingPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(null); // which plan is loading
  const [error, setError] = useState(null);

  const handleCheckout = async (tier) => {
    const token = localStorage.getItem('token');

    if (!token) {
      // Not logged in, redirect to login
      navigate('/login');
      return;
    }

    if (tier.planId === 'free') {
      // Free plan: navigate to dashboard (no checkout needed)
      navigate('/dashboard');
      return;
    }

    if (tier.planId === 'enterprise') {
      // Enterprise: open mailto
      window.location.href = 'mailto:sales@guardrails-ai.com';
      return;
    }

    setLoading(tier.planId);
    setError(null);

    try {
      const result = await billingService.createCheckout(tier.planId);

      if (result && result.url) {
        if (result.mock) {
          // Mock mode: redirect to mock URL (will show success)
          window.location.href = result.url;
        } else {
          // Real Stripe: redirect to Stripe checkout
          window.location.href = result.url;
        }
      }
    } catch (err) {
      console.error('Checkout error:', err);
      setError(err.message || 'Failed to start checkout. Please try again.');
    } finally {
      setLoading(null);
    }
  };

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
          <div className="hidden md:flex items-center gap-8">
            <Link to="/" className="text-sm text-slate-400 hover:text-white transition-colors">Home</Link>
            <Link to="/pricing" className="text-sm text-white font-medium">Pricing</Link>
            <Link to="/login" className="text-sm text-slate-400 hover:text-white transition-colors">Sign In</Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Get Started
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </nav>

      {/* Header */}
      <section className="pt-32 pb-16 lg:pt-40 lg:pb-24 text-center">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-sm font-semibold text-primary-400 uppercase tracking-widest mb-3">Pricing</p>
          <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">
            Simple, transparent pricing
          </h1>
          <p className="text-lg text-slate-400 max-w-2xl mx-auto">
            Start with a free trial. No credit card required. Scale as your agent fleet grows.
          </p>
        </div>
      </section>

      {/* Error message */}
      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8">
          <div className="max-w-5xl mx-auto">
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm text-center">
              {error}
            </div>
          </div>
        </div>
      )}

      {/* Pricing cards */}
      <section className="pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 max-w-7xl mx-auto">
            {tiers.map((tier) => (
              <div
                key={tier.name}
                className={clsx(
                  'relative flex flex-col p-6 rounded-2xl border transition-all duration-300',
                  tier.popular
                    ? 'bg-slate-800/80 border-primary-500 shadow-xl shadow-primary-500/10 lg:scale-[1.02]'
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
                    {tier.period && <span className="text-slate-400">{tier.period}</span>}
                  </div>
                </div>

                <ul className="flex-1 space-y-3 mb-8">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-3 text-sm">
                      <Check className="w-4 h-4 text-primary-400 mt-0.5 shrink-0" />
                      <span className="text-slate-300">{f}</span>
                    </li>
                  ))}
                  {tier.excluded.map((f) => (
                    <li key={f} className="flex items-start gap-3 text-sm">
                      <X className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                      <span className="text-slate-500">{f}</span>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleCheckout(tier)}
                  disabled={loading === tier.planId}
                  className={clsx(
                    'flex items-center justify-center gap-2 w-full py-3 rounded-xl font-semibold text-sm transition-all duration-200',
                    loading === tier.planId
                      ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                      : tier.popular
                        ? 'bg-primary-600 hover:bg-primary-500 text-white shadow-lg shadow-primary-600/25'
                        : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'
                  )}
                >
                  {loading === tier.planId ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      {tier.cta}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature comparison */}
      <section className="py-24 border-t border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-white text-center mb-12">
            Feature Comparison
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="text-left py-4 pr-4 text-sm font-semibold text-slate-300">Feature</th>
                  <th className="text-center py-4 px-3 text-sm font-semibold text-slate-300">Free</th>
                  <th className="text-center py-4 px-3 text-sm font-semibold text-slate-300">Starter</th>
                  <th className="text-center py-4 px-3 text-sm font-semibold text-primary-400">Professional</th>
                  <th className="text-center py-4 pl-3 text-sm font-semibold text-slate-300">Enterprise</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr key={row.feature} className="border-b border-slate-800/50">
                    <td className="py-3.5 pr-4 text-sm text-slate-300">{row.feature}</td>
                    <td className="py-3.5 px-3 text-center"><CellValue value={row.free} /></td>
                    <td className="py-3.5 px-3 text-center"><CellValue value={row.starter} /></td>
                    <td className="py-3.5 px-3 text-center bg-primary-500/5"><CellValue value={row.pro} /></td>
                    <td className="py-3.5 pl-3 text-center"><CellValue value={row.enterprise} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-24 border-t border-slate-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-white text-center mb-12">
            Frequently Asked Questions
          </h2>
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl px-6">
            {faqs.map((faq) => (
              <FAQItem key={faq.q} item={faq} />
            ))}
          </div>
        </div>
      </section>

      {/* Support CTA */}
      <section className="py-16 border-t border-slate-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h3 className="text-xl font-bold text-white mb-4">Still have questions?</h3>
          <p className="text-sm text-slate-400 mb-6">Our team is here to help you find the right plan.</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="mailto:sales@guardrails-ai.com"
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold rounded-xl border border-white/10 transition-colors"
            >
              <Mail className="w-4 h-4" />
              Contact Sales
            </a>
            <a
              href="#"
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold rounded-xl border border-white/10 transition-colors"
            >
              <Headphones className="w-4 h-4" />
              Talk to Support
            </a>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
