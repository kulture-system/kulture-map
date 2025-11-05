# Deployment Guide

## Documentation

- **[PM2 and Nginx Setup Guide](./doc/PM2_NGINX_SETUP.md)** - Complete guide for PM2 process management and Nginx reverse proxy configuration

## Running Without Docker

### Prerequisites

1. **Node.js 18+** installed on the host
2. **npm** or **yarn** package manager

### Quick Deploy Steps

1. **Copy files to host:**
```bash
# From your local machine
scp -r kulture-map/ user@52.39.201.82:3300:/

# Or use rsync (better for updates)
rsync -avz --exclude 'node_modules' --exclude 'dist' kulture-map/ user@your-host:/
```

2. **SSH into the host:**
```bash
ssh user@your-host
cd /path/to/kulture-map
```

3. **Install dependencies:**
```bash
npm install
```

4. **Build the application:**
```bash
npm run build
```

5. **Set up environment variables:**
```bash
# Create .env file
cat > .env << EOF
PORT=3300
NODE_ENV=production
AWS_REGION=us-west-2
S3_BUCKET=inzo-map
S3_KEY=africa.mbtiles
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret
CLOUDFRONT_URL=https://your-cloudfront-url.com
MBTILES_DATA_DIR=./data
CORS_ORIGIN=http://localhost:3000,https://www.inzo-africa.com
EOF
```

6. **Run the application:**

**Option A: Direct run (foreground)**
```bash
npm start
```

**Option B: Using PM2 (recommended for production)**

> **⚠️ IMPORTANT: Environment Selection**
> - **Production**: Use `npm run pm2:start:prod` (sets NODE_ENV=production, PORT=3300)
> - **Development**: Use `npm run pm2:start:dev` (sets NODE_ENV=development, PORT=4000)
> - **Default**: `npm run pm2:start` uses **DEVELOPMENT** environment (not recommended for production)

```bash
# Install PM2 globally
npm install -g pm2

# Build the application first
npm run build

# Start the app using ecosystem config
# For PRODUCTION, use:
npm run pm2:start:prod
# Or directly: pm2 start ecosystem.config.js --env production

# For DEVELOPMENT, use:
npm run pm2:start:dev
# Or directly: pm2 start ecosystem.config.js --env development

# NOTE: npm run pm2:start (without env flag) uses DEVELOPMENT by default

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup
```

**PM2 Management Commands:**
```bash
# View logs
npm run pm2:logs
# Or: pm2 logs kulture-map

# Monitor process
npm run pm2:monit
# Or: pm2 monit

# Restart the app
npm run pm2:restart
# Or: pm2 restart kulture-map

# Stop the app
npm run pm2:stop
# Or: pm2 stop kulture-map

# View status
pm2 status

# View detailed info (shows which env is active)
pm2 show kulture-map

# Switch environment (if app is running):
# Stop current instance
npm run pm2:stop

# Start with different environment
npm run pm2:start:prod  # For production
npm run pm2:start:dev   # For development
```

**Option C: Using systemd service**
```bash
# Create systemd service file
sudo nano /etc/systemd/system/kulture-map.service
```

Add this content:
```ini
[Unit]
Description=Inzo Map Tile Server
After=network.target

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/inzo-map
Environment=NODE_ENV=production
ExecStart=/usr/bin/node dist/app.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Then:
```bash
# Reload systemd
sudo systemctl daemon-reload

# Start the service
sudo systemctl start inzo-map

# Enable on boot
sudo systemctl enable inzo-map

# Check status
sudo systemctl status inzo-map

# View logs
sudo journalctl -u inzo-map -f
```

### Updating the Application

When you need to update:

```bash
# Pull latest code (or SCP new files)
# Then rebuild
npm run build

# Restart the service

# If using PM2:
npm run pm2:restart
# Or: pm2 restart kulture-map

# If using systemd:
sudo systemctl restart kulture-map

