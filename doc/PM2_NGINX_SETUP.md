# PM2 and Nginx Setup Guide

This guide covers setting up PM2 process manager and Nginx reverse proxy for the Kulture Map tile server in production.

## Table of Contents

1. [PM2 Setup](#pm2-setup)
2. [Nginx Configuration](#nginx-configuration)
3. [SSL/HTTPS Setup](#sslhttps-setup)
4. [Production Deployment](#production-deployment)
5. [Troubleshooting](#troubleshooting)

---

## PM2 Setup

### Installation

```bash
# Install PM2 globally
npm install -g pm2
```

### Configuration

The project includes an `ecosystem.config.js` file with pre-configured settings:

```javascript
{
  name: 'kulture-map',
  script: './dist/app.js',
  instances: 1,
  exec_mode: 'fork',
  // ... see ecosystem.config.js for full config
}
```

### Starting the Application

#### Production Mode
```bash
# Build the application
npm run build

# Start with PM2 in production mode
npm run pm2:start:prod
# Or: pm2 start ecosystem.config.js --env production
```

#### Development Mode (Local)
```bash
npm run build
npm run pm2:start:dev
# Or: pm2 start ecosystem.config.js --env development
```

### PM2 Management Commands

```bash
# View status of all processes
pm2 status

# View detailed information
pm2 show kulture-map

# View logs (real-time)
npm run pm2:logs
# Or: pm2 logs kulture-map

# View logs (last 100 lines)
pm2 logs kulture-map --lines 100

# Monitor resources (CPU, Memory)
npm run pm2:monit
# Or: pm2 monit

# Restart application (zero downtime)
pm2 reload kulture-map

# Restart application (full restart)
npm run pm2:restart
# Or: pm2 restart kulture-map

# Stop application
npm run pm2:stop
# Or: pm2 stop kulture-map

# Delete from PM2
npm run pm2:delete
# Or: pm2 delete kulture-map
```

### After Code Updates

```bash
# 1. Build new code
npm run build

# 2. Restart PM2 (zero downtime)
pm2 reload kulture-map

# Or full restart
pm2 restart kulture-map
```

### Save PM2 Configuration

```bash
# Save current PM2 process list
pm2 save

# Setup PM2 to start on system boot
pm2 startup
# Follow the instructions it provides
```

### PM2 Logs

Logs are automatically saved to:
- `./logs/combined.log` - All logs
- `./logs/out.log` - Standard output
- `./logs/error.log` - Error logs

View logs:
```bash
# Real-time logs
pm2 logs kulture-map

# Last 100 lines
pm2 logs kulture-map --lines 100

# Clear logs
pm2 flush
```

---

## Nginx Configuration

### Overview

Nginx acts as a reverse proxy, forwarding requests from port 80/443 to your Node.js application running on port 3300.

### Current Configuration

Location: `/etc/nginx/sites-enabled/kulture-map`

```nginx
server {
    listen 80;
    server_name map.kulture-africa.com;

    location / {
        proxy_pass http://localhost:3300;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Recommended Production Configuration

**Basic Configuration (Current Setup):**
```nginx
server {
    listen 80;
    server_name map.kulture-africa.com;

    location / {
        proxy_pass http://localhost:3300;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

**Enhanced Production Configuration (Recommended):**
```nginx
server {
    listen 80;
    server_name map.kulture-africa.com;

    # Redirect HTTP to HTTPS (after SSL setup)
    # return 301 https://$server_name$request_uri;

    # Main proxy location
    location / {
        proxy_pass http://localhost:3300;
        proxy_http_version 1.1;
        
        # Essential headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        
        # WebSocket support (if needed)
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_cache_bypass $http_upgrade;
        
        # Timeouts (tiles can be large)
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        # Buffer settings
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
        proxy_busy_buffers_size 8k;
    }

    # Health check endpoint (no logging)
    location /health {
        proxy_pass http://localhost:3300/health;
        access_log off;
    }

    # Tile endpoint optimization (optional)
    location ~* ^/tiles/ {
        proxy_pass http://localhost:3300;
        proxy_http_version 1.1;
        
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Increased timeouts for large tiles
        proxy_connect_timeout 90s;
        proxy_send_timeout 90s;
        proxy_read_timeout 90s;
        
        # Buffer settings for large responses
        proxy_buffering on;
        proxy_buffer_size 8k;
        proxy_buffers 16 8k;
        proxy_busy_buffers_size 16k;
    }
}
```

### Setting Up Nginx Configuration

1. **Create the configuration file:**
```bash
sudo nano /etc/nginx/sites-available/kulture-map
```

2. **Copy the recommended configuration above**

3. **Enable the site:**
```bash
sudo ln -s /etc/nginx/sites-available/kulture-map /etc/nginx/sites-enabled/
```

4. **Test Nginx configuration:**
```bash
sudo nginx -t
```

5. **Reload Nginx:**
```bash
sudo systemctl reload nginx
# Or: sudo service nginx reload
```

### Nginx with Caching (Optional)

Add caching configuration to `/etc/nginx/nginx.conf`:

```nginx
http {
    # ... other settings ...
    
    # Cache zone for tiles
    proxy_cache_path /var/cache/nginx/tiles levels=1:2 keys_zone=tiles_cache:10m max_size=10g 
                     inactive=1y use_temp_path=off;
    
    # ... rest of config ...
}
```

Then update the tile location block:
```nginx
location ~* ^/tiles/ {
    proxy_pass http://localhost:3300;
    
    # Enable caching
    proxy_cache tiles_cache;
    proxy_cache_key "$scheme$request_method$host$request_uri";
    proxy_cache_valid 200 1y;
    proxy_cache_valid 404 1m;
    
    # Headers
    add_header X-Cache-Status $upstream_cache_status;
    
    # ... other proxy settings ...
}
```

---

## SSL/HTTPS Setup

### Using Let's Encrypt (Recommended)

1. **Install Certbot:**
```bash
sudo apt update
sudo apt install certbot python3-certbot-nginx
```

2. **Obtain SSL Certificate:**
```bash
sudo certbot --nginx -d map.kulture-africa.com
```

3. **Certbot will automatically:**
   - Obtain the certificate
   - Update your Nginx configuration
   - Setup automatic renewal

4. **Test auto-renewal:**
```bash
sudo certbot renew --dry-run
```

### Manual SSL Configuration

If you have your own SSL certificates:

```nginx
server {
    listen 443 ssl http2;
    server_name map.kulture-africa.com;

    ssl_certificate /path/to/certificate.crt;
    ssl_certificate_key /path/to/private.key;
    
    # SSL Configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # ... proxy settings same as above ...
}

# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name map.kulture-africa.com;
    return 301 https://$server_name$request_uri;
}
```

---

## Production Deployment

### Complete Deployment Steps

1. **Build the application:**
```bash
cd /path/to/kulture-map
npm install
npm run build
```

2. **Set up environment variables:**
```bash
# Create .env file
nano .env
```

Required variables:
```env
PORT=3300
NODE_ENV=production
AWS_REGION=us-west-2
S3_BUCKET=inzo-map
S3_KEY=africa.mbtiles
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret
CLOUDFRONT_URL=https://d1234567890.cloudfront.net
MBTILES_DATA_DIR=./data
CORS_ORIGIN=https://www.inzo-africa.com
```

3. **Start with PM2:**
```bash
npm run pm2:start:prod
pm2 save
```

4. **Configure Nginx:**
```bash
sudo nano /etc/nginx/sites-available/kulture-map
# Use the recommended configuration above
sudo ln -s /etc/nginx/sites-available/kulture-map /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

5. **Setup SSL (if needed):**
```bash
sudo certbot --nginx -d map.kulture-africa.com
```

6. **Setup PM2 to start on boot:**
```bash
pm2 startup
# Follow the instructions provided
```

### Firewall Configuration

```bash
# Allow HTTP
sudo ufw allow 80/tcp

# Allow HTTPS
sudo ufw allow 443/tcp

# Allow direct access to Node.js (optional, for testing)
sudo ufw allow 3300/tcp

# Check status
sudo ufw status
```

---

## Monitoring and Maintenance

### PM2 Monitoring

```bash
# Real-time monitoring
pm2 monit

# View process info
pm2 show kulture-map

# View logs
pm2 logs kulture-map

# Check memory usage
pm2 list
```

### Nginx Monitoring

```bash
# Check Nginx status
sudo systemctl status nginx

# View Nginx error logs
sudo tail -f /var/log/nginx/error.log

# View access logs
sudo tail -f /var/log/nginx/access.log

# Test configuration
sudo nginx -t
```

### Health Checks

```bash
# Check application health
curl http://localhost:3300/health

# Check through Nginx
curl http://map.kulture-africa.com/health

# Check tile endpoint
curl -I http://map.kulture-africa.com/tiles/4/8/8.pbf
```

---

## Troubleshooting

### PM2 Issues

**Process won't start:**
```bash
# Check logs
pm2 logs kulture-map --err

# Check if port is already in use
sudo lsof -i :3300

# Check process status
pm2 status
```

**Process keeps restarting:**
```bash
# View restart count
pm2 show kulture-map

# Check error logs
pm2 logs kulture-map --err

# Check memory usage
pm2 monit
```

**Reset PM2:**
```bash
pm2 kill
pm2 resurrect
```

### Nginx Issues

**502 Bad Gateway:**
- Check if Node.js app is running: `pm2 status`
- Check if app is listening on correct port: `curl http://localhost:3300/health`
- Check Nginx error logs: `sudo tail -f /var/log/nginx/error.log`

**403 Forbidden:**
- Check file permissions
- Check Nginx user permissions
- Verify server_name matches your domain

**Configuration errors:**
```bash
# Test configuration
sudo nginx -t

# View error details
sudo nginx -T
```

### Common Issues

**Tiles not loading:**
```bash
# Check if tile service is initialized
curl http://localhost:3300/health

# Check tile endpoint directly
curl -I http://localhost:3300/tiles/4/8/8.pbf

# Check Nginx proxy
curl -I http://map.kulture-africa.com/tiles/4/8/8.pbf
```

**High memory usage:**
- Check PM2 memory: `pm2 monit`
- Restart if needed: `pm2 restart kulture-map`
- Check for memory leaks in logs

**Slow response times:**
- Check Nginx caching configuration
- Check CloudFront cache hit ratio
- Monitor PM2 resources: `pm2 monit`

---

## Security Best Practices

1. **Firewall:**
   - Only expose ports 80 and 443
   - Block direct access to port 3300 from internet

2. **Nginx:**
   - Use HTTPS in production
   - Keep Nginx updated
   - Use strong SSL/TLS configuration

3. **PM2:**
   - Run as non-root user
   - Set appropriate file permissions
   - Monitor logs for suspicious activity

4. **Application:**
   - Keep dependencies updated
   - Use environment variables for secrets
   - Don't commit `.env` files

---

## Quick Reference

### Essential Commands

```bash
# PM2
pm2 status                    # View status
pm2 logs kulture-map          # View logs
pm2 restart kulture-map       # Restart
pm2 reload kulture-map        # Zero-downtime restart

# Nginx
sudo nginx -t                 # Test config
sudo systemctl reload nginx   # Reload config
sudo systemctl restart nginx  # Restart Nginx

# Application
npm run build                 # Build
npm run pm2:start:prod        # Start with PM2
curl http://localhost:3300/health  # Health check
```

### File Locations

- PM2 config: `./ecosystem.config.js`
- Nginx config: `/etc/nginx/sites-available/kulture-map`
- Application logs: `./logs/`
- Nginx logs: `/var/log/nginx/`
- Environment: `./.env`

---


For more details, see the main [DEPLOY.md](../DEPLOY.md) file.

---

## Environment Debugging

### Issue: `add-apt-repository` Command Not Found

**Symptoms:**
- Running `sudo add-apt-repository ppa:certbot/certbot` fails with "command not found".

**Cause:**
- The server is running **Debian 12 (Bookworm)**, which:
  1. Does not include `add-apt-repository` by default (it's part of `software-properties-common`).
  2. Does not use Ubuntu PPAs (Personal Package Archives).

**Resolution Steps:**

1. **Verify Operating System:**
   ```bash
   cat /etc/os-release
   # Output confirms Debian GNU/Linux 12 (bookworm)
   ```

2. **Install Missing Utilities:**
   To get `add-apt-repository` (though not needed for Debian repositories, it's good to have):
   ```bash
   sudo apt-get update && sudo apt-get install -y software-properties-common
   ```

3. **Install Certbot from Official Debian Repositories:**
   Instead of adding an external Ubuntu PPA, use the official packages provided by Debian:
   ```bash
   sudo apt-get install -y certbot python3-certbot-nginx
   ```

4. **Verification:**
   ```bash
   certbot --version
   # Should output version number (e.g., certbot 2.1.0)
   ```

5. **Requesting an SSL Certificate:**
   Run the Nginx plugin to automatically configure SSL:
   ```bash
   sudo certbot --nginx -d map.kulture-africa.com
   ```
   - Select `2` to redirect HTTP to HTTPS if prompted.
   - This command modifies `/etc/nginx/sites-available/kulture-map` automatically.

6. **Managing Renewals:**
   Certbot on Debian automatically sets up a systemd timer for renewal.

   **Test auto-renewal:**
   ```bash
   sudo certbot renew --dry-run
   ```

   **Manually renew all certificates:**
   ```bash
   sudo certbot renew
   ```

   **Check the renewal timer status:**
   ```bash
   sudo systemctl status certbot.timer
   ```

