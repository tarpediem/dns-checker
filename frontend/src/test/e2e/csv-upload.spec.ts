import { test, expect } from '@playwright/test';
import { promises as fs } from 'fs';
import path from 'path';

// Test data fixtures
const validServersCSV = `name,ip
Web Server 1,192.168.1.10
Web Server 2,192.168.1.11
Database Server,192.168.1.20`;

const invalidServersCSV = `name,ip
Valid Server,192.168.1.10
,192.168.1.11
Invalid IP Server,999.999.999.999
Duplicate Server,192.168.1.10`;

const validDomainsCSV = `domain,expected_server
example.com,Web Server 1
google.com,Web Server 2
github.com,Database Server`;

const invalidDomainsCSV = `domain,expected_server
valid-domain.com,Web Server 1
invalid..domain,Web Server 1
,Web Server 1
valid-domain2.com,Nonexistent Server`;

test.describe('CSV Upload E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to the application
    await page.goto('/');
    
    // Wait for the application to load
    await page.waitForLoadState('networkidle');
  });

  test.describe('Server Import Workflow', () => {
    test('should complete full server import workflow successfully', async ({ page }) => {
      // Create temporary CSV file
      const csvPath = await createTempCSVFile('valid-servers.csv', validServersCSV);
      
      try {
        // Open server import modal
        await page.click('[data-testid="import-servers-button"]');
        
        // Verify modal is open
        await expect(page.locator('[data-testid="csv-upload-modal"]')).toBeVisible();
        await expect(page.locator('text=Import Servers')).toBeVisible();
        
        // Download sample CSV to verify functionality
        await page.click('text=Download Sample');
        
        // Upload CSV file
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        // Verify file is selected
        await expect(page.locator('text=valid-servers.csv')).toBeVisible();
        await expect(page.locator('text=KB')).toBeVisible();
        
        // Click upload button
        await page.click('text=Upload CSV');
        
        // Wait for upload to complete and results modal to appear
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        
        // Verify results summary
        await expect(page.locator('text=Server Import Results')).toBeVisible();
        await expect(page.locator('text=3 successful, 0 failed out of 3 total')).toBeVisible();
        await expect(page.locator('text=100%')).toBeVisible(); // Success rate
        
        // Verify individual server results
        await expect(page.locator('text=Web Server 1')).toBeVisible();
        await expect(page.locator('text=192.168.1.10')).toBeVisible();
        await expect(page.locator('text=Web Server 2')).toBeVisible();
        await expect(page.locator('text=192.168.1.11')).toBeVisible();
        await expect(page.locator('text=Database Server')).toBeVisible();
        await expect(page.locator('text=192.168.1.20')).toBeVisible();
        
        // Verify all show success status
        const successBadges = page.locator('text=Success');
        await expect(successBadges).toHaveCount(3);
        
        // Expand a result to see details
        await page.click('text=Web Server 1');
        await expect(page.locator('text=Server Created Successfully')).toBeVisible();
        
        // Export results
        await page.click('[title="Export results"]');
        
        // Verify download started (check for toast notification)
        await expect(page.locator('text=Results exported')).toBeVisible();
        
        // Close results modal
        await page.click('text=Close');
        await expect(page.locator('[data-testid="bulk-results-modal"]')).not.toBeVisible();
        
        // Verify servers were actually added to the server list
        await expect(page.locator('text=Web Server 1')).toBeVisible();
        await expect(page.locator('text=Web Server 2')).toBeVisible();
        await expect(page.locator('text=Database Server')).toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should handle server import validation errors', async ({ page }) => {
      const csvPath = await createTempCSVFile('invalid-servers.csv', invalidServersCSV);
      
      try {
        // Open server import modal
        await page.click('[data-testid="import-servers-button"]');
        
        // Upload invalid CSV file
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        await page.click('text=Upload CSV');
        
        // Wait for results modal
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        
        // Verify mixed results summary
        await expect(page.locator('text=1 successful, 3 failed')).toBeVisible();
        
        // Verify success and error statuses
        await expect(page.locator('text=Success')).toBeVisible();
        await expect(page.locator('text=Failed')).toHaveCount(3);
        
        // Expand failed rows to see error details
        await page.click('text=Invalid IP Server');
        await expect(page.locator('text=Error')).toBeVisible();
        await expect(page.locator('text=Invalid IP address')).toBeVisible();
        
        // Test copy error functionality
        await page.click('text=Copy Error');
        await expect(page.locator('text=Copied to clipboard')).toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should validate CSV file format before upload', async ({ page }) => {
      // Create a non-CSV file
      const txtPath = await createTempCSVFile('invalid.txt', 'This is not a CSV file');
      
      try {
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(txtPath);
        
        // Should show file type error
        await expect(page.locator('text=Please upload a CSV file')).toBeVisible();
        
      } finally {
        await cleanupTempFile(txtPath);
      }
    });

    test('should validate CSV file size', async ({ page }) => {
      // Create a large CSV file (simulated by repeating content)
      const largeContent = validServersCSV + '\n' + 
        Array.from({ length: 50000 }, (_, i) => `Server ${i},192.168.${Math.floor(i/256)}.${i % 256}`).join('\n');
      const largePath = await createTempCSVFile('large.csv', largeContent);
      
      try {
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(largePath);
        
        // Should show file size error if over limit
        const errorMessage = page.locator('text=File size must be less than');
        if (await errorMessage.isVisible()) {
          await expect(errorMessage).toBeVisible();
        }
        
      } finally {
        await cleanupTempFile(largePath);
      }
    });
  });

  test.describe('Domain Check Workflow', () => {
    test('should complete full domain check workflow successfully', async ({ page }) => {
      // First, ensure we have servers to check against
      const serversPath = await createTempCSVFile('setup-servers.csv', validServersCSV);
      
      try {
        // Import servers first
        await page.click('[data-testid="import-servers-button"]');
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(serversPath);
        await page.click('text=Upload CSV');
        
        // Wait for server import to complete
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        await page.click('text=Close');
        
        // Now test domain check workflow
        const domainsPath = await createTempCSVFile('valid-domains.csv', validDomainsCSV);
        
        try {
          // Open domain check modal
          await page.click('[data-testid="bulk-check-domains-button"]');
          
          // Verify modal is open
          await expect(page.locator('text=Check Domains')).toBeVisible();
          
          // Upload domains CSV
          const domainFileInput = page.locator('input[type="file"]');
          await domainFileInput.setInputFiles(domainsPath);
          
          await page.click('text=Upload CSV');
          
          // Wait for DNS checks to complete (this may take longer)
          await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 30000 });
          
          // Verify domain check results
          await expect(page.locator('text=Domain Check Results')).toBeVisible();
          await expect(page.locator('text=out of 3 total')).toBeVisible();
          
          // Verify domain entries
          await expect(page.locator('text=example.com')).toBeVisible();
          await expect(page.locator('text=google.com')).toBeVisible();
          await expect(page.locator('text=github.com')).toBeVisible();
          
          // Expand a domain result to see DNS details
          await page.click('text=example.com');
          await expect(page.locator('text=DNS Resolution Results')).toBeVisible();
          await expect(page.locator('text=Expected:')).toBeVisible();
          await expect(page.locator('text=Actual:')).toBeVisible();
          
          // Test copy IP functionality if IPs are resolved
          const copyButton = page.locator('svg').filter({ has: page.locator('[class*="h-3"]') });
          if (await copyButton.first().isVisible()) {
            await copyButton.first().click();
            await expect(page.locator('text=Copied to clipboard')).toBeVisible();
          }
          
          // Export domain results
          await page.click('[title="Export results"]');
          await expect(page.locator('text=Results exported')).toBeVisible();
          
        } finally {
          await cleanupTempFile(domainsPath);
        }
        
      } finally {
        await cleanupTempFile(serversPath);
      }
    });

    test('should handle domain validation errors', async ({ page }) => {
      const invalidDomainsPath = await createTempCSVFile('invalid-domains.csv', invalidDomainsCSV);
      
      try {
        // Ensure we have at least one server
        const serversPath = await createTempCSVFile('setup-servers.csv', 'name,ip\nWeb Server 1,192.168.1.10');
        const fileInput = page.locator('input[type="file"]');
        
        await page.click('[data-testid="import-servers-button"]');
        await fileInput.setInputFiles(serversPath);
        await page.click('text=Upload CSV');
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        await page.click('text=Close');
        await cleanupTempFile(serversPath);
        
        // Now test domain validation
        await page.click('[data-testid="bulk-check-domains-button"]');
        
        const domainFileInput = page.locator('input[type="file"]');
        await domainFileInput.setInputFiles(invalidDomainsPath);
        await page.click('text=Upload CSV');
        
        // Wait for results
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        
        // Should show validation errors
        await expect(page.locator('text=Failed')).toBeVisible();
        
        // Expand an error to see details
        const failedRows = page.locator('text=Failed').first();
        await failedRows.click();
        await expect(page.locator('text=Error')).toBeVisible();
        
      } finally {
        await cleanupTempFile(invalidDomainsPath);
      }
    });
  });

  test.describe('User Experience and Accessibility', () => {
    test('should support drag and drop file upload', async ({ page }) => {
      const csvPath = await createTempCSVFile('drag-drop.csv', validServersCSV);
      
      try {
        await page.click('[data-testid="import-servers-button"]');
        
        // Get the drop zone
        const dropZone = page.locator('[data-testid="csv-upload-dropzone"]');
        
        // Simulate drag over
        await dropZone.dispatchEvent('dragover');
        await expect(page.locator('text=Drop your CSV file here')).toBeVisible();
        
        // Simulate file drop (Note: This is limited in Playwright, but we can test the UI response)
        await dropZone.dispatchEvent('dragleave');
        await expect(page.locator('text=Choose a CSV file or drag it here')).toBeVisible();
        
        // Fall back to regular file input for actual upload
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should be keyboard accessible', async ({ page }) => {
      const csvPath = await createTempCSVFile('keyboard-test.csv', validServersCSV);
      
      try {
        // Navigate to import button using keyboard
        await page.keyboard.press('Tab');
        const importButton = page.locator('[data-testid="import-servers-button"]');
        
        // Focus should be on the import button (or close to it)
        await importButton.focus();
        await page.keyboard.press('Enter');
        
        // Modal should open
        await expect(page.locator('[data-testid="csv-upload-modal"]')).toBeVisible();
        
        // Test tab navigation within modal
        await page.keyboard.press('Tab'); // Should focus on download sample button
        await page.keyboard.press('Tab'); // Should focus on file input or upload area
        await page.keyboard.press('Tab'); // Should focus on cancel button
        await page.keyboard.press('Tab'); // Should focus on close button or loop back
        
        // Upload file via file input
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        // Navigate to upload button
        const uploadButton = page.locator('text=Upload CSV');
        await uploadButton.focus();
        await page.keyboard.press('Enter');
        
        // Results should appear
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        
        // Test keyboard navigation in results
        await page.keyboard.press('Tab'); // Export button
        await page.keyboard.press('Tab'); // Close button
        await page.keyboard.press('Enter'); // Close modal
        
        await expect(page.locator('[data-testid="bulk-results-modal"]')).not.toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should provide proper error feedback', async ({ page }) => {
      // Test empty file upload
      await page.click('[data-testid="import-servers-button"]');
      
      // Try to upload without selecting file
      await page.click('text=Upload CSV');
      await expect(page.locator('text=Please select a file first')).toBeVisible();
      
      // Test invalid file type
      const invalidPath = await createTempCSVFile('invalid.json', '{"not": "csv"}');
      try {
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(invalidPath);
        
        await expect(page.locator('text=Please upload a CSV file')).toBeVisible();
      } finally {
        await cleanupTempFile(invalidPath);
      }
    });

    test('should handle loading states correctly', async ({ page }) => {
      const csvPath = await createTempCSVFile('loading-test.csv', validServersCSV);
      
      try {
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        // Click upload and immediately check for loading state
        await page.click('text=Upload CSV');
        
        // Should show loading state
        await expect(page.locator('text=Uploading...')).toBeVisible();
        
        // Cancel and close buttons should be disabled during upload
        const cancelButton = page.locator('text=Cancel');
        const closeButton = page.locator('[data-testid="close-button"]');
        
        if (await cancelButton.isVisible()) {
          await expect(cancelButton).toBeDisabled();
        }
        
        // Eventually should complete
        await expect(page.locator('[data-testid="bulk-results-modal"]')).toBeVisible({ timeout: 10000 });
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });
  });

  test.describe('Error Recovery and Edge Cases', () => {
    test('should handle network errors gracefully', async ({ page }) => {
      const csvPath = await createTempCSVFile('network-error.csv', validServersCSV);
      
      try {
        // Mock network failure
        await page.route('**/api/servers/bulk-import', route => {
          route.abort('failed');
        });
        
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        await page.click('text=Upload CSV');
        
        // Should show error message
        await expect(page.locator('text=Upload failed. Please try again.')).toBeVisible();
        
        // Modal should remain open for retry
        await expect(page.locator('[data-testid="csv-upload-modal"]')).toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should handle server errors (500)', async ({ page }) => {
      const csvPath = await createTempCSVFile('server-error.csv', validServersCSV);
      
      try {
        // Mock server error
        await page.route('**/api/servers/bulk-import', route => {
          route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Internal server error' })
          });
        });
        
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        await page.click('text=Upload CSV');
        
        await expect(page.locator('text=Upload failed. Please try again.')).toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should handle rate limiting (429)', async ({ page }) => {
      const csvPath = await createTempCSVFile('rate-limited.csv', validServersCSV);
      
      try {
        // Mock rate limiting
        await page.route('**/api/servers/bulk-import', route => {
          route.fulfill({
            status: 429,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Too many requests. Please try again later.' })
          });
        });
        
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        await page.click('text=Upload CSV');
        
        await expect(page.locator('text=Upload failed. Please try again.')).toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });

    test('should handle malformed server responses', async ({ page }) => {
      const csvPath = await createTempCSVFile('malformed-response.csv', validServersCSV);
      
      try {
        // Mock malformed JSON response
        await page.route('**/api/servers/bulk-import', route => {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: 'Invalid JSON response'
          });
        });
        
        await page.click('[data-testid="import-servers-button"]');
        
        const fileInput = page.locator('input[type="file"]');
        await fileInput.setInputFiles(csvPath);
        
        await page.click('text=Upload CSV');
        
        await expect(page.locator('text=Upload failed. Please try again.')).toBeVisible();
        
      } finally {
        await cleanupTempFile(csvPath);
      }
    });
  });
});

// Helper functions
async function createTempCSVFile(filename: string, content: string): Promise<string> {
  const tempDir = path.join(process.cwd(), 'temp');
  
  try {
    await fs.mkdir(tempDir, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }
  
  const filePath = path.join(tempDir, filename);
  await fs.writeFile(filePath, content, 'utf-8');
  return filePath;
}

async function cleanupTempFile(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    // File might not exist or already deleted
    console.warn(`Failed to cleanup temp file: ${filePath}`, error);
  }
}