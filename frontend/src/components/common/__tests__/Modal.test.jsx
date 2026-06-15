import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Modal from '../Modal';

describe('Modal', () => {
  describe('visibility', () => {
    it('renders content when isOpen is true', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="Test Modal">
          <p>Modal content</p>
        </Modal>
      );
      expect(screen.getByText('Test Modal')).toBeInTheDocument();
      expect(screen.getByText('Modal content')).toBeInTheDocument();
    });

    it('renders nothing when isOpen is false', () => {
      const { container } = render(
        <Modal isOpen={false} onClose={() => {}} title="Test Modal">
          <p>Modal content</p>
        </Modal>
      );
      expect(container.innerHTML).toBe('');
    });
  });

  describe('close interactions', () => {
    it('calls onClose when Escape key is pressed', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen={true} onClose={onClose} title="Test">
          <p>Content</p>
        </Modal>
      );
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not call onClose on Escape when modal is closed', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen={false} onClose={onClose} title="Test">
          <p>Content</p>
        </Modal>
      );
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('calls onClose when overlay is clicked', () => {
      const onClose = vi.fn();
      const { container } = render(
        <Modal isOpen={true} onClose={onClose} title="Test">
          <p>Content</p>
        </Modal>
      );
      // The overlay is the first child div with absolute positioning
      const overlay = container.querySelector('.absolute.inset-0');
      fireEvent.click(overlay);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not call onClose on overlay click when closeOnOverlay is false', () => {
      const onClose = vi.fn();
      const { container } = render(
        <Modal isOpen={true} onClose={onClose} title="Test" closeOnOverlay={false}>
          <p>Content</p>
        </Modal>
      );
      const overlay = container.querySelector('.absolute.inset-0');
      fireEvent.click(overlay);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('calls onClose when close button is clicked', () => {
      const onClose = vi.fn();
      render(
        <Modal isOpen={true} onClose={onClose} title="Test">
          <p>Content</p>
        </Modal>
      );
      // The close button contains an SVG (X icon from lucide-react)
      const closeButton = screen.getByRole('button');
      fireEvent.click(closeButton);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('content rendering', () => {
    it('renders the title', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="My Title">
          <p>Content</p>
        </Modal>
      );
      expect(screen.getByText('My Title')).toBeInTheDocument();
    });

    it('renders children', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="Test">
          <div>
            <p>Child paragraph</p>
            <button>Child button</button>
          </div>
        </Modal>
      );
      expect(screen.getByText('Child paragraph')).toBeInTheDocument();
      expect(screen.getByText('Child button')).toBeInTheDocument();
    });

    it('renders actions when provided', () => {
      render(
        <Modal
          isOpen={true}
          onClose={() => {}}
          title="Test"
          actions={
            <>
              <button>Cancel</button>
              <button>Confirm</button>
            </>
          }
        >
          <p>Content</p>
        </Modal>
      );
      expect(screen.getByText('Cancel')).toBeInTheDocument();
      expect(screen.getByText('Confirm')).toBeInTheDocument();
    });

    it('does not render actions when not provided', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="Test">
          <p>Content</p>
        </Modal>
      );
      // Only the close button should be a button
      const buttons = screen.getAllByRole('button');
      expect(buttons).toHaveLength(1); // just the X close button
    });
  });

  describe('showClose', () => {
    it('hides close button when showClose is false', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="Test" showClose={false}>
          <p>Content</p>
        </Modal>
      );
      const buttons = screen.queryAllByRole('button');
      expect(buttons).toHaveLength(0);
    });
  });

  describe('body scroll lock', () => {
    it('locks body scroll when modal opens', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="Test">
          <p>Content</p>
        </Modal>
      );
      expect(document.body.style.overflow).toBe('hidden');
    });

    it('restores body scroll when modal closes', () => {
      const { rerender } = render(
        <Modal isOpen={true} onClose={() => {}} title="Test">
          <p>Content</p>
        </Modal>
      );
      expect(document.body.style.overflow).toBe('hidden');

      rerender(
        <Modal isOpen={false} onClose={() => {}} title="Test">
          <p>Content</p>
        </Modal>
      );
      expect(document.body.style.overflow).toBe('');
    });
  });

  describe('size variants', () => {
    it('applies correct max-width for different sizes', () => {
      const { container, rerender } = render(
        <Modal isOpen={true} onClose={() => {}} title="Test" size="sm">
          <p>Content</p>
        </Modal>
      );
      let modal = container.querySelector('.relative.w-full');
      expect(modal.className).toContain('max-w-md');

      rerender(
        <Modal isOpen={true} onClose={() => {}} title="Test" size="lg">
          <p>Content</p>
        </Modal>
      );
      modal = container.querySelector('.relative.w-full');
      expect(modal.className).toContain('max-w-2xl');

      rerender(
        <Modal isOpen={true} onClose={() => {}} title="Test" size="xl">
          <p>Content</p>
        </Modal>
      );
      modal = container.querySelector('.relative.w-full');
      expect(modal.className).toContain('max-w-4xl');
    });
  });
});
