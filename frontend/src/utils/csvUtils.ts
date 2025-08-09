/**
 * CSV utility functions for the DNS Checker application
 */

export interface CSVParseResult<T = any> {
  success: boolean;
  data: T[];
  errors: string[];
  headers: string[];
}

/**
 * Parse CSV content into an array of objects
 */
export function parseCSV<T = any>(
  csvContent: string,
  expectedHeaders?: string[]
): CSVParseResult<T> {
  const lines = csvContent.trim().split('\n');
  const errors: string[] = [];
  
  if (lines.length === 0) {
    return {
      success: false,
      data: [],
      errors: ['CSV file is empty'],
      headers: []
    };
  }

  // Parse headers
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  
  // Validate expected headers if provided
  if (expectedHeaders) {
    const normalizedExpected = expectedHeaders.map(h => h.toLowerCase());
    const missingHeaders = normalizedExpected.filter(h => !headers.includes(h));
    
    if (missingHeaders.length > 0) {
      errors.push(`Missing required headers: ${missingHeaders.join(', ')}`);
    }
  }

  // Parse data rows
  const data: T[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue; // Skip empty lines
    
    const values = line.split(',').map(v => v.trim());
    
    if (values.length !== headers.length) {
      errors.push(`Row ${i}: Expected ${headers.length} columns, got ${values.length}`);
      continue;
    }

    // Create object from headers and values
    const row: any = {};
    headers.forEach((header, index) => {
      row[header] = values[index];
    });
    
    data.push(row as T);
  }

  return {
    success: errors.length === 0,
    data,
    errors,
    headers
  };
}

/**
 * Validate server CSV data
 */
export function validateServerCSV(data: any[]): string[] {
  const errors: string[] = [];
  const seenNames = new Set<string>();
  const seenIPs = new Set<string>();
  
  const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
  
  data.forEach((row, index) => {
    const rowNum = index + 2; // +2 because we skip header and arrays are 0-indexed
    
    // Validate name
    if (!row.name || typeof row.name !== 'string' || !row.name.trim()) {
      errors.push(`Row ${rowNum}: Server name is required`);
    } else if (seenNames.has(row.name.toLowerCase())) {
      errors.push(`Row ${rowNum}: Duplicate server name "${row.name}"`);
    } else {
      seenNames.add(row.name.toLowerCase());
    }
    
    // Validate IP
    if (!row.ip || typeof row.ip !== 'string' || !row.ip.trim()) {
      errors.push(`Row ${rowNum}: IP address is required`);
    } else if (!ipRegex.test(row.ip)) {
      errors.push(`Row ${rowNum}: Invalid IP address format "${row.ip}"`);
    } else if (seenIPs.has(row.ip)) {
      errors.push(`Row ${rowNum}: Duplicate IP address "${row.ip}"`);
    } else {
      // Additional IP validation
      const parts = row.ip.split('.');
      const invalidPart = parts.find(part => {
        const num = parseInt(part, 10);
        return isNaN(num) || num < 0 || num > 255;
      });
      
      if (invalidPart) {
        errors.push(`Row ${rowNum}: IP address "${row.ip}" contains invalid octet "${invalidPart}"`);
      } else {
        seenIPs.add(row.ip);
      }
    }
  });
  
  return errors;
}

/**
 * Validate domain CSV data
 */
export function validateDomainCSV(data: any[], availableServers: string[]): string[] {
  const errors: string[] = [];
  const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]\.[a-zA-Z]{2,}$/;
  const seenDomains = new Set<string>();
  
  data.forEach((row, index) => {
    const rowNum = index + 2; // +2 because we skip header and arrays are 0-indexed
    
    // Validate domain
    if (!row.domain || typeof row.domain !== 'string' || !row.domain.trim()) {
      errors.push(`Row ${rowNum}: Domain is required`);
    } else if (!domainRegex.test(row.domain.trim())) {
      errors.push(`Row ${rowNum}: Invalid domain format "${row.domain}"`);
    } else if (seenDomains.has(row.domain.toLowerCase())) {
      errors.push(`Row ${rowNum}: Duplicate domain "${row.domain}"`);
    } else {
      seenDomains.add(row.domain.toLowerCase());
    }
    
    // Validate expected server
    if (!row.expected_server || typeof row.expected_server !== 'string' || !row.expected_server.trim()) {
      errors.push(`Row ${rowNum}: Expected server is required`);
    } else if (!availableServers.includes(row.expected_server.trim())) {
      errors.push(`Row ${rowNum}: Server "${row.expected_server}" does not exist. Available servers: ${availableServers.join(', ')}`);
    }
  });
  
  return errors;
}

/**
 * Generate sample CSV content
 */
export function generateSampleCSV(data: string[][]): string {
  return data.map(row => 
    row.map(cell => 
      // Quote cells that contain commas or quotes
      cell.includes(',') || cell.includes('"') 
        ? `"${cell.replace(/"/g, '""')}"` 
        : cell
    ).join(',')
  ).join('\n');
}

/**
 * Estimate CSV file processing time based on file size
 */
export function estimateProcessingTime(fileSize: number): string {
  const sizeInKB = fileSize / 1024;
  
  if (sizeInKB < 10) return '< 1 second';
  if (sizeInKB < 100) return '1-2 seconds';
  if (sizeInKB < 1000) return '2-5 seconds';
  return '5+ seconds';
}

/**
 * Format file size for display
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Validate CSV file before upload
 */
export function validateCSVFile(
  file: File,
  maxSizeBytes: number = 5 * 1024 * 1024
): { valid: boolean; error?: string } {
  // Check file type
  if (!file.name.toLowerCase().endsWith('.csv') && !file.type.includes('csv')) {
    return { valid: false, error: 'File must be a CSV file' };
  }
  
  // Check file size
  if (file.size > maxSizeBytes) {
    const maxSizeMB = maxSizeBytes / (1024 * 1024);
    return { valid: false, error: `File size must be less than ${maxSizeMB}MB` };
  }
  
  // Check file is not empty
  if (file.size === 0) {
    return { valid: false, error: 'File cannot be empty' };
  }
  
  return { valid: true };
}