# Inzo Map Service

Express application for map tile services with S3 integration and CloudFront caching support.

## Features

- 🗺️ **MBTiles Support**: Serves vector tiles from MBTiles format
- ☁️ **S3 Integration**: Automatically downloads MBTiles from S3 if not available locally
- 🚀 **MapLibre Compatible**: Provides style.json and tile endpoints for MapLibre GL
- ⚡ **CloudFront Ready**: Supports CloudFront caching with proper headers
- 🔄 **Auto-download**: Downloads MBTiles from S3 on first startup

## Setup

1. Install dependencies:
```bash
npm install
```

2. Copy environment variables:
```bash
cp .env.example .env
```

3. Update `.env` with your configuration:
   - AWS credentials (or use default AWS credentials chain)
   - S3 bucket name and key
   - Port (default: 4000)
   - CloudFront URL (optional, for production)

## Development

Run in development mode with hot reload:
```bash
npm run dev
```

The server will:
1. Download MBTiles from S3 if not present locally (saves to `./data/` directory)
2. Initialize the tile server
3. Start serving tiles on the configured port

## Build

Build the TypeScript code:
```bash
npm run build
```

## Production

Start the production server:
```bash
npm run start
```

## API Endpoints

### Health & Info
- `GET /health` - Health check endpoint
- `GET /api` - API information

### Map Tiles
- `GET /style.json` - MapLibre style configuration
- `GET /tiles/:z/:x/:y.pbf` - Vector tile (PBF format)

### Example Usage

**Get style.json:**
```bash
curl http://localhost:4000/style.json
```

**Get a tile:**
```bash
curl http://localhost:4000/tiles/0/0/0.pbf
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `4000` |
| `NODE_ENV` | Environment | `development` |
| `AWS_REGION` | AWS region | `us-east-1` |
| `S3_BUCKET` | S3 bucket name | `your-bucket-name` |
| `S3_KEY` | S3 key/path to MBTiles file | `africa.mbtiles` |
| `AWS_ACCESS_KEY_ID` | AWS access key (optional) | Uses default credentials |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key (optional) | Uses default credentials |
| `CLOUDFRONT_URL` | CloudFront URL for style.json | `http://localhost:PORT` |
| `MBTILES_DATA_DIR` | Local directory for MBTiles | `./data` |
| `CORS_ORIGIN` | CORS allowed origins (comma-separated) | `http://localhost:3000,...` |

## Project Structure

```
src/
  ├── app.ts              # Express app setup
  ├── routes/
  │   ├── index.ts       # Main routes
  │   └── tiles.routes.ts # Tile server routes
  └── services/
      └── tile.service.ts # MBTiles and S3 service
```

## How It Works

1. **Startup**: On server start, the `TileService` checks if the MBTiles file exists locally
2. **S3 Download**: If not found, it downloads the file from S3 to the local `data/` directory
3. **Initialization**: Opens the MBTiles database using `@mapbox/mbtiles`
4. **Tile Serving**: Serves tiles via `/tiles/:z/:x/:y.pbf` endpoint
5. **Style JSON**: Provides MapLibre-compatible style.json with tile URLs

## Docker/Container Usage

### Production Build

Build the Docker image:
```bash
docker build -t inzo-map .
```

Run the container:
```bash
docker run -d \
  -p 4000:4000 \
  -e AWS_REGION=us-west-2 \
  -e S3_BUCKET=inzo-map \
  -e S3_KEY=africa.mbtiles \
  -e AWS_ACCESS_KEY_ID=your-key \
  -e AWS_SECRET_ACCESS_KEY=your-secret \
  -v mbtiles-data:/data \
  --name inzo-map \
  inzo-map
```

Or use docker-compose:
```bash
docker-compose up -d
```

### Development Build

For development with hot reload:
```bash
docker-compose -f docker-compose.dev.yml up
```

### Volume for MBTiles

The container uses `/data` directory (configurable via `MBTILES_DATA_DIR`) to store MBTiles files. Use a named volume or bind mount to persist data:

```bash
# Named volume (recommended)
docker volume create mbtiles-data

# Or bind mount to host directory
docker run -v /path/to/local/data:/data ...
```

### Environment Variables

Set environment variables in `.env` file or pass them via `-e` flag:

```bash
docker run -e S3_BUCKET=my-bucket -e S3_KEY=file.mbtiles ...
```

