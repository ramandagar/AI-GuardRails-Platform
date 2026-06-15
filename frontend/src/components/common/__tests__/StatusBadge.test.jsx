import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBadge from '../StatusBadge';

describe('StatusBadge', () => {
  it('renders the status text capitalized', () => {
    render(<StatusBadge status="active" />);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('normalizes uppercase input to lowercase for config lookup', () => {
    render(<StatusBadge status="FAILED" />);
    // Should still render with proper capitalization: first letter upper, rest lower
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('renders a dot indicator by default', () => {
    const { container } = render(<StatusBadge status="running" />);
    // The dot is a span with class containing w-1.5 h-1.5 rounded-full
    const badge = screen.getByText('Running').closest('span');
    const dot = badge.querySelector('span.rounded-full');
    expect(dot).toBeInTheDocument();
  });

  it('hides dot when showDot is false', () => {
    const { container } = render(<StatusBadge status="running" showDot={false} />);
    const badge = screen.getByText('Running').closest('span');
    const dot = badge.querySelector('span.rounded-full');
    expect(dot).not.toBeInTheDocument();
  });

  it('returns null when status is falsy', () => {
    const { container } = render(<StatusBadge status={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('returns null when status is empty string', () => {
    const { container } = render(<StatusBadge status="" />);
    expect(container.innerHTML).toBe('');
  });

  it('renders known statuses without error', () => {
    const statuses = [
      'draft', 'active', 'inactive', 'suspended',
      'running', 'completed', 'aborted',
      'passed', 'failed', 'pending', 'skipped',
      'paid', 'refunded', 'processing',
      'enabled', 'disabled',
      'allow', 'block', 'modify', 'flag',
      'low', 'medium', 'high', 'critical',
    ];
    for (const status of statuses) {
      const { unmount } = render(<StatusBadge status={status} />);
      const expected = status.charAt(0).toUpperCase() + status.slice(1);
      expect(screen.getByText(expected)).toBeInTheDocument();
      unmount();
    }
  });

  it('falls back to slate styling for unknown status', () => {
    render(<StatusBadge status="unknown" />);
    const badge = screen.getByText('Unknown');
    expect(badge).toBeInTheDocument();
    // The parent span should have the fallback slate classes
    const wrapper = badge.closest('span.inline-flex');
    expect(wrapper.className).toContain('bg-slate-100');
  });

  it('applies different size classes', () => {
    const { rerender } = render(<StatusBadge status="active" size="xs" />);
    let badge = screen.getByText('Active').closest('span.inline-flex');
    expect(badge.className).toContain('text-[10px]');

    rerender(<StatusBadge status="active" size="sm" />);
    badge = screen.getByText('Active').closest('span.inline-flex');
    expect(badge.className).toContain('text-xs');

    rerender(<StatusBadge status="active" size="md" />);
    badge = screen.getByText('Active').closest('span.inline-flex');
    expect(badge.className).toContain('text-sm');
  });
});
