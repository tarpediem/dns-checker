# CSV Upload Feature Guide

## Overview

The DNS Checker application now supports bulk operations through CSV file uploads:
- **Server Import**: Bulk import server configurations (name + IP pairs)
- **Domain Bulk Check**: Bulk DNS checking of domains against expected servers

## Features

### 🚀 Key Capabilities
- **Drag & Drop Interface**: Intuitive file upload with drag-and-drop support
- **Sample CSV Generation**: Download template files with correct formatting
- **Real-time Validation**: Client-side validation before upload
- **Detailed Results**: Row-by-row success/failure reporting
- **Progress Tracking**: Upload progress and processing status
- **Export Results**: Download results as CSV for record-keeping

### 📁 File Requirements
- **Format**: CSV files only (`.csv` extension)
- **Size Limit**: Maximum 5MB per file
- **Encoding**: UTF-8 recommended
- **Structure**: First row must contain headers

## Server Import CSV Format

### Required Headers
- `name`: Server name (string, unique)
- `ip`: IP address (IPv4 format)

### Sample CSV
```csv
name,ip
Production Server,192.168.1.10
Staging Server,192.168.1.11
Development Server,192.168.1.12
Load Balancer,10.0.0.100
```

### Validation Rules
- **Name**: Must be unique, non-empty, max 255 characters
- **IP**: Must be valid IPv4 format (e.g., 192.168.1.10)
- **Duplicates**: Neither name nor IP can be duplicated
- **Format**: Each octet must be 0-255

## Domain Bulk Check CSV Format

### Required Headers
- `domain`: Domain name to check
- `expected_server`: Name of expected server (must exist in your server list)

### Sample CSV
```csv
domain,expected_server
example.com,Production Server
api.example.com,Production Server
staging.example.com,Staging Server
test.example.com,Development Server
```

### Validation Rules
- **Domain**: Must be valid domain format (e.g., example.com)
- **Expected Server**: Must match an existing server name exactly
- **Duplicates**: Domain names must be unique within the file

## User Interface

### Server Import
1. **Location**: Server Configurations section
2. **Button**: Green "Import CSV" button in the top-right
3. **Modal**: "Import Servers from CSV" dialog

### Domain Bulk Check
1. **Location**: Domain DNS Checker section
2. **Button**: Purple "Bulk Check CSV" button in the top-right
3. **Modal**: "Bulk DNS Check from CSV" dialog
4. **Requirement**: Must have at least one server configured

## Upload Process

### Step 1: File Selection
- Click "Choose a CSV file or drag it here"
- Or drag and drop CSV file into the upload area
- File validation occurs immediately

### Step 2: Preview & Validation
- File name and size displayed
- Sample CSV format shown with download option
- Error messages for invalid files

### Step 3: Upload
- Click "Upload CSV" button
- Progress indicator shown during upload
- Cannot close modal during upload

### Step 4: Results Review
- Detailed results modal opens automatically
- Summary statistics (total, successful, failed)
- Expandable rows for detailed error information
- Export results option available

## Results Interface

### Summary Statistics
- **Total**: Number of rows processed
- **Successful**: Successfully imported/checked
- **Failed**: Rows with errors
- **Success Rate**: Percentage of successful operations

### Detailed Results
- **Row-by-Row Status**: Success/failure for each row
- **Error Messages**: Specific validation or processing errors
- **Expandable Details**: Click rows to see full error information
- **Copy to Clipboard**: Copy error messages for troubleshooting

### Export Options
- **Download Results**: Export results as CSV
- **Filename Format**: `{type}_bulk_results_{date}.csv`
- **Includes**: All row data, status, and error messages

## Error Handling

### File Validation Errors
```
❌ Please upload a CSV file
❌ File size must be less than 5MB  
❌ File cannot be empty
```

### Server Import Errors
```
❌ Row 2: Server name is required
❌ Row 3: Invalid IP address format "192.168.1.256" 
❌ Row 4: Duplicate server name "Production Server"
❌ Row 5: IP address "10.0.0.300" contains invalid octet "300"
```

### Domain Check Errors
```
❌ Row 2: Domain is required
❌ Row 3: Invalid domain format "invalid..domain"
❌ Row 4: Server "Unknown Server" does not exist
❌ Row 5: Duplicate domain "example.com"
```

