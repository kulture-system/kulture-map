import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import dotenv from 'dotenv';
import 'express-async-errors';
import http from 'http';

// Load environment variables
dotenv.config();

// Import routes and services
import createRoutes from './routes';
import { TileService } from './services/tile.service';

class MapServer {
  private app: Express;
  private httpServer: http.Server | null = null;
  private port: number;
  private tileService: TileService;

  constructor() {
    this.app = express();
    this.port = parseInt(process.env.PORT || '4000', 10);
    this.tileService = new TileService();

    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet());

    // CORS middleware for all origins - centralized header management
    this.app.use(cors({
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      credentials: false,
    }));

    // Compression
    this.app.use(compression());

    // Body parsing
    this.app.use(express.json({ limit: '50mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '50mb' }));

    // Logging
    if (process.env.NODE_ENV !== 'production') {
      this.app.use(morgan('dev'));
    } else {
      this.app.use(morgan('combined'));
    }

    // Trust proxy
    this.app.set('trust proxy', true);
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (req: Request, res: Response) => {
      res.status(200).json({
        status: 'ok',
        service: 'inzo-map',
        timestamp: new Date().toISOString(),
      });
    });

    // Create routes with tileService dependency
    const routes = createRoutes(this.tileService);
    this.app.use('/', routes);

    // 404 handler
    this.app.use((req: Request, res: Response) => {
      res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.path} not found`,
      });
    });
  }

  private setupErrorHandling(): void {
    // Global error handler
    this.app.use((err: any, req: Request, res: Response, next: NextFunction) => {
      console.error('Error:', err);

      const statusCode = err.statusCode || err.status || 500;
      const message = err.message || 'Internal Server Error';

      res.status(statusCode).json({
        error: message,
        ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
      });
    });
  }

  public async start(): Promise<void> {
    try {
      // Initialize tile service before starting server
      console.log('🔄 Initializing tile service...');
      await this.tileService.initialize();
      console.log('✅ Tile service initialized');
    } catch (error: any) {
      console.error('❌ Failed to initialize tile service:', error.message);
      process.exit(1);
    }

    this.httpServer = http.createServer(this.app);

    this.httpServer.listen(this.port, () => {
      console.log(`🚀 Kulture Map server running on port ${this.port}`);
      console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`📄 Style URL: http://52.39.201.82:${this.port}/style.json`);
      console.log(`🗺️  Tiles URL: http://52.39.201.82:${this.port}/tiles/{z}/{x}/{y}.pbf`);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('SIGTERM received, shutting down gracefully...');
      this.shutdown();
    });

    process.on('SIGINT', () => {
      console.log('SIGINT received, shutting down gracefully...');
      this.shutdown();
    });
  }

  private shutdown(): void {
    if (this.httpServer) {
      this.httpServer.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    }
  }

  public getApp(): Express {
    return this.app;
  }

  public getHttpServer(): http.Server | null {
    return this.httpServer;
  }
}

// Initialize and start server
const server = new MapServer();
server.start().catch((error) => {
  console.error('Startup failed:', error);
  process.exit(1);
});

export default server;

