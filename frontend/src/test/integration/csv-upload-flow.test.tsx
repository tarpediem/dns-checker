import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rest } from 'msw';
import { setupServer } from 'msw/node';
import { CSVUploadModal } from '../../components/CSVUploadModal';
import { BulkResultsModal } from '../../components/BulkResultsModal';
import { api } from '../../services/api';
import toast from 'react-hot-toast';

// Mock react-hot-toast
jest.mock('react-hot-toast', () => ({
  success: jest.fn(),
  error: jest.fn(),
  loading: jest.fn(() => 'toast-id'),
  dismiss: jest.fn(),
}));

// Mock URL methods
global.URL.createObjectURL = jest.fn(() => 'mock-blob-url');
global.URL.revokeObjectURL = jest.fn();

// Mock document methods for file downloads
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

// MSW server setup
const server = setupServer();

beforeAll(() => server.listen());
afterEach(() => {
  server.resetHandlers();
  jest.clearAllMocks();
});
afterAll(() => server.close());

describe('CSV Upload Integration Flow', () => {
  describe('Server Import Flow', () => {
    const mockServerImportResponse = {
      totalRows: 3,
      successCount: 2,
      errorCount: 1,
      processingTimeMs: 500,
      results: [
        {
          row: 2,
          success: true,
          data: {
            id: 'server-1',
            name: 'Web Server 1',
            ip: '192.168.1.10'
          },
          error: null
        },
        {
          row: 3,
          success: false,
          data: null,
          error: 'Invalid IP address format "999.999.999.999"'
        },
        {
          row: 4,
          success: true,
          data: {
            id: 'server-2',
            name: 'Database Server',
            ip: '192.168.1.20'
          },
          error: null
        }
      ]
    };

    beforeEach(() => {
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res(ctx.status(207), ctx.json(mockServerImportResponse));
        })
      );
    });

    it('completes full server import workflow', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        return response.json();
      });

      // Create a CSV file
      const csvContent = 'name,ip\nWeb Server 1,192.168.1.10\nInvalid Server,999.999.999.999\nDatabase Server,192.168.1.20';
      const csvFile = new File([csvContent], 'servers.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={onClose}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload a CSV file to import servers"
          sampleData={[['name', 'ip'], ['Server 1', '192.168.1.1']]}
          sampleFilename="servers_sample.csv"
        />
      );

      // Simulate file upload
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      
      fireEvent.change(fileInput);

      // Verify file is selected
      await waitFor(() => {
        expect(screen.getByText('servers.csv')).toBeInTheDocument();
      });

      // Click upload button
      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Verify the upload function was called
      await waitFor(() => {
        expect(onUpload).toHaveBeenCalledWith(csvFile);
      });

      // Verify success toast
      expect(toast.success).toHaveBeenCalledWith('File uploaded successfully');
      expect(onClose).toHaveBeenCalled();
    });

    it('handles server import API errors', async () => {
      const user = userEvent.setup();
      
      // Mock API error
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res(ctx.status(400), ctx.json({ error: 'Invalid CSV format' }));
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
      });

      const csvFile = new File(['invalid,csv'], 'invalid.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload a CSV file to import servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="servers_sample.csv"
        />
      );

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Verify error handling
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Upload failed. Please try again.');
      });
    });

    it('displays server import results correctly', () => {
      render(
        <BulkResultsModal
          isOpen={true}
          onClose={jest.fn()}
          results={mockServerImportResponse}
          type="server"
          title="Server Import Results"
        />
      );

      // Verify summary statistics
      expect(screen.getByText('2 successful, 1 failed out of 3 total')).toBeInTheDocument();
      expect(screen.getByText('67%')).toBeInTheDocument(); // Success rate

      // Verify individual results
      expect(screen.getByText('Web Server 1')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.10')).toBeInTheDocument();
      expect(screen.getByText('Database Server')).toBeInTheDocument();
      expect(screen.getByText('192.168.1.20')).toBeInTheDocument();

      // Check status indicators
      expect(screen.getAllByText('Success')).toHaveLength(2);
      expect(screen.getAllByText('Failed')).toHaveLength(1);
    });
  });

  describe('Domain Check Flow', () => {
    const mockDomainCheckResponse = {
      totalRows: 2,
      successCount: 2,
      errorCount: 0,
      processingTimeMs: 1200,
      matchCount: 1,
      mismatchCount: 1,
      dnsErrorCount: 0,
      results: [
        {
          row: 2,
          success: true,
          data: {
            domain: 'example.com',
            server: {
              name: 'Web Server 1',
              ip: '192.168.1.10'
            },
            actualIPs: ['192.168.1.10'],
            matches: true,
            error: null
          },
          error: null
        },
        {
          row: 3,
          success: true,
          data: {
            domain: 'github.com',
            server: {
              name: 'Web Server 1',
              ip: '192.168.1.10'
            },
            actualIPs: ['140.82.114.4'],
            matches: false,
            error: null
          },
          error: null
        }
      ]
    };

    beforeEach(() => {
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/dns/bulk-check`, (req, res, ctx) => {
          return res(ctx.status(207), ctx.json(mockDomainCheckResponse));
        })
      );
    });

    it('completes full domain check workflow', async () => {
      const user = userEvent.setup();
      const onClose = jest.fn();
      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/dns/bulk-check`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        return response.json();
      });

      // Create a CSV file for domain checks
      const csvContent = 'domain,expected_server\nexample.com,Web Server 1\ngithub.com,Web Server 1';
      const csvFile = new File([csvContent], 'domains.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={onClose}
          onUpload={onUpload}
          title="Check Domains"
          description="Upload a CSV file to check domains"
          sampleData={[['domain', 'expected_server'], ['example.com', 'Web Server 1']]}
          sampleFilename="domains_sample.csv"
        />
      );

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      // Verify file is selected
      await waitFor(() => {
        expect(screen.getByText('domains.csv')).toBeInTheDocument();
      });

      // Click upload
      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Verify upload completion
      await waitFor(() => {
        expect(onUpload).toHaveBeenCalledWith(csvFile);
        expect(toast.success).toHaveBeenCalledWith('File uploaded successfully');
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('displays domain check results with DNS details', async () => {
      const user = userEvent.setup();
      
      render(
        <BulkResultsModal
          isOpen={true}
          onClose={jest.fn()}
          results={mockDomainCheckResponse}
          type="domain"
          title="Domain Check Results"
        />
      );

      // Verify summary
      expect(screen.getByText('2 successful, 0 failed out of 2 total')).toBeInTheDocument();
      expect(screen.getByText('100%')).toBeInTheDocument();

      // Verify domain entries
      expect(screen.getByText('example.com')).toBeInTheDocument();
      expect(screen.getByText('→ Web Server 1')).toBeInTheDocument();
      expect(screen.getByText('github.com')).toBeInTheDocument();

      // Expand first domain to see DNS details
      const exampleRow = screen.getByText('example.com').closest('.cursor-pointer');
      if (exampleRow) {
        await user.click(exampleRow);

        await waitFor(() => {
          expect(screen.getByText('DNS Resolution Results')).toBeInTheDocument();
          expect(screen.getByText('Match')).toBeInTheDocument();
          expect(screen.getByText('Expected:')).toBeInTheDocument();
          expect(screen.getByText('192.168.1.10')).toBeInTheDocument();
        });
      }

      // Expand second domain to see mismatch
      const githubRow = screen.getByText('github.com').closest('.cursor-pointer');
      if (githubRow) {
        await user.click(githubRow);

        await waitFor(() => {
          expect(screen.getByText('Mismatch')).toBeInTheDocument();
          expect(screen.getByText('140.82.114.4')).toBeInTheDocument();
        });
      }
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('handles network timeout errors', async () => {
      const user = userEvent.setup();
      
      // Mock network timeout
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res.networkError('Network timeout');
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        try {
          const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
            method: 'POST',
            body: formData
          });
          
          if (!response.ok) throw new Error('Upload failed');
        } catch (error) {
          throw error;
        }
      });

      const csvFile = new File(['name,ip\nServer,192.168.1.1'], 'test.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
        />
      );

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Verify error handling
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Upload failed. Please try again.');
      });
    });

    it('handles large file upload', async () => {
      const user = userEvent.setup();
      
      // Mock successful response for large file
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res(
            ctx.status(207),
            ctx.json({
              totalRows: 1000,
              successCount: 1000,
              errorCount: 0,
              processingTimeMs: 5000,
              results: Array.from({ length: 1000 }, (_, i) => ({
                row: i + 2,
                success: true,
                data: {
                  id: `server-${i}`,
                  name: `Server ${i}`,
                  ip: `192.168.${Math.floor(i/256)}.${i % 256}`
                },
                error: null
              }))
            })
          );
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        return response.json();
      });

      // Create large CSV content
      const headers = 'name,ip\n';
      const rows = Array.from({ length: 1000 }, (_, i) => 
        `Server ${i},192.168.${Math.floor(i/256)}.${i % 256}`
      ).join('\n');
      const csvContent = headers + rows;
      const largeCSVFile = new File([csvContent], 'large.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
          maxFileSize={10} // 10MB limit
        />
      );

      // Upload large file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [largeCSVFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Should handle large file successfully
      await waitFor(() => {
        expect(onUpload).toHaveBeenCalledWith(largeCSVFile);
      }, { timeout: 10000 });
    });

    it('handles malformed API responses', async () => {
      const user = userEvent.setup();
      
      // Mock malformed response
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res(ctx.status(200), ctx.text('Invalid JSON response'));
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        
        try {
          return await response.json();
        } catch (error) {
          throw new Error('Invalid response format');
        }
      });

      const csvFile = new File(['name,ip\nServer,192.168.1.1'], 'test.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
        />
      );

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Should handle malformed response
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Upload failed. Please try again.');
      });
    });

    it('handles concurrent uploads', async () => {
      const user = userEvent.setup();
      
      // Mock delayed responses
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res(
            ctx.delay(1000), // 1 second delay
            ctx.status(207),
            ctx.json({
              totalRows: 1,
              successCount: 1,
              errorCount: 0,
              results: [{
                row: 2,
                success: true,
                data: { id: 'server-1', name: 'Server 1', ip: '192.168.1.1' },
                error: null
              }]
            })
          );
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        return response.json();
      });

      const csvFile1 = new File(['name,ip\nServer 1,192.168.1.1'], 'test1.csv', { type: 'text/csv' });
      const csvFile2 = new File(['name,ip\nServer 2,192.168.1.2'], 'test2.csv', { type: 'text/csv' });

      // Render two upload modals (simulating concurrent uploads)
      const { rerender } = render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
        />
      );

      // Start first upload
      const fileInput1 = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput1, 'files', {
        value: [csvFile1],
        writable: false,
      });
      fireEvent.change(fileInput1);

      const uploadButton1 = screen.getByText('Upload CSV');
      await user.click(uploadButton1);

      // Immediately start second upload (should handle concurrency)
      rerender(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
        />
      );

      const fileInput2 = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput2, 'files', {
        value: [csvFile2],
        writable: false,
      });
      fireEvent.change(fileInput2);

      const uploadButton2 = screen.getByText('Upload CSV');
      await user.click(uploadButton2);

      // Both uploads should complete
      await waitFor(() => {
        expect(onUpload).toHaveBeenCalledTimes(2);
      }, { timeout: 5000 });
    });
  });

  describe('API Integration', () => {
    it('sends correct multipart form data for server import', async () => {
      const user = userEvent.setup();
      let receivedFormData: FormData | null = null;

      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, async (req, res, ctx) => {
          receivedFormData = await req.formData() as any;
          
          return res(
            ctx.status(207),
            ctx.json({
              totalRows: 1,
              successCount: 1,
              errorCount: 0,
              results: [{
                row: 2,
                success: true,
                data: { id: 'server-1', name: 'Test Server', ip: '192.168.1.1' },
                error: null
              }]
            })
          );
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        return response.json();
      });

      const csvFile = new File(['name,ip\nTest Server,192.168.1.1'], 'test.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
        />
      );

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Verify form data was sent correctly
      await waitFor(() => {
        expect(receivedFormData).toBeTruthy();
        expect(receivedFormData?.get('csvFile')).toBeInstanceOf(File);
        expect((receivedFormData?.get('csvFile') as File)?.name).toBe('test.csv');
      });
    });

    it('handles rate limiting responses', async () => {
      const user = userEvent.setup();
      
      server.use(
        rest.post(`${process.env.VITE_API_URL}/api/servers/bulk-import`, (req, res, ctx) => {
          return res(
            ctx.status(429),
            ctx.json({ error: 'Too many requests. Please try again later.' })
          );
        })
      );

      const onUpload = jest.fn(async (file: File) => {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch(`${process.env.VITE_API_URL}/api/servers/bulk-import`, {
          method: 'POST',
          body: formData
        });
        
        if (!response.ok) {
          if (response.status === 429) {
            throw new Error('Rate limited');
          }
          throw new Error('Upload failed');
        }
      });

      const csvFile = new File(['name,ip\nServer,192.168.1.1'], 'test.csv', { type: 'text/csv' });

      render(
        <CSVUploadModal
          isOpen={true}
          onClose={jest.fn()}
          onUpload={onUpload}
          title="Import Servers"
          description="Upload servers"
          sampleData={[['name', 'ip']]}
          sampleFilename="sample.csv"
        />
      );

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [csvFile],
        writable: false,
      });
      fireEvent.change(fileInput);

      const uploadButton = screen.getByText('Upload CSV');
      await user.click(uploadButton);

      // Should handle rate limiting
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Upload failed. Please try again.');
      });
    });
  });
});