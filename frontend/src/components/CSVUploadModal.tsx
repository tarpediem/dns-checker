import React, { useState, useCallback, useRef } from 'react';
import { XMarkIcon, DocumentArrowUpIcon, CloudArrowUpIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { CSVUploadFile } from '../types';

interface CSVUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (file: File) => Promise<void>;
  title: string;
  description: string;
  sampleData: string[][];
  sampleFilename: string;
  acceptedFormats?: string;
  maxFileSize?: number; // in MB
}

export const CSVUploadModal: React.FC<CSVUploadModalProps> = ({
  isOpen,
  onClose,
  onUpload,
  title,
  description,
  sampleData,
  sampleFilename,
  acceptedFormats = '.csv',
  maxFileSize = 5
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<CSVUploadFile | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateFile = useCallback((file: File): boolean => {
    // Check file type
    if (!file.name.toLowerCase().endsWith('.csv') && !file.type.includes('csv')) {
      toast.error('Please upload a CSV file');
      return false;
    }

    // Check file size (convert MB to bytes)
    if (file.size > maxFileSize * 1024 * 1024) {
      toast.error(`File size must be less than ${maxFileSize}MB`);
      return false;
    }

    return true;
  }, [maxFileSize]);

  const handleFileSelect = useCallback((file: File) => {
    if (validateFile(file)) {
      setSelectedFile(file as CSVUploadFile);
    }
  }, [validateFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileSelect(files[0]);
    }
  }, [handleFileSelect]);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileSelect(files[0]);
    }
  }, [handleFileSelect]);

  const handleUpload = useCallback(async () => {
    if (!selectedFile) {
      toast.error('Please select a file first');
      return;
    }

    setIsUploading(true);
    try {
      await onUpload(selectedFile);
      toast.success('File uploaded successfully');
      setSelectedFile(null);
      onClose();
    } catch (error) {
      console.error('Upload failed:', error);
      toast.error('Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  }, [selectedFile, onUpload, onClose]);

  const generateSampleCSV = useCallback(() => {
    const csvContent = sampleData.map(row => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sampleFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Sample CSV downloaded');
  }, [sampleData, sampleFilename]);

  const resetForm = useCallback(() => {
    setSelectedFile(null);
    setIsDragOver(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleClose = useCallback(() => {
    if (!isUploading) {
      resetForm();
      onClose();
    }
  }, [isUploading, resetForm, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4">
        {/* Backdrop */}
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          onClick={handleClose}
        />
        
        {/* Modal */}
        <div className="relative bg-slate-800/95 backdrop-blur border border-slate-700 rounded-lg shadow-xl max-w-lg w-full mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-slate-700">
            <div>
              <h3 className="text-lg font-semibold text-white">{title}</h3>
              <p className="text-sm text-slate-400 mt-1">{description}</p>
            </div>
            <button
              onClick={handleClose}
              disabled={isUploading}
              className="text-slate-400 hover:text-white transition-colors disabled:cursor-not-allowed"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-4">
            {/* Sample CSV Download */}
            <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-medium text-white">Sample CSV Format</h4>
                <button
                  onClick={generateSampleCSV}
                  className="text-xs px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
                >
                  Download Sample
                </button>
              </div>
              <div className="bg-slate-800 rounded p-2 font-mono text-xs text-slate-300 overflow-x-auto">
                {sampleData.map((row, idx) => (
                  <div key={idx}>{row.join(',')}</div>
                ))}
              </div>
            </div>

            {/* File Upload Area */}
            <div
              className={`
                relative border-2 border-dashed rounded-lg p-8 transition-all
                ${isDragOver 
                  ? 'border-blue-400 bg-blue-500/10' 
                  : selectedFile 
                    ? 'border-green-400 bg-green-500/10' 
                    : 'border-slate-600 bg-slate-900/30'
                }
                ${!isUploading ? 'cursor-pointer hover:border-slate-500' : 'cursor-not-allowed'}
              `}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isUploading && fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={acceptedFormats}
                onChange={handleFileInputChange}
                className="hidden"
                disabled={isUploading}
              />
              
              <div className="text-center">
                {selectedFile ? (
                  <div className="space-y-2">
                    <DocumentArrowUpIcon className="h-12 w-12 text-green-400 mx-auto" />
                    <div>
                      <p className="text-white font-medium">{selectedFile.name}</p>
                      <p className="text-sm text-slate-400">
                        {(selectedFile.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <CloudArrowUpIcon className="h-12 w-12 text-slate-400 mx-auto" />
                    <div>
                      <p className="text-white font-medium">
                        {isDragOver ? 'Drop your CSV file here' : 'Choose a CSV file or drag it here'}
                      </p>
                      <p className="text-sm text-slate-400">
                        Max file size: {maxFileSize}MB
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* File Info */}
            {selectedFile && (
              <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg border border-slate-600">
                <div className="flex items-center space-x-3">
                  <DocumentArrowUpIcon className="h-5 w-5 text-green-400" />
                  <div>
                    <p className="text-sm text-white font-medium truncate max-w-xs">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    resetForm();
                  }}
                  disabled={isUploading}
                  className="text-slate-400 hover:text-red-400 transition-colors disabled:cursor-not-allowed"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 p-6 border-t border-slate-700">
            <button
              onClick={handleClose}
              disabled={isUploading}
              className="px-4 py-2 text-slate-300 hover:text-white transition-colors disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={handleUpload}
              disabled={!selectedFile || isUploading}
              className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-md font-medium transition-colors"
            >
              <CloudArrowUpIcon className="h-4 w-4 mr-2" />
              {isUploading ? 'Uploading...' : 'Upload CSV'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};