# If running directly:
# Stop current process (Ctrl+C) and run npm start again
```

### File Structure on Host

```
/path/to/kulture-map/
├── dist/              # Built JavaScript files
├── data/              # MBTiles files (created automatically)
├── node_modules/      # Dependencies
├── src/               # Source TypeScript files
├── package.json
├── tsconfig.json
└── .env              # Environment variables
```

### Important Notes

1. **MBTiles Location**: The app will download MBTiles to `./data/` directory (or `/data/` if `MBTILES_DATA_DIR=/data`). Make sure this directory is writable.

2. **Port**: Make sure port 3300 (or your configured port) is open in your firewall:
```bash
# Ubuntu/Debian
sudo ufw allow 3300/tcp

# CentOS/RHEL
sudo firewall-cmd --add-port=3300/tcp --permanent
sudo firewall-cmd --reload
```

3. **Logs**: 
   - If running directly: logs go to stdout/stderr
   - If using PM2: `npm run pm2:logs` or `pm2 logs kulture-map`
   - If using systemd: `sudo journalctl -u inzo-map -f`

4. **Health Check**: Test the app is running:
```bash
curl http://localhost:3300/health
```

### Troubleshooting

**Port already in use:**
```bash
# Find what's using the port
sudo lsof -i :3300
# Or
sudo netstat -tulpn | grep 3300
```

**Permission issues:**
```bash
# Make sure data directory is writable
mkdir -p data
chmod 755 data
```

**Node.js version:**
```bash
# Check Node version
node --version  # Should be 18+

# Install Node 18+ if needed (using nvm)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 18
nvm use 18
```

## CloudFront CDN Setup

CloudFront is used as a Content Delivery Network (CDN) to cache and serve map tiles from edge locations worldwide, reducing latency and server load.

### Benefits of Using CloudFront

1. **Global Distribution**: Tiles are cached at edge locations closer to users
2. **Reduced Server Load**: Most requests are served from cache, not your origin server
3. **Better Performance**: Lower latency for users worldwide
4. **Cost Efficiency**: Reduces bandwidth costs on your origin server

### Setting Up CloudFront Distribution

#### Step 1: Create CloudFront Distribution

1. **Go to AWS Console** → CloudFront → Create Distribution

2. **Origin Settings:**
   - **Origin Domain**: Your tile server (e.g., `52.39.201.82` or `tiles.yourdomain.com`)
   - **Origin Path**: Leave empty (or `/` if your server is at a subpath)
   - **Origin Protocol Policy**: `HTTP Only` or `HTTPS Only` (recommended)
   - **HTTP Port**: `3300` (or your configured port)
   - **HTTPS Port**: `443` (if using HTTPS)

3. **Default Cache Behavior Settings:**
   - **Viewer Protocol Policy**: `Redirect HTTP to HTTPS` or `HTTPS Only`
   - **Allowed HTTP Methods**: `GET, HEAD, OPTIONS`
   - **Cache Policy**: `CachingOptimized` or create custom:
     - **Cache Key**: Include query strings: `None`
     - **TTL**: 
       - Default: `31536000` (1 year) - tiles are immutable
       - Min: `31536000`
       - Max: `31536000`
   - **Origin Request Policy**: `AllViewer` or `CORS-S3Origin`
   - **Response Headers Policy**: `CORS-With-Preflight` (to allow CORS)

4. **Distribution Settings:**
   - **Price Class**: `Use All Edge Locations` (best performance) or `Use Only North America and Europe` (lower cost)
   - **Alternate Domain Names (CNAMEs)**: Optional - add custom domain like `tiles.yourdomain.com`
   - **SSL Certificate**: If using custom domain, select ACM certificate
   - **Default Root Object**: Leave empty

5. **Create Distribution** and wait for deployment (15-20 minutes)

#### Step 2: Configure Origin Server

Your origin server needs to:
- Accept requests from CloudFront (check `X-Forwarded-For` header)
- Return proper cache headers (already configured in `tiles.routes.ts`)

The server already sets these headers:
```typescript
'Cache-Control': 'public, max-age=31536000, immutable'
```

#### Step 3: Update Environment Variables

After CloudFront distribution is created, update your `.env`:

```bash
# Get your CloudFront domain from AWS Console
# Format: d1234567890.cloudfront.net
CLOUDFRONT_URL=https://d1234567890.cloudfront.net
```

Or if using custom domain:
```bash
CLOUDFRONT_URL=https://tiles.yourdomain.com
```

#### Step 4: Verify CloudFront Integration

1. **Check style.json** includes CloudFront URL:
```bash
curl http://your-server:3300/style.json
```

The response should show:
```json
{
  "sources": {
    "africa-source": {
      "tiles": ["https://d1234567890.cloudfront.net/tiles/{z}/{x}/{y}.pbf"]
    }
  }
}
```

2. **Test tile serving through CloudFront**:
```bash
# Test a tile request
curl -I https://d1234567890.cloudfront.net/tiles/0/0/0.pbf

