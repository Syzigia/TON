# PDF Processing Sandbox
FROM node:22-alpine

# Install poppler-utils for PDF to image conversion
RUN apk add --no-cache poppler-utils

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --production

# Copy application files (if needed for local development)
# COPY . .

# Create directories for input/output
RUN mkdir -p /work/input /work/output

# Set environment
ENV NODE_ENV=production

# Default command (will be replaced by executor)
CMD ["node", "-e", "console.log('PDF Sandbox ready')"]
