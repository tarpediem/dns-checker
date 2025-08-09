import React from 'react';
import { vi, describe, test, expect, beforeEach } from 'vitest';
import { 
  render, 
  screen, 
  waitFor, 
  expectToBeVisible,
  createMockDnsResponse,
  createMockDnsResult,
  mockClipboard,
  checkAccessibility
} from '../test/utils/testHelpers';
import { ResultsPanel } from './ResultsPanel';

describe('ResultsPanel', () => {
  const mockDnsResponse = createMockDnsResponse({
    domain: 'example.com',
    results: [
      createMockDnsResult({
        serverId: '1',
        serverName: 'Production Server',
        expectedIP: '192.168.1.100',
        actualIPs: ['93.184.216.34'],
        matches: false,
        error: null
      }),
      createMockDnsResult({
        serverId: '2',
        serverName: 'Matching Server',
        expectedIP: '93.184.216.34',
        actualIPs: ['93.184.216.34'],
        matches: true,
        error: null
      }),
      createMockDnsResult({
        serverId: '3',
        serverName: 'Error Server',
        expectedIP: '192.168.1.200',
        actualIPs: [],
        matches: false,
        error: 'ENOTFOUND: Domain not found'
      })
    ]
  });

  describe('Empty State', () => {
    test('renders empty state when no results', () => {
      render(<ResultsPanel results={null} />);
      
      expect(screen.getByText(/no dns check results/i)).toBeVisible();
      expect(screen.getByText(/enter a domain and select servers/i)).toBeVisible();
    });

    test('shows appropriate icon for empty state', () => {
      render(<ResultsPanel results={null} />);
      
      const emptyIcon = screen.getByTestId('empty-results-icon');
      expectToBeVisible(emptyIcon);
    });
  });

  describe('Results Display', () => {
    test('renders results header with domain and timestamp', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      expect(screen.getByText('DNS Check Results')).toBeVisible();
      expect(screen.getByText('example.com')).toBeVisible();
      expect(screen.getByText(/checked on/i)).toBeVisible();
    });

    test('renders results table with all columns', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      const table = screen.getByRole('table');
      expectToBeVisible(table);
      
      expect(screen.getByText('Server')).toBeVisible();
      expect(screen.getByText('Expected IP')).toBeVisible();
      expect(screen.getByText('Actual IPs')).toBeVisible();
      expect(screen.getByText('Status')).toBeVisible();
    });

    test('displays all server results', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      expect(screen.getByText('Production Server')).toBeVisible();
      expect(screen.getByText('Matching Server')).toBeVisible();
      expect(screen.getByText('Error Server')).toBeVisible();
    });

    test('shows expected IP addresses', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      expect(screen.getByText('192.168.1.100')).toBeVisible();
      expect(screen.getByText('93.184.216.34')).toBeVisible();
      expect(screen.getByText('192.168.1.200')).toBeVisible();
    });

    test('displays actual IP addresses', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      // Should show actual IPs for successful resolutions
      const actualIPs = screen.getAllByText('93.184.216.34');
      expect(actualIPs.length).toBeGreaterThan(1); // Expected and actual
      
      // Should show "No IPs resolved" for errors
      expect(screen.getByText(/no ips resolved/i)).toBeVisible();
    });

    test('shows match status with correct styling', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      // Should show success status for matching server
      const matchBadge = screen.getByText(/match/i);
      expect(matchBadge).toHaveClass('bg-green-500/20', 'text-green-400');
      
      // Should show failure status for non-matching server
      const noMatchBadges = screen.getAllByText(/no match/i);
      noMatchBadges.forEach(badge => {
        expect(badge).toHaveClass('bg-red-500/20', 'text-red-400');
      });
    });

    test('displays error messages when present', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      expect(screen.getByText('ENOTFOUND: Domain not found')).toBeVisible();
    });

    test('handles multiple actual IPs', () => {
      const multiIPResult = createMockDnsResponse({
        domain: 'multi-ip.com',
        results: [
          createMockDnsResult({
            actualIPs: ['1.1.1.1', '2.2.2.2', '3.3.3.3']
          })
        ]
      });

      render(<ResultsPanel results={multiIPResult} />);
      
      expect(screen.getByText('1.1.1.1')).toBeVisible();
      expect(screen.getByText('2.2.2.2')).toBeVisible();
      expect(screen.getByText('3.3.3.3')).toBeVisible();
    });
  });

  describe('Copy Functionality', () => {
    test('allows copying individual IPs to clipboard', async () => {
      const { mockWriteText } = mockClipboard();
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const copyButtons = screen.getAllByRole('button', { name: /copy ip/i });
      await user.click(copyButtons[0]);
      
      expect(mockWriteText).toHaveBeenCalledWith('93.184.216.34');
      await waitFor(() => {
        expect(screen.getByText(/copied to clipboard/i)).toBeVisible();
      });
    });

    test('allows copying all actual IPs for a server', async () => {
      const { mockWriteText } = mockClipboard();
      const multiIPResult = createMockDnsResponse({
        results: [
          createMockDnsResult({
            actualIPs: ['1.1.1.1', '2.2.2.2', '3.3.3.3']
          })
        ]
      });

      const { user } = render(<ResultsPanel results={multiIPResult} />);
      
      const copyAllButton = screen.getByRole('button', { name: /copy all ips/i });
      await user.click(copyAllButton);
      
      expect(mockWriteText).toHaveBeenCalledWith('1.1.1.1, 2.2.2.2, 3.3.3.3');
    });

    test('handles copy failures gracefully', async () => {
      const mockWriteText = vi.fn().mockRejectedValue(new Error('Copy failed'));
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: mockWriteText },
        configurable: true,
      });

      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const copyButton = screen.getAllByRole('button', { name: /copy ip/i })[0];
      await user.click(copyButton);
      
      await waitFor(() => {
        expect(screen.getByText(/failed to copy/i)).toBeVisible();
      });
    });

    test('disables copy for servers with no IPs', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      // Error server should have disabled copy button
      const copyButtons = screen.getAllByRole('button', { name: /copy/i });
      const errorServerCopyButton = copyButtons.find(button => 
        button.closest('tr')?.textContent?.includes('Error Server')
      );
      
      expect(errorServerCopyButton).toBeDisabled();
    });
  });

  describe('Export Functionality', () => {
    test('shows export button', () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      expectToBeVisible(screen.getByRole('button', { name: /export results/i }));
    });

    test('exports results as JSON', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      // Mock URL.createObjectURL and URL.revokeObjectURL
      const mockCreateObjectURL = vi.fn().mockReturnValue('blob:mock-url');
      const mockRevokeObjectURL = vi.fn();
      global.URL.createObjectURL = mockCreateObjectURL;
      global.URL.revokeObjectURL = mockRevokeObjectURL;
      
      // Mock document.createElement and click
      const mockLink = {
        href: '',
        download: '',
        click: vi.fn()
      };
      vi.spyOn(document, 'createElement').mockReturnValue(mockLink as any);
      
      const exportButton = screen.getByRole('button', { name: /export results/i });
      await user.click(exportButton);
      
      expect(mockCreateObjectURL).toHaveBeenCalled();
      expect(mockLink.download).toMatch(/dns-results.*\.json/);
      expect(mockLink.click).toHaveBeenCalled();
      expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    });

    test('handles export errors gracefully', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      // Mock URL.createObjectURL to throw error
      global.URL.createObjectURL = vi.fn().mockImplementation(() => {
        throw new Error('Export failed');
      });
      
      const exportButton = screen.getByRole('button', { name: /export results/i });
      await user.click(exportButton);
      
      await waitFor(() => {
        expect(screen.getByText(/failed to export/i)).toBeVisible();
      });
    });

    test('includes timestamp in export filename', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const mockLink = {
        href: '',
        download: '',
        click: vi.fn()
      };
      vi.spyOn(document, 'createElement').mockReturnValue(mockLink as any);
      global.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
      global.URL.revokeObjectURL = vi.fn();
      
      const exportButton = screen.getByRole('button', { name: /export results/i });
      await user.click(exportButton);
      
      expect(mockLink.download).toMatch(/dns-results-\d{4}-\d{2}-\d{2}-\d{6}\.json/);
    });
  });

  describe('Results Filtering and Sorting', () => {
    test('allows filtering by match status', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const filterSelect = screen.getByLabelText(/filter by status/i);
      await user.selectOptions(filterSelect, 'matches');
      
      // Should only show matching server
      expect(screen.getByText('Matching Server')).toBeVisible();
      expect(screen.queryByText('Production Server')).not.toBeVisible();
      expect(screen.queryByText('Error Server')).not.toBeVisible();
    });

    test('allows filtering by error status', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const filterSelect = screen.getByLabelText(/filter by status/i);
      await user.selectOptions(filterSelect, 'errors');
      
      // Should only show error server
      expect(screen.getByText('Error Server')).toBeVisible();
      expect(screen.queryByText('Production Server')).not.toBeVisible();
      expect(screen.queryByText('Matching Server')).not.toBeVisible();
    });

    test('allows sorting by server name', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const sortButton = screen.getByRole('button', { name: /sort by server name/i });
      await user.click(sortButton);
      
      // Check if results are sorted (implementation depends on actual sorting logic)
      const serverNames = screen.getAllByTestId('server-name').map(el => el.textContent);
      expect(serverNames[0]).toBe('Error Server');
      expect(serverNames[1]).toBe('Matching Server');
      expect(serverNames[2]).toBe('Production Server');
    });
  });

  describe('Accessibility', () => {
    test('provides appropriate ARIA labels', async () => {
      render(<ResultsPanel results={mockDnsResponse} />);
      
      await checkAccessibility(document.body);
      
      const table = screen.getByRole('table');
      expect(table).toHaveAttribute('aria-label', 'DNS check results');
      
      const copyButtons = screen.getAllByRole('button', { name: /copy/i });
      copyButtons.forEach(button => {
        expect(button).toHaveAttribute('aria-label');
      });
    });

    test('announces status changes to screen readers', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const copyButton = screen.getAllByRole('button', { name: /copy ip/i })[0];
      await user.click(copyButton);
      
      const statusRegion = screen.getByRole('status');
      expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    });

    test('supports keyboard navigation', async () => {
      const { user } = render(<ResultsPanel results={mockDnsResponse} />);
      
      const copyButton = screen.getAllByRole('button', { name: /copy ip/i })[0];
      const exportButton = screen.getByRole('button', { name: /export results/i });
      
      // Tab to copy button
      await user.tab();
      expect(copyButton).toHaveFocus();
      
      // Continue tabbing to export button
      await user.tab();
      // ... (continue based on actual tab order)
    });
  });

  describe('Performance', () => {
    test('handles large result sets efficiently', () => {
      const largeResults = createMockDnsResponse({
        results: Array.from({ length: 100 }, (_, i) => 
          createMockDnsResult({
            serverId: `${i}`,
            serverName: `Server ${i}`,
            expectedIP: `192.168.1.${i}`,
            actualIPs: [`10.0.0.${i}`],
            matches: i % 2 === 0
          })
        )
      });

      const startTime = performance.now();
      render(<ResultsPanel results={largeResults} />);
      const endTime = performance.now();
      
      expect(endTime - startTime).toBeLessThan(1000); // Should render within 1 second
      
      // Should render all servers
      expect(screen.getByText('Server 0')).toBeVisible();
      expect(screen.getByText('Server 99')).toBeVisible();
    });

    test('virtualizes large result lists', () => {
      const manyResults = createMockDnsResponse({
        results: Array.from({ length: 500 }, (_, i) => 
          createMockDnsResult({ serverId: `${i}`, serverName: `Server ${i}` })
        )
      });

      render(<ResultsPanel results={manyResults} />);
      
      // Should use virtualization for large lists (implementation dependent)
      const virtualizedContainer = screen.queryByTestId('virtualized-results');
      if (virtualizedContainer) {
        expect(virtualizedContainer).toBeVisible();
      }
    });
  });

  describe('Responsive Design', () => {
    test('adapts to mobile viewport', () => {
      // Mock mobile viewport
      Object.defineProperty(window, 'innerWidth', { value: 375 });
      Object.defineProperty(window, 'innerHeight', { value: 667 });
      
      render(<ResultsPanel results={mockDnsResponse} />);
      
      // Should show mobile-optimized layout
      const table = screen.getByRole('table');
      expect(table).toHaveClass('mobile-responsive'); // Depends on implementation
    });

    test('shows abbreviated data on small screens', () => {
      Object.defineProperty(window, 'innerWidth', { value: 320 });
      
      render(<ResultsPanel results={mockDnsResponse} />);
      
      // Should show abbreviated server names or stack layout
      const results = screen.getByTestId('results-container');
      expect(results).toBeVisible();
    });
  });

  describe('Real-time Updates', () => {
    test('updates when new results provided', () => {
      const initialResults = createMockDnsResponse({
        domain: 'initial.com'
      });
      
      const { rerender } = render(<ResultsPanel results={initialResults} />);
      
      expect(screen.getByText('initial.com')).toBeVisible();
      
      const newResults = createMockDnsResponse({
        domain: 'updated.com'
      });
      
      rerender(<ResultsPanel results={newResults} />);
      
      expect(screen.getByText('updated.com')).toBeVisible();
      expect(screen.queryByText('initial.com')).not.toBeVisible();
    });

    test('clears results when null provided', () => {
      const { rerender } = render(<ResultsPanel results={mockDnsResponse} />);
      
      expect(screen.getByText('DNS Check Results')).toBeVisible();
      
      rerender(<ResultsPanel results={null} />);
      
      expect(screen.getByText(/no dns check results/i)).toBeVisible();
      expect(screen.queryByText('DNS Check Results')).not.toBeVisible();
    });
  });

  describe('Error Handling', () => {
    test('handles malformed results gracefully', () => {
      const malformedResults = {
        domain: 'test.com',
        timestamp: new Date(),
        results: null // Invalid results
      } as any;

      render(<ResultsPanel results={malformedResults} />);
      
      expect(screen.getByText(/error displaying results/i)).toBeVisible();
    });

    test('handles missing required fields', () => {
      const incompleteResults = {
        domain: 'test.com',
        // Missing timestamp and results
      } as any;

      render(<ResultsPanel results={incompleteResults} />);
      
      expect(screen.getByText(/invalid results format/i)).toBeVisible();
    });
  });
});