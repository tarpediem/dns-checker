# Multi-stage build for optimized production image
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package*.json ./

# Install all dependencies (including dev dependencies for building)
RUN npm ci

# Copy source code
COPY src/ ./src/

# Production stage
FROM node:20-alpine AS production

# Install security updates
RUN apk update && apk upgrade && \
    apk add --no-cache dumb-init && \
    rm -rf /var/cache/apk/*

WORKDIR /app

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S backend -u 1001 -G nodejs

# Copy package files
COPY package*.json ./

# Install only production dependencies with optimizations (including multer, csv-parser, joi)
RUN npm ci --only=production --no-audit --no-fund && \
    npm cache clean --force

# Copy built application from builder stage
COPY --from=builder --chown=backend:nodejs /app/src ./src

# Set optimal Node.js flags for production
ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=512 --enable-source-maps"

# Performance optimizations
ENV UV_THREADPOOL_SIZE=4
ENV NODE_NO_WARNINGS=1

# File upload configuration
ENV MAX_FILE_SIZE_SERVERS=5242880
ENV MAX_FILE_SIZE_DOMAINS=2097152
ENV UPLOAD_TIMEOUT=30000
ENV TEMP_UPLOAD_DIR=/tmp/uploads

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "http.get('http://localhost:3001/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Create temporary upload directory and set permissions
RUN mkdir -p /tmp/uploads && \
    chown -R backend:nodejs /app /tmp/uploads

USER backend

EXPOSE 3001

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/index.js"]