## Best Practices

### 📝 File Preparation
1. **Use UTF-8 encoding** to avoid character issues
2. **Validate data offline** before uploading
3. **Remove empty rows** and trailing spaces
4. **Check for duplicates** within your CSV
5. **Test with small files** first

### 🔍 Data Quality
1. **Consistent naming**: Use consistent server naming
2. **IP validation**: Verify IPs are reachable and correct
3. **Domain verification**: Ensure domains are spelled correctly
4. **Backup data**: Keep original CSV files for reference

### 🚀 Performance Tips
1. **Batch size**: Keep files under 1MB for best performance
2. **Network**: Upload during off-peak hours for large files
3. **Browser**: Use modern browsers for best compatibility
4. **Memory**: Close other tabs for large file processing

## Troubleshooting

### Common Issues

**"Please upload a CSV file"**
- Solution: Ensure file has `.csv` extension and CSV MIME type

**"File size must be less than 5MB"**
- Solution: Split large files or remove unnecessary data

**"Server 'X' does not exist"**
- Solution: Check server names match exactly (case-sensitive)

**"Invalid IP address format"**
- Solution: Use IPv4 format (e.g., 192.168.1.10), not hostnames

**"Duplicate server name"**
- Solution: Each server name must be unique within the file

### Browser Compatibility
- **Chrome**: Full support ✅
- **Firefox**: Full support ✅  
- **Safari**: Full support ✅
- **Edge**: Full support ✅
- **IE**: Not supported ❌

### Performance Expectations
| File Size | Processing Time | Recommendations |
|-----------|----------------|-----------------|
| < 10KB    | < 1 second     | Ideal size |
| 10KB-100KB | 1-2 seconds   | Good performance |
| 100KB-1MB  | 2-5 seconds   | Acceptable |
| 1MB-5MB    | 5+ seconds    | Consider splitting |

## API Integration

The frontend integrates with these backend endpoints:

### Server Import
```
POST /api/servers/bulk-import
Content-Type: multipart/form-data
Body: FormData with 'file' field

Response: 207 Multi-Status
{
  "summary": { "total": 10, "successful": 8, "failed": 2 },
  "results": [...] // Detailed row results
}
```

### Domain Bulk Check  
```
POST /api/dns/bulk-check
Content-Type: multipart/form-data
Body: FormData with 'file' field

Response: 207 Multi-Status
{
  "summary": { "total": 5, "successful": 4, "failed": 1 },
  "results": [...] // Detailed check results
}
```

## Component Architecture

### Core Components
- **CSVUploadModal**: Generic CSV upload dialog
- **BulkResultsModal**: Results display and export
- **ServerList**: Enhanced with import button
- **DomainChecker**: Enhanced with bulk check button

### Utilities
- **csvUtils.ts**: CSV parsing and validation functions
- **api.ts**: Extended with bulk operation endpoints

### State Management
- **Local State**: Upload progress and modal visibility
- **Toast Notifications**: Success/error messages
- **Result Storage**: Temporary storage for result display

## Testing

### Component Tests
```bash
npm test CSVUploadModal.test.tsx
npm test BulkResultsModal.test.tsx
```

### Manual Testing Scenarios
1. **Happy Path**: Upload valid CSV files
2. **Error Cases**: Test with invalid formats and data
3. **Large Files**: Test performance with various file sizes
4. **Network Issues**: Test with slow/interrupted connections
5. **Browser Compatibility**: Test across different browsers

## Security Considerations

### File Validation
- File type checking (extension + MIME type)
- File size limits to prevent DoS
- Content sanitization on backend

### Data Privacy
- Files processed in memory only
- No permanent storage of uploaded files
- Results stored temporarily in browser only

### Access Control
- Standard application authentication required
- No additional permissions for CSV features
- Audit logging on backend for bulk operations

## Future Enhancements

### Planned Features
- **Excel Support**: Import from .xlsx files
- **Template Generation**: Dynamic templates based on current servers  
- **Scheduled Imports**: Recurring bulk operations
- **Advanced Validation**: Custom validation rules
- **Batch Processing**: Handle very large files in chunks

### Performance Improvements
- **Streaming Upload**: For large files
- **Background Processing**: Non-blocking uploads
- **Caching**: Cache validation results
- **Compression**: Compress uploads