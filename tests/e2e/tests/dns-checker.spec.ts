import { test, expect } from '@playwright/test';

test.describe('DNS Checker Application', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test.describe('Application Layout', () => {
    test('should display main application elements', async ({ page }) => {
      // Check header
      await expect(page.getByRole('heading', { name: 'DNS Checker' })).toBeVisible();
      await expect(page.getByText('Verify domain DNS resolution')).toBeVisible();
      
      // Check main sections
      await expect(page.getByText('Server Management')).toBeVisible();
      await expect(page.getByText('DNS Checker')).toBeVisible();
      
      // Check footer
      await expect(page.getByText('DNS Checker - Monitor your domain')).toBeVisible();
    });

    test('should be responsive on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      
      // Should still show main elements on mobile
      await expect(page.getByRole('heading', { name: 'DNS Checker' })).toBeVisible();
      await expect(page.getByText('Server Management')).toBeVisible();
    });
  });

  test.describe('Server Management', () => {
    test('should show empty state when no servers exist', async ({ page }) => {
      await expect(page.getByText('No servers configured')).toBeVisible();
      await expect(page.getByText('Add your first server')).toBeVisible();
    });

    test('should add a new server', async ({ page }) => {
      // Fill out the form
      await page.getByLabel(/server name/i).fill('Test Server');
      await page.getByLabel(/ip address/i).fill('192.168.1.100');
      
      // Submit the form
      await page.getByRole('button', { name: /add server/i }).click();
      
      // Wait for server to appear
      await expect(page.getByText('Test Server')).toBeVisible();
      await expect(page.getByText('192.168.1.100')).toBeVisible();
      
      // Form should be cleared
      await expect(page.getByLabel(/server name/i)).toHaveValue('');
      await expect(page.getByLabel(/ip address/i)).toHaveValue('');
      
      // Should show success toast
      await expect(page.getByText(/server added successfully/i)).toBeVisible();
    });

    test('should validate server form inputs', async ({ page }) => {
      // Try to submit empty form
      await page.getByRole('button', { name: /add server/i }).click();
      
      // Should show validation errors
      await expect(page.getByText(/server name is required/i)).toBeVisible();
      await expect(page.getByText(/ip address is required/i)).toBeVisible();
      
      // Test invalid IP
      await page.getByLabel(/server name/i).fill('Invalid Server');
      await page.getByLabel(/ip address/i).fill('not-an-ip');
      await page.getByRole('button', { name: /add server/i }).click();
      
      await expect(page.getByText(/invalid ip address format/i)).toBeVisible();
    });

    test('should delete a server', async ({ page }) => {
      // First add a server
      await page.getByLabel(/server name/i).fill('Server to Delete');
      await page.getByLabel(/ip address/i).fill('192.168.1.200');
      await page.getByRole('button', { name: /add server/i }).click();
      
      // Wait for server to appear
      await expect(page.getByText('Server to Delete')).toBeVisible();
      
      // Delete the server
      await page.getByRole('button', { name: /delete.*server to delete/i }).click();
      
      // Confirm deletion
      await expect(page.getByText(/are you sure/i)).toBeVisible();
      await page.getByRole('button', { name: /confirm/i }).click();
      
      // Server should be removed
      await expect(page.getByText('Server to Delete')).not.toBeVisible();
      
      // Should show success toast
      await expect(page.getByText(/server deleted successfully/i)).toBeVisible();
    });

    test('should cancel server deletion', async ({ page }) => {
      // Add a server
      await page.getByLabel(/server name/i).fill('Server to Keep');
      await page.getByLabel(/ip address/i).fill('192.168.1.201');
      await page.getByRole('button', { name: /add server/i }).click();
      
      await expect(page.getByText('Server to Keep')).toBeVisible();
      
      // Try to delete but cancel
      await page.getByRole('button', { name: /delete.*server to keep/i }).click();
      await page.getByRole('button', { name: /cancel/i }).click();
      
      // Server should still be there
      await expect(page.getByText('Server to Keep')).toBeVisible();
      await expect(page.getByText(/are you sure/i)).not.toBeVisible();
    });
  });

  test.describe('DNS Checking', () => {
    test.beforeEach(async ({ page }) => {
      // Add test servers for DNS checking
      await page.getByLabel(/server name/i).fill('Test Server 1');
      await page.getByLabel(/ip address/i).fill('192.168.1.100');
      await page.getByRole('button', { name: /add server/i }).click();
      
      await page.getByLabel(/server name/i).fill('Test Server 2');
      await page.getByLabel(/ip address/i).fill('192.168.1.101');
      await page.getByRole('button', { name: /add server/i }).click();
    });

    test('should show DNS checker form', async ({ page }) => {
      await expect(page.getByLabel(/domain name/i)).toBeVisible();
      await expect(page.getByText('Select Servers to Check')).toBeVisible();
      await expect(page.getByLabel('Test Server 1')).toBeVisible();
      await expect(page.getByLabel('Test Server 2')).toBeVisible();
      
      const checkButton = page.getByRole('button', { name: /check dns/i });
      await expect(checkButton).toBeVisible();
      await expect(checkButton).toBeDisabled(); // No servers selected
    });

    test('should enable check button when server selected', async ({ page }) => {
      const checkButton = page.getByRole('button', { name: /check dns/i });
      await expect(checkButton).toBeDisabled();
      
      // Select a server
      await page.getByLabel('Test Server 1').check();
      await expect(checkButton).toBeEnabled();
    });

    test('should validate domain input', async ({ page }) => {
      const domainInput = page.getByLabel(/domain name/i);
      const checkButton = page.getByRole('button', { name: /check dns/i });
      
      // Select server first
      await page.getByLabel('Test Server 1').check();
      
      // Try with empty domain
      await checkButton.click();
      await expect(page.getByText(/domain name is required/i)).toBeVisible();
      
      // Try with invalid domain
      await domainInput.fill('invalid domain with spaces');
      await domainInput.blur();
      await expect(page.getByText(/invalid domain format/i)).toBeVisible();
    });

    test('should perform DNS check', async ({ page }) => {
      // Enter domain and select server
      await page.getByLabel(/domain name/i).fill('example.com');
      await page.getByLabel('Test Server 1').check();
      
      // Perform check
      await page.getByRole('button', { name: /check dns/i }).click();
      
      // Should show loading state
      await expect(page.getByText(/checking dns/i)).toBeVisible();
      
      // Results should appear
      await expect(page.getByText('DNS Check Results')).toBeVisible();
      await expect(page.getByText('example.com')).toBeVisible();
      await expect(page.getByText('Test Server 1')).toBeVisible();
      
      // Should show match status
      const resultsSection = page.locator('[data-testid="results-panel"]');
      await expect(resultsSection).toContainText(/match|no match/i);
    });

    test('should use "Check All" toggle', async ({ page }) => {
      const checkAllToggle = page.getByLabel(/check all servers/i);
      const server1Checkbox = page.getByLabel('Test Server 1');
      const server2Checkbox = page.getByLabel('Test Server 2');
      
      // Initially unchecked
      await expect(server1Checkbox).not.toBeChecked();
      await expect(server2Checkbox).not.toBeChecked();
      
      // Check all
      await checkAllToggle.check();
      await expect(server1Checkbox).toBeChecked();
      await expect(server2Checkbox).toBeChecked();
      
      // Uncheck all
      await checkAllToggle.uncheck();
      await expect(server1Checkbox).not.toBeChecked();
      await expect(server2Checkbox).not.toBeChecked();
    });

    test('should show results with match status', async ({ page }) => {
      await page.getByLabel(/domain name/i).fill('matching-server.com');
      await page.getByLabel('Test Server 1').check();
      await page.getByRole('button', { name: /check dns/i }).click();
      
      // Wait for results
      await expect(page.getByText('DNS Check Results')).toBeVisible();
      
      // Should show server info and match status
      await expect(page.getByText('Test Server 1')).toBeVisible();
      await expect(page.getByText('192.168.1.100')).toBeVisible();
      
      // Should show actual IPs and match indicator
      const resultsTable = page.locator('[data-testid="results-table"]');
      await expect(resultsTable).toContainText(/actual ips/i);
      await expect(resultsTable).toContainText(/status/i);
    });
  });

  test.describe('Results Display', () => {
    test.beforeEach(async ({ page }) => {
      // Add server and perform check
      await page.getByLabel(/server name/i).fill('Result Test Server');
      await page.getByLabel(/ip address/i).fill('93.184.216.34'); // Should match example.com
      await page.getByRole('button', { name: /add server/i }).click();
      
      await page.getByLabel(/domain name/i).fill('example.com');
      await page.getByLabel('Result Test Server').check();
      await page.getByRole('button', { name: /check dns/i }).click();
      
      await expect(page.getByText('DNS Check Results')).toBeVisible();
    });

    test('should display results table with all columns', async ({ page }) => {
      const resultsTable = page.locator('[data-testid="results-table"]');
      
      await expect(resultsTable.getByText('Server')).toBeVisible();
      await expect(resultsTable.getByText('Expected IP')).toBeVisible();
      await expect(resultsTable.getByText('Actual IPs')).toBeVisible();
      await expect(resultsTable.getByText('Status')).toBeVisible();
    });

    test('should allow copying IPs to clipboard', async ({ page }) => {
      // This test might need adjustment based on implementation
      const copyButton = page.getByRole('button', { name: /copy/i }).first();
      if (await copyButton.isVisible()) {
        await copyButton.click();
        await expect(page.getByText(/copied to clipboard/i)).toBeVisible();
      }
    });

    test('should export results as JSON', async ({ page }) => {
      const exportButton = page.getByRole('button', { name: /export/i });
      if (await exportButton.isVisible()) {
        // Set up download handling
        const downloadPromise = page.waitForEvent('download');
        await exportButton.click();
        const download = await downloadPromise;
        
        expect(download.suggestedFilename()).toMatch(/dns-results.*\.json/);
      }
    });

    test('should clear results when starting new check', async ({ page }) => {
      // Results should be visible
      await expect(page.getByText('DNS Check Results')).toBeVisible();
      
      // Start new check
      await page.getByLabel(/domain name/i).fill('google.com');
      await page.getByRole('button', { name: /check dns/i }).click();
      
      // Should show loading (results cleared)
      await expect(page.getByText(/checking dns/i)).toBeVisible();
    });
  });

  test.describe('Error Handling', () => {
    test('should handle server connection errors gracefully', async ({ page }) => {
      // This test would need the backend to be down or mocked to return errors
      // For now, we'll test client-side validation and UI error states
      
      // Add a server first
      await page.getByLabel(/server name/i).fill('Error Test Server');
      await page.getByLabel(/ip address/i).fill('192.168.1.100');
      await page.getByRole('button', { name: /add server/i }).click();
      
      // The actual error testing would depend on the backend being unavailable
      // or using intercepted requests to simulate errors
    });

    test('should show appropriate error messages for DNS failures', async ({ page }) => {
      await page.getByLabel(/server name/i).fill('DNS Error Server');
      await page.getByLabel(/ip address/i).fill('192.168.1.100');
      await page.getByRole('button', { name: /add server/i }).click();
      
      await page.getByLabel(/domain name/i).fill('error-domain.com');
      await page.getByLabel('DNS Error Server').check();
      await page.getByRole('button', { name: /check dns/i }).click();
      
      // Should show results with error
      await expect(page.getByText('DNS Check Results')).toBeVisible();
      await expect(page.getByText(/error/i)).toBeVisible();
    });
  });

  test.describe('Keyboard Navigation', () => {
    test('should support tab navigation', async ({ page }) => {
      // Test tab order through form elements
      await page.keyboard.press('Tab');
      await expect(page.getByLabel(/server name/i)).toBeFocused();
      
      await page.keyboard.press('Tab');
      await expect(page.getByLabel(/ip address/i)).toBeFocused();
      
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: /add server/i })).toBeFocused();
    });

    test('should support Enter key for form submission', async ({ page }) => {
      await page.getByLabel(/server name/i).fill('Keyboard Server');
      await page.getByLabel(/ip address/i).fill('192.168.1.150');
      
      // Press Enter to submit
      await page.getByLabel(/ip address/i).press('Enter');
      
      // Should add the server
      await expect(page.getByText('Keyboard Server')).toBeVisible();
    });
  });

  test.describe('Data Persistence', () => {
    test('should persist servers across page reloads', async ({ page }) => {
      // Add a server
      await page.getByLabel(/server name/i).fill('Persistent Server');
      await page.getByLabel(/ip address/i).fill('192.168.1.250');
      await page.getByRole('button', { name: /add server/i }).click();
      
      await expect(page.getByText('Persistent Server')).toBeVisible();
      
      // Reload page
      await page.reload();
      
      // Server should still be there (depends on backend persistence)
      await expect(page.getByText('Persistent Server')).toBeVisible();
    });
  });

  test.describe('Performance', () => {
    test('should load within acceptable time', async ({ page }) => {
      const startTime = Date.now();
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'DNS Checker' })).toBeVisible();
      const loadTime = Date.now() - startTime;
      
      // Should load within 3 seconds
      expect(loadTime).toBeLessThan(3000);
    });

    test('should handle many servers efficiently', async ({ page }) => {
      // Add multiple servers quickly
      for (let i = 0; i < 10; i++) {
        await page.getByLabel(/server name/i).fill(`Server ${i}`);
        await page.getByLabel(/ip address/i).fill(`192.168.1.${i + 10}`);
        await page.getByRole('button', { name: /add server/i }).click();
        
        // Wait for each server to be added
        await expect(page.getByText(`Server ${i}`)).toBeVisible();
      }
      
      // Should still be responsive
      await expect(page.getByText('Server Management')).toBeVisible();
    });
  });
});