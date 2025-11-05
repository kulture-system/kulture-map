import fs from 'fs';
import path from 'path';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { pipeline } from 'stream';
import { promisify } from 'util';
import MBTiles from '@mapbox/mbtiles';

const streamPipeline = promisify(pipeline);

interface MBTilesInstance {
  getTile: (z: number, x: number, y: number, callback: (err: Error | null, tile?: Buffer, headers?: any) => void) => void;
}

export class TileService {
  private s3Client: S3Client;
  private region: string;
  private bucket: string;
  private s3Key: string;
  private localPath: string;
  private mbtiles: MBTilesInstance | null = null;
  private initialized: boolean = false;

  constructor() {
    this.region = process.env.AWS_REGION || 'us-east-1';
    this.bucket = process.env.S3_BUCKET || 'your-bucket-name';
    this.s3Key = process.env.S3_KEY || 'africa.mbtiles';
    
    // Use /data directory for container, or local ./data for development
    const dataDir = process.env.MBTILES_DATA_DIR || './data';
    const absoluteDataDir = path.isAbsolute(dataDir) ? dataDir : path.resolve(process.cwd(), dataDir);
    
    if (!fs.existsSync(absoluteDataDir)) {
      fs.mkdirSync(absoluteDataDir, { recursive: true, mode: 0o755 });
    }
    
    // Ensure directory is writable (SQLite needs write access for temp files)
    try {
      fs.accessSync(absoluteDataDir, fs.constants.W_OK);
    } catch (error) {
      console.warn(`⚠️  Warning: Directory ${absoluteDataDir} is not writable. Attempting to fix permissions...`);
      fs.chmodSync(absoluteDataDir, 0o755);
    }
    
    this.localPath = path.join(absoluteDataDir, path.basename(this.s3Key));

    // Create S3 client
    this.s3Client = new S3Client({
      region: this.region,
      credentials: process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: process.env.AWS_ACCESS_KEY_ID,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
          }
        : undefined, // Will use default credentials chain if not provided
    });
  }

  /**
   * Download MBTiles from S3 if it doesn't exist locally
   */
  async ensureMBTiles(): Promise<void> {
    if (fs.existsSync(this.localPath)) {
      console.log(`✅ MBTiles file already exists locally: ${this.localPath}`);
      // Ensure existing file has proper permissions
      try {
        fs.chmodSync(this.localPath, 0o644);
      } catch (error) {
        console.warn(`⚠️  Warning: Could not set permissions on existing file ${this.localPath}`);
      }
      return;
    }

    console.log(`📥 Downloading ${this.s3Key} from S3 bucket ${this.bucket}...`);

    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: this.s3Key,
      });

      const response = await this.s3Client.send(command);

      if (!response.Body) {
        throw new Error('No body in S3 response');
      }

      await streamPipeline(
        response.Body as NodeJS.ReadableStream,
        fs.createWriteStream(this.localPath)
      );

      // Set proper permissions for SQLite (needs read-write access)
      // SQLite creates temporary files even for read operations
      fs.chmodSync(this.localPath, 0o644);
      
      console.log(`✅ MBTiles file downloaded successfully to ${this.localPath}`);
    } catch (error: any) {
      console.error('❌ Failed to download MBTiles from S3:', error.message);
      throw error;
    }
  }

  /**
   * Initialize the MBTiles database
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await this.ensureMBTiles();

    // Ensure file has proper permissions before opening
    try {
      fs.chmodSync(this.localPath, 0o644);
    } catch (error) {
      console.warn(`⚠️  Warning: Could not set permissions on ${this.localPath}`);
    }

    // Use absolute path for MBTiles (required for SQLite)
    const absolutePath = path.isAbsolute(this.localPath) 
      ? this.localPath 
      : path.resolve(process.cwd(), this.localPath);

    return new Promise((resolve, reject) => {
      const mbtilesPath = `mbtiles://${absolutePath}`;
      
      console.log(`📂 Opening MBTiles database: ${absolutePath}`);
      
      new MBTiles(mbtilesPath, (err: Error | null, mbtiles?: MBTilesInstance) => {
        if (err) {
          console.error('❌ Failed to open MBTiles file:', err);
          reject(err);
          return;
        }

        if (!mbtiles) {
          reject(new Error('MBTiles instance is null'));
          return;
        }

        this.mbtiles = mbtiles;
        this.initialized = true;
        console.log(`✅ MBTiles initialized: ${this.localPath}`);
        resolve();
      });
    });
  }

  /**
   * Get a tile from the MBTiles database
   */
  getTile(z: number, x: number, y: number): Promise<{ tile: Buffer; headers: any }> {
    return new Promise((resolve, reject) => {
      if (!this.mbtiles) {
        reject(new Error('MBTiles not initialized'));
        return;
      }

      this.mbtiles.getTile(z, parseInt(x.toString()), parseInt(y.toString()), (err, tile, headers) => {
        if (err) {
          // Check if it's a "tile not found" error (normal for areas outside coverage)
          const errorMessage = err.message?.toLowerCase() || '';
          if (
            errorMessage.includes('tile not found') ||
            errorMessage.includes('tile does not exist') ||
            errorMessage.includes('does not exist')
          ) {
            reject(new Error('Tile does not exist'));
            return;
          }
          // For other errors, reject with the original error
          reject(err);
          return;
        }

        if (!tile) {
          reject(new Error('Tile does not exist'));
          return;
        }

        resolve({ tile, headers: headers || {} });
      });
    });
  }

  /**
   * Check if the service is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get the local path of the MBTiles file
   */
  getLocalPath(): string {
    return this.localPath;
  }
}

