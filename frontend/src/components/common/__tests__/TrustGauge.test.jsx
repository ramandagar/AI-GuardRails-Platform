import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import TrustGauge from '../TrustGauge';

describe('TrustGauge', () => {
  // Use animate=false for deterministic tests (avoids requestAnimationFrame timing)
  it('renders the score value when animate is false', () => {
    render(<TrustGauge score={75} animate={false} />);
    expect(screen.getByText('75')).toBeInTheDocument();
  });

  it('renders /100 denominator', () => {
    render(<TrustGauge score={50} animate={false} />);
    expect(screen.getByText('/ 100')).toBeInTheDocument();
  });

  it('shows "Excellent" label for score >= 80', () => {
    render(<TrustGauge score={95} animate={false} />);
    expect(screen.getByText('Excellent')).toBeInTheDocument();
  });

  it('shows "Good" label for score 60-79', () => {
    render(<TrustGauge score={65} animate={false} />);
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('shows "Fair" label for score 40-59', () => {
    render(<TrustGauge score={45} animate={false} />);
    expect(screen.getByText('Fair')).toBeInTheDocument();
  });

  it('shows "Poor" label for score < 40', () => {
    render(<TrustGauge score={20} animate={false} />);
    expect(screen.getByText('Poor')).toBeInTheDocument();
  });

  it('hides label when showLabel is false', () => {
    render(<TrustGauge score={85} animate={false} showLabel={false} />);
    expect(screen.queryByText('Excellent')).not.toBeInTheDocument();
  });

  it('renders an SVG element', () => {
    const { container } = render(<TrustGauge score={50} animate={false} />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
  });

  it('renders two circles (background and progress)', () => {
    const { container } = render(<TrustGauge score={50} animate={false} />);
    const circles = container.querySelectorAll('circle');
    expect(circles).toHaveLength(2);
  });

  it('defaults to score 0', () => {
    render(<TrustGauge animate={false} />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('applies different size configurations', () => {
    const { container, rerender } = render(<TrustGauge score={50} animate={false} size="sm" />);
    let svg = container.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('80');

    rerender(<TrustGauge score={50} animate={false} size="lg" />);
    svg = container.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('160');

    rerender(<TrustGauge score={50} animate={false} size="xl" />);
    svg = container.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('200');
  });

  it('applies boundary label correctly at score 80', () => {
    render(<TrustGauge score={80} animate={false} />);
    expect(screen.getByText('Excellent')).toBeInTheDocument();
  });

  it('applies boundary label correctly at score 60', () => {
    render(<TrustGauge score={60} animate={false} />);
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('applies boundary label correctly at score 40', () => {
    render(<TrustGauge score={40} animate={false} />);
    expect(screen.getByText('Fair')).toBeInTheDocument();
  });

  it('applies boundary label correctly at score 39', () => {
    render(<TrustGauge score={39} animate={false} />);
    expect(screen.getByText('Poor')).toBeInTheDocument();
  });
});
