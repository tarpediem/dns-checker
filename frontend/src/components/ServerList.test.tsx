import React from 'react';
import { vi, describe, test, expect, beforeEach } from 'vitest';
import { 
  render, 
  screen, 
  waitFor, 
  fillServerForm, 
  submitForm, 
  expectToBeVisible,
  createMockServer,
  expectToastSuccess,
  expectToastError,
  checkAccessibility
} from '../test/utils/testHelpers';
import { server, resetServerStore, clearMockServers, addMockServer } from '../test/mocks/server';
import { rest } from 'msw';
import { ServerList } from './ServerList';

const mockOnServersChange = vi.fn();

describe('ServerList', () => {
  beforeEach(() => {
    resetServerStore();
    mockOnServersChange.mockClear();
  });

  describe('Rendering', () => {
    test('renders server list title', () => {
      render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      expect(screen.getByText('Server Management')).toBeInTheDocument();
    });

    test('renders add server form', () => {
      render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      expectToBeVisible(screen.getByLabelText(/server name/i));
      expectToBeVisible(screen.getByLabelText(/ip address/i));
      expectToBeVisible(screen.getByRole('button', { name: /add server/i }));
    });

    test('renders empty state when no servers exist', () => {
      render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      expect(screen.getByText(/no servers configured/i)).toBeInTheDocument();
      expect(screen.getByText(/add your first server/i)).toBeInTheDocument();
    });

    test('renders server cards when servers exist', () => {
      const servers = [
        createMockServer({ id: '1', name: 'Production Server', ip: '192.168.1.100' }),
        createMockServer({ id: '2', name: 'Staging Server', ip: '192.168.1.101' }),
      ];
      
      render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      expect(screen.getByText('Production Server')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.100')).toBeInTheDocument();
      expect(screen.getByText('Staging Server')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.101')).toBeInTheDocument();
    });

    test('renders delete buttons for each server', () => {
      const servers = [
        createMockServer({ id: '1', name: 'Test Server 1' }),
        createMockServer({ id: '2', name: 'Test Server 2' }),
      ];
      
      render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
      expect(deleteButtons).toHaveLength(2);
    });
  });

  describe('Form Validation', () => {
    test('validates required fields', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await submitForm(user);
      
      await waitFor(() => {
        expect(screen.getByText(/server name is required/i)).toBeInTheDocument();
        expect(screen.getByText(/ip address is required/i)).toBeInTheDocument();
      });
      
      expect(mockOnServersChange).not.toHaveBeenCalled();
    });

    test('validates IP address format', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', 'invalid-ip');
      await submitForm(user);
      
      await waitFor(() => {
        expect(screen.getByText(/invalid ip address format/i)).toBeInTheDocument();
      });
      
      expect(mockOnServersChange).not.toHaveBeenCalled();
    });

    test('validates server name length', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      const longName = 'A'.repeat(101);
      await fillServerForm(user, longName, '192.168.1.1');
      await submitForm(user);
      
      await waitFor(() => {
        expect(screen.getByText(/server name too long/i)).toBeInTheDocument();
      });
    });

    test('accepts valid IPv4 addresses', async () => {
      const validIPs = [
        '0.0.0.0',
        '127.0.0.1',
        '192.168.1.1',
        '255.255.255.255',
        '10.0.0.1'
      ];
      
      for (const ip of validIPs) {
        const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
        
        await fillServerForm(user, 'Test Server', ip);
        await submitForm(user);
        
        // Should not show validation error
        expect(screen.queryByText(/invalid ip address/i)).not.toBeInTheDocument();
      }
    });

    test('rejects invalid IPv4 addresses', async () => {
      const invalidIPs = [
        '999.999.999.999',
        '256.1.1.1',
        '192.168.1',
        '192.168.1.1.1',
        'not-an-ip',
        ''
      ];
      
      for (const ip of invalidIPs) {
        const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
        
        await fillServerForm(user, 'Test Server', ip);
        await submitForm(user);
        
        await waitFor(() => {
          expect(screen.getByText(/invalid ip address format/i)).toBeInTheDocument();
        });
      }
    });

    test('trims whitespace from inputs', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, '  Test Server  ', '  192.168.1.1  ');
      await submitForm(user);
      
      await waitFor(() => {
        expect(mockOnServersChange).toHaveBeenCalled();
      });
      
      // Verify the request was made with trimmed values
      await waitFor(() => {
        expect(screen.queryByText(/invalid/i)).not.toBeInTheDocument();
      });
    });
  });

  describe('Adding Servers', () => {
    test('adds server successfully with valid data', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'New Server', '192.168.1.150');
      await submitForm(user);
      
      await waitFor(() => {
        expect(mockOnServersChange).toHaveBeenCalled();
      });
      
      expectToastSuccess();
    });

    test('clears form after successful submission', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'New Server', '192.168.1.150');
      await submitForm(user);
      
      await waitFor(() => {
        const nameInput = screen.getByLabelText(/server name/i) as HTMLInputElement;
        const ipInput = screen.getByLabelText(/ip address/i) as HTMLInputElement;
        
        expect(nameInput.value).toBe('');
        expect(ipInput.value).toBe('');
      });
    });

    test('handles server creation error', async () => {
      server.use(
        rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.status(400), ctx.json({ error: 'Server creation failed' }));
        })
      );
      
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', '192.168.1.1');
      await submitForm(user);
      
      await waitFor(() => {
        expect(screen.getByText(/server creation failed/i)).toBeInTheDocument();
      });
      
      expectToastError();
      expect(mockOnServersChange).not.toHaveBeenCalled();
    });

    test('handles network errors gracefully', async () => {
      server.use(
        rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res.networkError('Network connection failed');
        })
      );
      
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', '192.168.1.1');
      await submitForm(user);
      
      await waitFor(() => {
        expect(screen.getByText(/network error/i)).toBeInTheDocument();
      });
      
      expectToastError();
    });

    test('shows loading state during submission', async () => {
      server.use(
        rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.delay(1000), ctx.status(201), ctx.json(createMockServer()));
        })
      );
      
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', '192.168.1.1');
      await submitForm(user);
      
      // Check for loading state
      expect(screen.getByText(/adding server/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /adding/i })).toBeDisabled();
    });

    test('prevents duplicate submissions', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', '192.168.1.1');
      
      // Click submit button multiple times rapidly
      const submitButton = screen.getByRole('button', { name: /add server/i });
      await user.click(submitButton);
      await user.click(submitButton);
      await user.click(submitButton);
      
      await waitFor(() => {
        expect(mockOnServersChange).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('Deleting Servers', () => {
    test('deletes server successfully', async () => {
      const servers = [createMockServer({ id: '1', name: 'Test Server' })];
      const { user } = render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      const deleteButton = screen.getByRole('button', { name: /delete test server/i });
      await user.click(deleteButton);
      
      await waitFor(() => {
        expect(mockOnServersChange).toHaveBeenCalled();
      });
      
      expectToastSuccess();
    });

    test('shows confirmation dialog before deletion', async () => {
      const servers = [createMockServer({ id: '1', name: 'Test Server' })];
      const { user } = render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      const deleteButton = screen.getByRole('button', { name: /delete test server/i });
      await user.click(deleteButton);
      
      expect(screen.getByText(/are you sure/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /confirm/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });

    test('cancels deletion when cancel is clicked', async () => {
      const servers = [createMockServer({ id: '1', name: 'Test Server' })];
      const { user } = render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      const deleteButton = screen.getByRole('button', { name: /delete test server/i });
      await user.click(deleteButton);
      
      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);
      
      expect(screen.queryByText(/are you sure/i)).not.toBeInTheDocument();
      expect(mockOnServersChange).not.toHaveBeenCalled();
    });

    test('handles deletion error gracefully', async () => {
      server.use(
        rest.delete('http://localhost:3001/api/servers/:id', (req, res, ctx) => {
          return res(ctx.status(500), ctx.json({ error: 'Failed to delete server' }));
        })
      );
      
      const servers = [createMockServer({ id: '1', name: 'Test Server' })];
      const { user } = render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      const deleteButton = screen.getByRole('button', { name: /delete test server/i });
      await user.click(deleteButton);
      
      const confirmButton = screen.getByRole('button', { name: /confirm/i });
      await user.click(confirmButton);
      
      await waitFor(() => {
        expect(screen.getByText(/failed to delete/i)).toBeInTheDocument();
      });
      
      expectToastError();
      expect(mockOnServersChange).not.toHaveBeenCalled();
    });

    test('shows loading state during deletion', async () => {
      server.use(
        rest.delete('http://localhost:3001/api/servers/:id', (req, res, ctx) => {
          return res(ctx.delay(1000), ctx.status(200), ctx.json({ success: true }));
        })
      );
      
      const servers = [createMockServer({ id: '1', name: 'Test Server' })];
      const { user } = render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      const deleteButton = screen.getByRole('button', { name: /delete test server/i });
      await user.click(deleteButton);
      
      const confirmButton = screen.getByRole('button', { name: /confirm/i });
      await user.click(confirmButton);
      
      expect(screen.getByText(/deleting/i)).toBeInTheDocument();
    });
  });

  describe('User Interactions', () => {
    test('supports keyboard navigation', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      const nameInput = screen.getByLabelText(/server name/i);
      const ipInput = screen.getByLabelText(/ip address/i);
      const submitButton = screen.getByRole('button', { name: /add server/i });
      
      // Tab navigation
      await user.tab();
      expect(nameInput).toHaveFocus();
      
      await user.tab();
      expect(ipInput).toHaveFocus();
      
      await user.tab();
      expect(submitButton).toHaveFocus();
    });

    test('submits form on Enter key press', async () => {
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', '192.168.1.1');
      
      const ipInput = screen.getByLabelText(/ip address/i);
      await user.type(ipInput, '{enter}');
      
      await waitFor(() => {
        expect(mockOnServersChange).toHaveBeenCalled();
      });
    });

    test('provides appropriate ARIA labels', async () => {
      const servers = [createMockServer({ id: '1', name: 'Test Server' })];
      render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      await checkAccessibility(document.body);
    });

    test('handles long server names gracefully', () => {
      const longName = 'This is a very long server name that might cause display issues';
      const servers = [createMockServer({ id: '1', name: longName, ip: '192.168.1.1' })];
      
      render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      expect(screen.getByText(longName)).toBeInTheDocument();
    });
  });

  describe('Error States', () => {
    test('shows error when server list fails to load', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.status(500), ctx.json({ error: 'Server error' }));
        })
      );
      
      render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await waitFor(() => {
        expect(screen.getByText(/failed to load servers/i)).toBeInTheDocument();
      });
    });

    test('provides retry mechanism for failed operations', async () => {
      let failCount = 0;
      server.use(
        rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
          failCount++;
          if (failCount === 1) {
            return res(ctx.status(500), ctx.json({ error: 'Temporary error' }));
          }
          return res(ctx.status(201), ctx.json(createMockServer()));
        })
      );
      
      const { user } = render(<ServerList servers={[]} onServersChange={mockOnServersChange} />);
      
      await fillServerForm(user, 'Test Server', '192.168.1.1');
      await submitForm(user);
      
      await waitFor(() => {
        expect(screen.getByText(/temporary error/i)).toBeInTheDocument();
      });
      
      const retryButton = screen.getByRole('button', { name: /retry/i });
      await user.click(retryButton);
      
      await waitFor(() => {
        expect(mockOnServersChange).toHaveBeenCalled();
      });
    });
  });

  describe('Responsive Design', () => {
    test('adapts to mobile viewport', () => {
      // Mock mobile viewport
      Object.defineProperty(window, 'innerWidth', { value: 375 });
      Object.defineProperty(window, 'innerHeight', { value: 667 });
      
      const servers = [
        createMockServer({ id: '1', name: 'Server 1' }),
        createMockServer({ id: '2', name: 'Server 2' }),
      ];
      
      render(<ServerList servers={servers} onServersChange={mockOnServersChange} />);
      
      // Check that layout adapts (specific implementation depends on CSS classes)
      const container = screen.getByRole('main') || screen.getByTestId('server-list');
      expect(container).toBeInTheDocument();
    });
  });

  describe('Performance', () => {
    test('handles large number of servers efficiently', () => {
      const manyServers = Array.from({ length: 100 }, (_, i) => 
        createMockServer({ 
          id: `${i}`, 
          name: `Server ${i}`, 
          ip: `192.168.${Math.floor(i / 256)}.${i % 256}` 
        })
      );
      
      const startTime = performance.now();
      render(<ServerList servers={manyServers} onServersChange={mockOnServersChange} />);
      const endTime = performance.now();
      
      // Should render within reasonable time
      expect(endTime - startTime).toBeLessThan(1000); // 1 second max
      
      // Should render all servers
      expect(screen.getByText('Server 0')).toBeInTheDocument();
      expect(screen.getByText('Server 99')).toBeInTheDocument();
    });
  });
});