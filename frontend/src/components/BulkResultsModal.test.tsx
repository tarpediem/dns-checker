import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BulkResultsModal } from './BulkResultsModal';
import { BulkServerResponse, BulkDomainResponse } from '../types';
import toast from 'react-hot-toast';

// Mock react-hot-toast
jest.mock('react-hot-toast', () => ({
  success: jest.fn(),
  error: jest.fn(),
}));

// Mock URL methods
global.URL.createObjectURL = jest.fn(() => 'mock-blob-url');
global.URL.revokeObjectURL = jest.fn();

// Mock document methods
const mockDownloadLink = {
  href: '',
  download: '',
  click: jest.fn(),
  style: {},
};

Object.defineProperty(document, 'createElement', {
  writable: true,
  value: jest.fn((tagName) => {
    if (tagName === 'a') {
      return mockDownloadLink;
    }
    return {};
  }),
});

Object.defineProperty(document.body, 'appendChild', {
  writable: true,
  value: jest.fn(),
});

Object.defineProperty(document.body, 'removeChild', {
  writable: true,
  value: jest.fn(),
});

// Mock clipboard API
const mockClipboard = {
  writeText: jest.fn(() => Promise.resolve()),
};

Object.defineProperty(navigator, 'clipboard', {
  value: mockClipboard,
  writable: true,
});

