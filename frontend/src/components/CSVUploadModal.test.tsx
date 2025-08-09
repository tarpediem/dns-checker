import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CSVUploadModal } from './CSVUploadModal';
import toast from 'react-hot-toast';

// Mock react-hot-toast
jest.mock('react-hot-toast', () => ({
  success: jest.fn(),
  error: jest.fn(),
}));

// Mock URL.createObjectURL
global.URL.createObjectURL = jest.fn();
global.URL.revokeObjectURL = jest.fn();

// Mock document methods
Object.assign(document, {
  createElement: jest.fn().mockImplementation((tagName) => {
    if (tagName === 'a') {
      return {
        href: '',
        download: '',
        click: jest.fn(),
        style: {},
      };
    }
    return {};
  }),
});

const mockProps = {
  isOpen: true,
  onClose: jest.fn(),
  onUpload: jest.fn(),
  title: 'Test Upload',
  description: 'Test description',
  sampleData: [
    ['name', 'ip'],
    ['Server 1', '192.168.1.1'],
    ['Server 2', '192.168.1.2'],
  ],
  sampleFilename: 'test_sample.csv',
  acceptedFormats: '.csv',
  maxFileSize: 5,
};

describe('CSVUploadModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders correctly when open', () => {
    render(<CSVUploadModal {...mockProps} />);
    
    expect(screen.getByText('Test Upload')).toBeInTheDocument();
    expect(screen.getByText('Test description')).toBeInTheDocument();
    expect(screen.getByText('Sample CSV Format')).toBeInTheDocument();
    expect(screen.getByText('Choose a CSV file or drag it here')).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(<CSVUploadModal {...mockProps} isOpen={false} />);
    
    expect(screen.queryByText('Test Upload')).not.toBeInTheDocument();
  });

  it('generates and downloads sample CSV', async () => {
    const user = userEvent.setup();
    render(<CSVUploadModal {...mockProps} />);
    
    const downloadButton = screen.getByText('Download Sample');
    await user.click(downloadButton);
    
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(toast.success).toHaveBeenCalledWith('Sample CSV downloaded');
  });

  it('handles file selection via input', async () => {
    const user = userEvent.setup();
    const file = new File(['name,ip\nServer1,192.168.1.1'], 'test.csv', { type: 'text/csv' });
    
    render(<CSVUploadModal {...mockProps} />);
    
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    // Simulate file selection
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [file],
      writable: false,
    });
    
    fireEvent.change(hiddenInput);
    
    expect(screen.getByText('test.csv')).toBeInTheDocument();
    expect(screen.getByText(/KB/)).toBeInTheDocument();
  });

  it('validates file type', async () => {
    const user = userEvent.setup();
    const invalidFile = new File(['content'], 'test.txt', { type: 'text/plain' });
    
    render(<CSVUploadModal {...mockProps} />);
    
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [invalidFile],
      writable: false,
    });
    
    fireEvent.change(hiddenInput);
    
    expect(toast.error).toHaveBeenCalledWith('Please upload a CSV file');
  });

  it('validates file size', async () => {
    const user = userEvent.setup();
    const largeFile = new File(['x'.repeat(6 * 1024 * 1024)], 'large.csv', { type: 'text/csv' });
    
    render(<CSVUploadModal {...mockProps} />);
    
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [largeFile],
      writable: false,
    });
    
    fireEvent.change(hiddenInput);
    
    expect(toast.error).toHaveBeenCalledWith('File size must be less than 5MB');
  });

  it('handles drag and drop', async () => {
    const file = new File(['name,ip\nServer1,192.168.1.1'], 'test.csv', { type: 'text/csv' });
    
    render(<CSVUploadModal {...mockProps} />);
    
    const dropZone = screen.getByRole('button', { name: /choose a csv file/i });
    
    // Simulate drag over
    fireEvent.dragOver(dropZone);
    expect(screen.getByText('Drop your CSV file here')).toBeInTheDocument();
    
    // Simulate drag leave
    fireEvent.dragLeave(dropZone);
    expect(screen.getByText('Choose a CSV file or drag it here')).toBeInTheDocument();
    
    // Simulate drop
    fireEvent.drop(dropZone, {
      dataTransfer: {
        files: [file],
      },
    });
    
    expect(screen.getByText('test.csv')).toBeInTheDocument();
  });

  it('uploads file successfully', async () => {
    const user = userEvent.setup();
    const file = new File(['name,ip\nServer1,192.168.1.1'], 'test.csv', { type: 'text/csv' });
    mockProps.onUpload.mockResolvedValue(undefined);
    
    render(<CSVUploadModal {...mockProps} />);
    
    // Select file
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [file],
      writable: false,
    });
    fireEvent.change(hiddenInput);
    
    // Upload file
    const uploadButton = screen.getByText('Upload CSV');
    await user.click(uploadButton);
    
    await waitFor(() => {
      expect(mockProps.onUpload).toHaveBeenCalledWith(file);
      expect(toast.success).toHaveBeenCalledWith('File uploaded successfully');
      expect(mockProps.onClose).toHaveBeenCalled();
    });
  });

  it('handles upload error', async () => {
    const user = userEvent.setup();
    const file = new File(['name,ip\nServer1,192.168.1.1'], 'test.csv', { type: 'text/csv' });
    mockProps.onUpload.mockRejectedValue(new Error('Upload failed'));
    
    render(<CSVUploadModal {...mockProps} />);
    
    // Select file
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [file],
      writable: false,
    });
    fireEvent.change(hiddenInput);
    
    // Upload file
    const uploadButton = screen.getByText('Upload CSV');
    await user.click(uploadButton);
    
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Upload failed. Please try again.');
    });
  });

  it('removes selected file', async () => {
    const user = userEvent.setup();
    const file = new File(['name,ip\nServer1,192.168.1.1'], 'test.csv', { type: 'text/csv' });
    
    render(<CSVUploadModal {...mockProps} />);
    
    // Select file
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [file],
      writable: false,
    });
    fireEvent.change(hiddenInput);
    
    expect(screen.getByText('test.csv')).toBeInTheDocument();
    
    // Remove file
    const removeButton = screen.getAllByRole('button').find(btn => 
      btn.querySelector('svg')?.getAttribute('data-testid') === 'x-mark-icon'
    );
    
    if (removeButton) {
      await user.click(removeButton);
      expect(screen.queryByText('test.csv')).not.toBeInTheDocument();
    }
  });

  it('closes modal on cancel', async () => {
    const user = userEvent.setup();
    render(<CSVUploadModal {...mockProps} />);
    
    const cancelButton = screen.getByText('Cancel');
    await user.click(cancelButton);
    
    expect(mockProps.onClose).toHaveBeenCalled();
  });

  it('prevents closing during upload', async () => {
    const user = userEvent.setup();
    const file = new File(['name,ip\nServer1,192.168.1.1'], 'test.csv', { type: 'text/csv' });
    
    // Mock a slow upload
    mockProps.onUpload.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 1000)));
    
    render(<CSVUploadModal {...mockProps} />);
    
    // Select and start uploading file
    const fileInput = screen.getByRole('button', { name: /choose a csv file/i });
    await user.click(fileInput);
    
    const hiddenInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(hiddenInput, 'files', {
      value: [file],
      writable: false,
    });
    fireEvent.change(hiddenInput);
    
    const uploadButton = screen.getByText('Upload CSV');
    await user.click(uploadButton);
    
    // Try to close during upload
    const cancelButton = screen.getByText('Cancel');
    expect(cancelButton).toBeDisabled();
  });
});