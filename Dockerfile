# Multi-stage build for inzo-map
FROM node:18-alpine AS base

# Install necessary packages for building native modules (sqlite3, etc.)
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    sqlite \
    && ln -sf python3 /usr/bin/python

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Build stage
FROM base AS builder

# Install all dependencies (including dev dependencies for build)
RUN npm install --no-audit --no-fund

# Copy source code
COPY . .

# Build the TypeScript application
RUN npm run build

# Production stage
FROM base AS production

# Install only production dependencies
RUN npm ci --only=production --no-audit --no-fund

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./

# Create data directory for MBTiles files
RUN mkdir -p /data && chmod 777 /data

# Set environment variables
ENV NODE_ENV=production
ENV MBTILES_DATA_DIR=/data

# Expose port
EXPOSE 3300

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://52.39.201.82:3300/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start the application
CMD ["node", "dist/app.js"]