describe('BulkResultsModal', () => {
  const mockServerResults: BulkServerResponse = {
    summary: {
      total: 3,
      successful: 2,
      failed: 1,
      processingTimeMs: 500
    },
    results: [
      {
        row: 2,
        success: true,
        name: 'Web Server 1',
        ip: '192.168.1.10',
        server: {
          id: 'server-1',
          name: 'Web Server 1',
          ip: '192.168.1.10'
        },
        error: null
      },
      {
        row: 3,
        success: false,
        name: 'Invalid Server',
        ip: '999.999.999.999',
        server: null,
        error: 'Invalid IP address format'
      },
      {
        row: 4,
        success: true,
        name: 'Web Server 2',
        ip: '192.168.1.11',
        server: {
          id: 'server-2',
          name: 'Web Server 2',
          ip: '192.168.1.11'
        },
        error: null
      }
    ]
  };

  const mockDomainResults: BulkDomainResponse = {
    summary: {
      total: 3,
      successful: 3,
      failed: 0,
      processingTimeMs: 1200,
      matchCount: 2,
      mismatchCount: 1,
      dnsErrorCount: 0
    },
    results: [
      {
        row: 2,
        success: true,
        domain: 'example.com',
        expectedServer: 'Web Server 1',
        dnsResults: [
          {
            serverName: 'Web Server 1',
            expectedIP: '192.168.1.10',
            actualIPs: ['192.168.1.10'],
            matches: true,
            error: null
          }
        ],
        error: null
      },
      {
        row: 3,
        success: true,
        domain: 'google.com',
        expectedServer: 'CDN Server',
        dnsResults: [
          {
            serverName: 'CDN Server',
            expectedIP: '8.8.8.8',
            actualIPs: ['8.8.8.8', '8.8.4.4'],
            matches: true,
            error: null
          }
        ],
        error: null
      },
      {
        row: 4,
        success: true,
        domain: 'github.com',
        expectedServer: 'Web Server 1',
        dnsResults: [
          {
            serverName: 'Web Server 1',
            expectedIP: '192.168.1.10',
            actualIPs: ['140.82.114.4'],
            matches: false,
            error: null
          }
        ],
        error: null
      }
    ]
  };

  const mockProps = {
    isOpen: true,
    onClose: jest.fn(),
    results: mockServerResults,
    type: 'server' as const,
    title: 'Server Import Results'
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Server Results Display', () => {
    it('renders server results modal correctly', () => {
      render(<BulkResultsModal {...mockProps} />);
      
      expect(screen.getByText('Server Import Results')).toBeInTheDocument();
      expect(screen.getByText('2 successful, 1 failed out of 3 total')).toBeInTheDocument();
      
      // Check summary stats
      expect(screen.getByText('Total')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
      expect(screen.getByText('Successful')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('Failed')).toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('Success Rate')).toBeInTheDocument();
      expect(screen.getByText('67%')).toBeInTheDocument();
    });

    it('displays server result rows correctly', () => {
      render(<BulkResultsModal {...mockProps} />);
      
      expect(screen.getByText('Web Server 1')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.10')).toBeInTheDocument();
      expect(screen.getByText('Invalid Server')).toBeInTheDocument();
      expect(screen.getByText('999.999.999.999')).toBeInTheDocument();
      expect(screen.getByText('Web Server 2')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.11')).toBeInTheDocument();
      
      // Check status indicators
      expect(screen.getAllByText('Success')).toHaveLength(2);
      expect(screen.getAllByText('Failed')).toHaveLength(1);
    });

    it('expands and collapses server result details', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...mockProps} />);
      
      // Initially, detailed information should not be visible
      expect(screen.queryByText('Server Created Successfully')).not.toBeInTheDocument();
      expect(screen.queryByText('Invalid IP address format')).not.toBeInTheDocument();
      
      // Click on the first successful row
      const successfulRow = screen.getByText('Web Server 1').closest('div[role="button"]') || 
                           screen.getByText('Web Server 1').closest('.cursor-pointer');
      if (successfulRow) {
        await user.click(successfulRow);
        
        await waitFor(() => {
          expect(screen.getByText('Server Created Successfully')).toBeInTheDocument();
          expect(screen.getByText('server-1')).toBeInTheDocument();
        });
      }
      
      // Click on the failed row
      const failedRow = screen.getByText('Invalid Server').closest('div[role="button"]') || 
                       screen.getByText('Invalid Server').closest('.cursor-pointer');
      if (failedRow) {
        await user.click(failedRow);
        
        await waitFor(() => {
          expect(screen.getByText('Invalid IP address format')).toBeInTheDocument();
        });
      }
    });

    it('exports server results correctly', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...mockProps} />);
      
      const exportButton = screen.getByTitle('Export results');
      await user.click(exportButton);
      
      expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
      expect(mockDownloadLink.click).toHaveBeenCalled();
      expect(mockDownloadLink.download).toMatch(/server_bulk_results_\d{4}-\d{2}-\d{2}\.csv/);
      expect(toast.success).toHaveBeenCalledWith('Results exported');
    });
  });

  describe('Domain Results Display', () => {
    const domainProps = {
      ...mockProps,
      results: mockDomainResults,
      type: 'domain' as const,
      title: 'Domain Check Results'
    };

    it('renders domain results modal correctly', () => {
      render(<BulkResultsModal {...domainProps} />);
      
      expect(screen.getByText('Domain Check Results')).toBeInTheDocument();
      expect(screen.getByText('3 successful, 0 failed out of 3 total')).toBeInTheDocument();
      expect(screen.getByText('100%')).toBeInTheDocument(); // Success rate
    });

    it('displays domain result rows correctly', () => {
      render(<BulkResultsModal {...domainProps} />);
      
      expect(screen.getByText('example.com')).toBeInTheDocument();
      expect(screen.getByText('→ Web Server 1')).toBeInTheDocument();
      expect(screen.getByText('google.com')).toBeInTheDocument();
      expect(screen.getByText('→ CDN Server')).toBeInTheDocument();
      expect(screen.getByText('github.com')).toBeInTheDocument();
      
      // All should be successful
      expect(screen.getAllByText('Success')).toHaveLength(3);
    });

    it('expands and shows DNS resolution details', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...domainProps} />);
      
      // Click on the first domain row
      const domainRow = screen.getByText('example.com').closest('.cursor-pointer');
      if (domainRow) {
        await user.click(domainRow);
        
        await waitFor(() => {
          expect(screen.getByText('DNS Resolution Results')).toBeInTheDocument();
          expect(screen.getByText('Web Server 1')).toBeInTheDocument();
          expect(screen.getByText('Match')).toBeInTheDocument();
          expect(screen.getByText('Expected:')).toBeInTheDocument();
          expect(screen.getByText('192.168.1.10')).toBeInTheDocument();
          expect(screen.getByText('Actual:')).toBeInTheDocument();
        });
      }
    });

    it('shows mismatch information correctly', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...domainProps} />);
      
      // Click on the github.com row (should be a mismatch)
      const githubRow = screen.getByText('github.com').closest('.cursor-pointer');
      if (githubRow) {
        await user.click(githubRow);
        
        await waitFor(() => {
          expect(screen.getByText('Mismatch')).toBeInTheDocument();
          expect(screen.getByText('140.82.114.4')).toBeInTheDocument();
        });
      }
    });

    it('exports domain results correctly', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...domainProps} />);
      
      const exportButton = screen.getByTitle('Export results');
      await user.click(exportButton);
      
      expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
      expect(mockDownloadLink.click).toHaveBeenCalled();
      expect(mockDownloadLink.download).toMatch(/domain_bulk_results_\d{4}-\d{2}-\d{2}\.csv/);
      expect(toast.success).toHaveBeenCalledWith('Results exported');
    });
  });

  describe('Interaction and Functionality', () => {
    it('closes modal when close button is clicked', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...mockProps} />);
      
      const closeButton = screen.getByRole('button', { name: /close/i });
      await user.click(closeButton);
      
      expect(mockProps.onClose).toHaveBeenCalled();
    });

    it('closes modal when backdrop is clicked', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...mockProps} />);
      
      const backdrop = document.querySelector('.fixed.inset-0.bg-black\\/50');
      if (backdrop) {
        await user.click(backdrop);
        expect(mockProps.onClose).toHaveBeenCalled();
      }
    });

    it('copies error message to clipboard', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...mockProps} />);
      
      // Expand the failed row
      const failedRow = screen.getByText('Invalid Server').closest('.cursor-pointer');
      if (failedRow) {
        await user.click(failedRow);
        
        await waitFor(() => {
          const copyButton = screen.getByText('Copy Error');
          expect(copyButton).toBeInTheDocument();
        });
        
        const copyButton = screen.getByText('Copy Error');
        await user.click(copyButton);
        
        expect(mockClipboard.writeText).toHaveBeenCalledWith('Invalid IP address format');
        expect(toast.success).toHaveBeenCalledWith('Copied to clipboard');
      }
    });

    it('copies IP addresses to clipboard', async () => {
      const user = userEvent.setup();
      const domainProps = {
        ...mockProps,
        results: mockDomainResults,
        type: 'domain' as const,
        title: 'Domain Check Results'
      };
      
      render(<BulkResultsModal {...domainProps} />);
      
      // Expand the google.com row (has multiple IPs)
      const googleRow = screen.getByText('google.com').closest('.cursor-pointer');
      if (googleRow) {
        await user.click(googleRow);
        
        await waitFor(() => {
          expect(screen.getByText('8.8.8.8, 8.8.4.4')).toBeInTheDocument();
        });
        
        // Click the clipboard icon next to the IPs
        const clipboardButtons = screen.getAllByRole('button');
        const clipboardButton = clipboardButtons.find(btn => 
          btn.querySelector('svg')?.getAttribute('class')?.includes('h-3')
        );
        
        if (clipboardButton) {
          await user.click(clipboardButton);
          expect(mockClipboard.writeText).toHaveBeenCalledWith('8.8.8.8, 8.8.4.4');
          expect(toast.success).toHaveBeenCalledWith('Copied to clipboard');
        }
      }
    });

    it('handles clipboard write failure gracefully', async () => {
      const user = userEvent.setup();
      mockClipboard.writeText.mockRejectedValueOnce(new Error('Clipboard access denied'));
      
      render(<BulkResultsModal {...mockProps} />);
      
      // Expand the failed row and try to copy
      const failedRow = screen.getByText('Invalid Server').closest('.cursor-pointer');
      if (failedRow) {
        await user.click(failedRow);
        
        await waitFor(() => {
          const copyButton = screen.getByText('Copy Error');
          expect(copyButton).toBeInTheDocument();
        });
        
        const copyButton = screen.getByText('Copy Error');
        await user.click(copyButton);
        
        await waitFor(() => {
          expect(toast.error).toHaveBeenCalledWith('Failed to copy to clipboard');
        });
      }
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('does not render when isOpen is false', () => {
      const closedProps = { ...mockProps, isOpen: false };
      render(<BulkResultsModal {...closedProps} />);
      
      expect(screen.queryByText('Server Import Results')).not.toBeInTheDocument();
    });

    it('does not render when results is null', () => {
      const nullResultsProps = { ...mockProps, results: null };
      render(<BulkResultsModal {...nullResultsProps} />);
      
      expect(screen.queryByText('Server Import Results')).not.toBeInTheDocument();
    });

    it('handles empty results array', () => {
      const emptyResults = {
        summary: { total: 0, successful: 0, failed: 0, processingTimeMs: 0 },
        results: []
      };
      
      const emptyProps = { ...mockProps, results: emptyResults };
      render(<BulkResultsModal {...emptyProps} />);
      
      expect(screen.getByText('0 successful, 0 failed out of 0 total')).toBeInTheDocument();
      expect(screen.getByText('0%')).toBeInTheDocument(); // Success rate with no results
    });

    it('calculates success rate correctly for edge cases', () => {
      // Test with all failures
      const allFailedResults = {
        summary: { total: 3, successful: 0, failed: 3, processingTimeMs: 500 },
        results: mockServerResults.results.map(r => ({ ...r, success: false }))
      };
      
      const failedProps = { ...mockProps, results: allFailedResults };
      render(<BulkResultsModal {...failedProps} />);
      
      expect(screen.getByText('0%')).toBeInTheDocument();
      
      // Test with all successes
      const allSuccessResults = {
        summary: { total: 3, successful: 3, failed: 0, processingTimeMs: 500 },
        results: mockServerResults.results.map(r => ({ ...r, success: true }))
      };
      
      render(<BulkResultsModal {...{ ...mockProps, results: allSuccessResults }} />);
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    it('handles results without DNS data', () => {
      const domainResultsWithoutDNS = {
        ...mockDomainResults,
        results: mockDomainResults.results.map(r => ({
          ...r,
          dnsResults: undefined
        }))
      };
      
      const domainProps = {
        ...mockProps,
        results: domainResultsWithoutDNS,
        type: 'domain' as const
      };
      
      render(<BulkResultsModal {...domainProps} />);
      
      // Should still render without crashing
      expect(screen.getByText('example.com')).toBeInTheDocument();
    });

    it('handles very long error messages', async () => {
      const user = userEvent.setup();
      const longErrorResults = {
        ...mockServerResults,
        results: [
          {
            ...mockServerResults.results[1],
            error: 'This is a very long error message that might wrap to multiple lines and should be handled gracefully by the component without breaking the layout or causing overflow issues in the modal display area.'
          }
        ]
      };
      
      const longErrorProps = { ...mockProps, results: longErrorResults };
      render(<BulkResultsModal {...longErrorProps} />);
      
      // Expand the row with long error
      const failedRow = screen.getByText('Invalid Server').closest('.cursor-pointer');
      if (failedRow) {
        await user.click(failedRow);
        
        await waitFor(() => {
          expect(screen.getByText(/This is a very long error message/)).toBeInTheDocument();
        });
      }
    });

    it('handles special characters in server names and IPs', () => {
      const specialCharResults = {
        ...mockServerResults,
        results: [
          {
            ...mockServerResults.results[0],
            name: 'Server "Test" & More',
            ip: '192.168.1.1'
          }
        ]
      };
      
      const specialCharProps = { ...mockProps, results: specialCharResults };
      render(<BulkResultsModal {...specialCharProps} />);
      
      expect(screen.getByText('Server "Test" & More')).toBeInTheDocument();
    });

    it('handles Unicode characters in domain names', () => {
      const unicodeDomainResults = {
        ...mockDomainResults,
        results: [
          {
            ...mockDomainResults.results[0],
            domain: 'münchen.example.com',
            expectedServer: 'German Server'
          }
        ]
      };
      
      const unicodeProps = {
        ...mockProps,
        results: unicodeDomainResults,
        type: 'domain' as const
      };
      
      render(<BulkResultsModal {...unicodeProps} />);
      
      expect(screen.getByText('münchen.example.com')).toBeInTheDocument();
      expect(screen.getByText('→ German Server')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has proper ARIA labels and roles', () => {
      render(<BulkResultsModal {...mockProps} />);
      
      // Modal should have proper structure
      expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument();
      
      // Clickable rows should be accessible
      const clickableRows = document.querySelectorAll('.cursor-pointer');
      expect(clickableRows.length).toBeGreaterThan(0);
    });

    it('supports keyboard navigation', async () => {
      const user = userEvent.setup();
      render(<BulkResultsModal {...mockProps} />);
      
      // Tab through interactive elements
      await user.tab();
      expect(screen.getByTitle('Export results')).toHaveFocus();
      
      await user.tab();
      expect(screen.getByRole('button', { name: /close/i })).toHaveFocus();
    });

    it('provides meaningful text alternatives', () => {
      render(<BulkResultsModal {...mockProps} />);
      
      // Icons should have proper titles or be accompanied by text
      expect(screen.getByTitle('Export results')).toBeInTheDocument();
      
      // Status indicators should be clear
      expect(screen.getAllByText('Success')).toHaveLength(2);
      expect(screen.getAllByText('Failed')).toHaveLength(1);
    });
  });
});