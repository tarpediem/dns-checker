import React from 'react';
import { vi, describe, test, expect, beforeEach } from 'vitest';
import { 
  render, 
  screen, 
  waitFor, 
  expectToBeVisible,
  createMockServer,
  createMockDnsResponse,
  expectToastError,
  checkAccessibility
} from '../test/utils/testHelpers';
import { server, resetServerStore } from '../test/mocks/server';
import { rest } from 'msw';
import { DomainChecker } from './DomainChecker';

const mockOnResultsChange = vi.fn();
const mockServers = [
  createMockServer({ id: '1', name: 'Production Server', ip: '192.168.1.100' }),
  createMockServer({ id: '2', name: 'Staging Server', ip: '192.168.1.101' }),
  createMockServer({ id: '3', name: 'Development Server', ip: '10.0.0.50' }),
];

describe('DomainChecker', () => {
  beforeEach(() => {
    resetServerStore();
    mockOnResultsChange.mockClear();
  });

  describe('Rendering', () => {
    test('renders domain checker title', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      expect(screen.getByText('DNS Checker')).toBeInTheDocument();
    });

    test('renders domain input field', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      expectToBeVisible(screen.getByLabelText(/domain name/i));
      expect(screen.getByPlaceholderText(/example.com/i)).toBeInTheDocument();
    });

    test('renders server selection checkboxes', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      expect(screen.getByText('Select Servers to Check')).toBeInTheDocument();
      expect(screen.getByLabelText('Production Server')).toBeInTheDocument();
      expect(screen.getByLabelText('Staging Server')).toBeInTheDocument();
      expect(screen.getByLabelText('Development Server')).toBeInTheDocument();
    });

    test('renders check button', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      expectToBeVisible(screen.getByRole('button', { name: /check dns/i }));
    });

    test('renders "Check All" toggle', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      expectToBeVisible(screen.getByLabelText(/check all servers/i));
    });

    test('shows empty state when no servers available', () => {
      render(<DomainChecker servers={[]} onResultsChange={mockOnResultsChange} />);
      
      expect(screen.getByText(/no servers available/i)).toBeInTheDocument();
      expect(screen.getByText(/add servers first/i)).toBeInTheDocument();
    });

    test('disables check button when no servers selected', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      expect(checkButton).toBeDisabled();
    });
  });

  describe('Domain Input Validation', () => {
    test('validates domain format on blur', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'invalid domain with spaces');
      await user.tab(); // Trigger blur
      
      await waitFor(() => {
        expect(screen.getByText(/invalid domain format/i)).toBeInTheDocument();
      });
    });

    test('accepts valid domain names', async () => {
      const validDomains = [
        'example.com',
        'subdomain.example.org',
        'test-domain.co.uk',
        'localhost',
        '192.168.1.1'
      ];
      
      for (const domain of validDomains) {
        const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
        
        const domainInput = screen.getByLabelText(/domain name/i);
        await user.clear(domainInput);
        await user.type(domainInput, domain);
        await user.tab();
        
        expect(screen.queryByText(/invalid domain format/i)).not.toBeInTheDocument();
      }
    });

    test('rejects invalid domain names', async () => {
      const invalidDomains = [
        'domain with spaces',
        'domain..com',
        '.domain.com',
        'domain.com.',
        'http://example.com',
        'example.com/path'
      ];
      
      for (const domain of invalidDomains) {
        const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
        
        const domainInput = screen.getByLabelText(/domain name/i);
        await user.clear(domainInput);
        await user.type(domainInput, domain);
        await user.tab();
        
        await waitFor(() => {
          expect(screen.getByText(/invalid domain format/i)).toBeInTheDocument();
        });
      }
    });

    test('shows validation error for empty domain when attempting to check', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      // Select a server
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      // Try to check without entering domain
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      await waitFor(() => {
        expect(screen.getByText(/domain name is required/i)).toBeInTheDocument();
      });
    });

    test('clears validation errors when user corrects input', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      
      // Enter invalid domain
      await user.type(domainInput, 'invalid domain');
      await user.tab();
      
      await waitFor(() => {
        expect(screen.getByText(/invalid domain format/i)).toBeInTheDocument();
      });
      
      // Correct the domain
      await user.clear(domainInput);
      await user.type(domainInput, 'example.com');
      await user.tab();
      
      await waitFor(() => {
        expect(screen.queryByText(/invalid domain format/i)).not.toBeInTheDocument();
      });
    });
  });

  describe('Server Selection', () => {
    test('allows selecting individual servers', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const server1Checkbox = screen.getByLabelText('Production Server');
      const server2Checkbox = screen.getByLabelText('Staging Server');
      
      await user.click(server1Checkbox);
      expect(server1Checkbox).toBeChecked();
      expect(server2Checkbox).not.toBeChecked();
      
      await user.click(server2Checkbox);
      expect(server1Checkbox).toBeChecked();
      expect(server2Checkbox).toBeChecked();
    });

    test('Check All toggle selects all servers', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const checkAllToggle = screen.getByLabelText(/check all servers/i);
      await user.click(checkAllToggle);
      
      mockServers.forEach(server => {
        const checkbox = screen.getByLabelText(server.name);
        expect(checkbox).toBeChecked();
      });
    });

    test('Check All toggle deselects all servers when all are selected', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      // First select all
      const checkAllToggle = screen.getByLabelText(/check all servers/i);
      await user.click(checkAllToggle);
      
      // Then deselect all
      await user.click(checkAllToggle);
      
      mockServers.forEach(server => {
        const checkbox = screen.getByLabelText(server.name);
        expect(checkbox).not.toBeChecked();
      });
    });

    test('Check All toggle shows indeterminate state when some servers selected', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      // Select only one server
      const server1Checkbox = screen.getByLabelLabel('Production Server');
      await user.click(server1Checkbox);
      
      const checkAllToggle = screen.getByLabelText(/check all servers/i) as HTMLInputElement;
      expect(checkAllToggle.indeterminate).toBe(true);
    });

    test('enables check button when at least one server is selected', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      expect(checkButton).toBeDisabled();
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      expect(checkButton).toBeEnabled();
    });

    test('shows server IP addresses in selection list', () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      expect(screen.getByText('192.168.1.100')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.101')).toBeInTheDocument();
      expect(screen.getByText('10.0.0.50')).toBeInTheDocument();
    });
  });

  describe('DNS Checking', () => {
    test('performs DNS check successfully', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      // Enter domain
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      // Select servers
      const server1Checkbox = screen.getByLabelText('Production Server');
      await user.click(server1Checkbox);
      
      // Check DNS
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      await waitFor(() => {
        expect(mockOnResultsChange).toHaveBeenCalledWith(
          expect.objectContaining({
            domain: 'example.com',
            results: expect.arrayContaining([
              expect.objectContaining({
                serverId: '1',
                serverName: 'Production Server'
              })
            ])
          })
        );
      });
    });

    test('shows loading state during DNS check', async () => {
      server.use(
        rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
          return res(ctx.delay(1000), ctx.json(createMockDnsResponse()));
        })
      );
      
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      expect(screen.getByText(/checking dns/i)).toBeInTheDocument();
      expect(checkButton).toBeDisabled();
      expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    });

    test('handles DNS check errors gracefully', async () => {
      server.use(
        rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
          return res(ctx.status(500), ctx.json({ error: 'DNS check failed' }));
        })
      );
      
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'error-domain.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      await waitFor(() => {
        expect(screen.getByText(/dns check failed/i)).toBeInTheDocument();
      });
      
      expectToastError();
      expect(mockOnResultsChange).not.toHaveBeenCalled();
    });

    test('handles rate limiting errors', async () => {
      server.use(
        rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
          return res(ctx.status(429), ctx.json({ error: 'Too many requests' }));
        })
      );
      
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      await waitFor(() => {
        expect(screen.getByText(/too many requests/i)).toBeInTheDocument();
        expect(screen.getByText(/please try again later/i)).toBeInTheDocument();
      });
    });

    test('prevents multiple concurrent DNS checks', async () => {
      server.use(
        rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
          return res(ctx.delay(1000), ctx.json(createMockDnsResponse()));
        })
      );
      
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      
      // Click multiple times
      await user.click(checkButton);
      await user.click(checkButton);
      await user.click(checkButton);
      
      // Should only make one request
      await waitFor(() => {
        expect(mockOnResultsChange).toHaveBeenCalledTimes(1);
      });
    });

    test('clears previous results when starting new check', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      // Should clear results at start of check
      expect(mockOnResultsChange).toHaveBeenCalledWith(null);
    });
  });

  describe('Input Debouncing', () => {
    test('debounces domain input validation', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      
      // Type rapidly
      await user.type(domainInput, 'e');
      await user.type(domainInput, 'x');
      await user.type(domainInput, 'a');
      await user.type(domainInput, 'm');
      await user.type(domainInput, 'p');
      await user.type(domainInput, 'l');
      await user.type(domainInput, 'e');
      await user.type(domainInput, '.com');
      
      // Validation should be debounced
      expect(screen.queryByText(/invalid domain format/i)).not.toBeInTheDocument();
      
      // After debounce delay, validation should occur
      await waitFor(() => {
        // Should not show error for valid domain
        expect(screen.queryByText(/invalid domain format/i)).not.toBeInTheDocument();
      }, { timeout: 1000 });
    });
  });

  describe('Keyboard Navigation and Accessibility', () => {
    test('supports keyboard navigation', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      const firstCheckbox = screen.getByLabelText('Production Server');
      const checkAllToggle = screen.getByLabelText(/check all servers/i);
      
      // Tab through elements
      await user.tab();
      expect(domainInput).toHaveFocus();
      
      await user.tab();
      expect(checkAllToggle).toHaveFocus();
      
      await user.tab();
      expect(firstCheckbox).toHaveFocus();
    });

    test('allows space key to toggle checkboxes', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      serverCheckbox.focus();
      
      await user.keyboard(' ');
      expect(serverCheckbox).toBeChecked();
      
      await user.keyboard(' ');
      expect(serverCheckbox).not.toBeChecked();
    });

    test('allows Enter key to trigger DNS check', async () => {
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      checkButton.focus();
      
      await user.keyboard('{Enter}');
      
      await waitFor(() => {
        expect(mockOnResultsChange).toHaveBeenCalled();
      });
    });

    test('provides appropriate ARIA labels and descriptions', async () => {
      render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      await checkAccessibility(document.body);
      
      // Check specific ARIA attributes
      const domainInput = screen.getByLabelText(/domain name/i);
      expect(domainInput).toHaveAttribute('aria-describedby');
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      expect(checkButton).toHaveAttribute('aria-describedby');
    });

    test('announces loading state to screen readers', async () => {
      server.use(
        rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
          return res(ctx.delay(500), ctx.json(createMockDnsResponse()));
        })
      );
      
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'example.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      const loadingRegion = screen.getByRole('status');
      expect(loadingRegion).toHaveAttribute('aria-live', 'polite');
      expect(loadingRegion).toHaveTextContent(/checking dns/i);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    test('handles server list changes during use', async () => {
      const { user, rerender } = render(
        <DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />
      );
      
      // Select a server
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      // Remove that server from props
      const updatedServers = mockServers.filter(s => s.id !== '1');
      rerender(<DomainChecker servers={updatedServers} onResultsChange={mockOnResultsChange} />);
      
      // Should handle gracefully
      expect(screen.queryByLabelText('Production Server')).not.toBeInTheDocument();
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      expect(checkButton).toBeDisabled(); // No servers selected anymore
    });

    test('handles network timeout errors', async () => {
      server.use(
        rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
          return res(ctx.delay('infinite'));
        })
      );
      
      const { user } = render(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      const domainInput = screen.getByLabelText(/domain name/i);
      await user.type(domainInput, 'timeout-domain.com');
      
      const serverCheckbox = screen.getByLabelText('Production Server');
      await user.click(serverCheckbox);
      
      const checkButton = screen.getByRole('button', { name: /check dns/i });
      await user.click(checkButton);
      
      // Should show timeout error after reasonable delay
      await waitFor(() => {
        expect(screen.getByText(/request timed out/i)).toBeInTheDocument();
      }, { timeout: 15000 });
    });

    test('preserves user input during component re-renders', () => {
      const { rerender } = render(
        <DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />
      );
      
      const domainInput = screen.getByLabelText(/domain name/i) as HTMLInputElement;
      
      // Simulate user typing (not using userEvent to avoid async)
      domainInput.value = 'test-domain.com';
      domainInput.dispatchEvent(new Event('input', { bubbles: true }));
      
      // Re-render component
      rerender(<DomainChecker servers={mockServers} onResultsChange={mockOnResultsChange} />);
      
      // Input value should be preserved
      expect(domainInput.value).toBe('test-domain.com');
    });
  });

  describe('Performance', () => {
    test('does not re-render unnecessarily', () => {
      const renderSpy = vi.fn();
      
      const TestWrapper = ({ servers }: { servers: typeof mockServers }) => {
        renderSpy();
        return <DomainChecker servers={servers} onResultsChange={mockOnResultsChange} />;
      };
      
      const { rerender } = render(<TestWrapper servers={mockServers} />);
      
      expect(renderSpy).toHaveBeenCalledTimes(1);
      
      // Re-render with same props
      rerender(<TestWrapper servers={mockServers} />);
      
      // Should not trigger unnecessary re-renders (depends on memoization)
      expect(renderSpy).toHaveBeenCalledTimes(2); // One for initial, one for rerender
    });
  });
});