# Should return 200 OK and cache headers
```

3. **Verify caching is working**:
```bash
# First request (cache miss - goes to origin)
curl -I https://d1234567890.cloudfront.net/tiles/1/0/0.pbf

# Second request (cache hit - served from CloudFront)
curl -I https://d1234567890.cloudfront.net/tiles/1/0/0.pbf
# Should be faster and show X-Cache: Hit from cloudfront header
```

### CloudFront Cache Invalidation

If you need to invalidate cached tiles (rare, since tiles are immutable):

1. **AWS Console**: CloudFront → Your Distribution → Invalidations → Create Invalidation
2. **Invalidation Paths**:
   ```
   /tiles/1/0/0.pbf          # Single tile
   /tiles/1/*                # All tiles at zoom level 1
   /tiles/*                  # All tiles (expensive!)
   ```
3. **AWS CLI**:
   ```bash
   aws cloudfront create-invalidation \
     --distribution-id E1234567890ABC \
     --paths "/tiles/*"
   ```

**Note**: Invalidation can take 15-20 minutes and costs money. Only use when necessary.

### Custom CloudFront Configuration for Tiles

For optimal tile serving, create a custom **Cache Policy**:

1. **CloudFront Console** → Policies → Cache Policies → Create
2. **Settings**:
   - **Name**: `TileServerCachePolicy`
   - **TTL Settings**:
     - Default: `31536000` (1 year)
     - Min: `31536000`
     - Max: `31536000`
   - **Cache Key Settings**:
     - Query strings: `None`
     - Headers: Include only `Origin` (for CORS)
     - Cookies: `None`

3. **Response Headers Policy** (for CORS):
   - **Name**: `TileServerCORS`
   - **CORS Settings**:
     - Access-Control-Allow-Origin: `*` or specific domains
     - Access-Control-Allow-Methods: `GET, HEAD, OPTIONS`
     - Access-Control-Allow-Headers: `*`
     - Access-Control-Max-Age: `86400`

### Security Considerations

1. **Origin Access Control (OAC)**: If you want to restrict direct access to your origin:
   - Create OAC in CloudFront
   - Update origin settings to use OAC
   - Configure origin server to only accept CloudFront requests

2. **WAF Rules**: Add AWS WAF to protect against:
   - DDoS attacks
   - Rate limiting
   - Geographic restrictions

3. **HTTPS Only**: Always use HTTPS for CloudFront distributions

### Monitoring CloudFront

1. **CloudWatch Metrics**:
   - Requests
   - Cache hit ratio (should be high, >90%)
   - Origin requests (should be low)
   - Data transfer

2. **CloudFront Logs**:
   - Enable access logging to S3
   - Analyze request patterns
   - Monitor cache performance

### Cost Optimization

1. **Cache Hit Ratio**: Aim for >90% cache hit ratio
   - Higher cache hit = lower origin requests = lower costs
   
2. **Price Class**: Use `North America and Europe` if most users are in these regions

3. **Compression**: Ensure tiles are gzipped (already configured in the server)

### Troubleshooting CloudFront

**Tiles not loading through CloudFront:**
```bash
# Check origin server is accessible
curl http://your-server:3300/tiles/0/0/0.pbf

# Check CloudFront distribution status
# Should be "Deployed" in AWS Console

# Check CORS headers
curl -I -H "Origin: https://your-frontend.com" \
  https://your-cloudfront-url/tiles/0/0/0.pbf
```

**Cache not working:**
- Verify `Cache-Control` headers are set correctly
- Check CloudFront cache policy settings
- Ensure distribution is fully deployed

**CORS errors:**
- Verify Response Headers Policy includes CORS settings
- Check origin server CORS configuration
- Ensure `Access-Control-Allow-Origin` header is present

