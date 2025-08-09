import logger from '../utils/logger.js';

export const errorHandler = (error, req, res, next) => {
  logger.error('Unhandled error:', error);

  // DNS-specific errors
  if (error.code === 'ENOTFOUND') {
    return res.status(404).json({
      success: false,
      error: 'Domain not found',
      message: 'The specified domain could not be resolved'
    });
  }

  if (error.code === 'ESERVFAIL') {
    return res.status(502).json({
      success: false,
      error: 'DNS server failure',
      message: 'DNS server encountered an error'
    });
  }

  if (error.code === 'ETIMEOUT') {
    return res.status(504).json({
      success: false,
      error: 'DNS timeout',
      message: 'DNS resolution timed out'
    });
  }

  // Validation errors
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: 'Validation error',
      details: error.details
    });
  }

  // Default error response
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'An unexpected error occurred'
  });
};

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
    message: `Cannot ${req.method} ${req.path}`
  });
};