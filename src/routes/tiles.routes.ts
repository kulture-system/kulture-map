import { Router, Request, Response } from 'express';
import { TileService } from '../services/tile.service';
import { mapStyleLayers } from '../config/map.style';
import { setJsonHeaders, setTileHeaders, setTextHeaders } from '../utils/headers';

export default function createTileRoutes(tileService: TileService): Router {
  const router = Router();

  /**
   * Get MapLibre style.json
   */
  router.get('/style.json', (req: Request, res: Response) => {
    // Determine tile URL: Use CloudFront if set, otherwise use origin server
    let tileBaseUrl: string;
    
    if (process.env.CLOUDFRONT_URL) {
      // Use CloudFront if configured
      tileBaseUrl = process.env.CLOUDFRONT_URL;
      console.log('CLOUDFRONT_URL', tileBaseUrl);
    } else if (process.env.ORIGIN_URL) {
      // Use explicit origin URL if set
      tileBaseUrl = process.env.ORIGIN_URL;
      console.log('ORIGIN_URL', tileBaseUrl);
    } else {
      // Auto-detect from request (origin server)
      // Check X-Forwarded-Proto for HTTPS if behind proxy
      const protocol = req.get('x-forwarded-proto') || req.protocol || 'http';
      const host = req.get('host') || req.get('x-forwarded-host') || `localhost:${process.env.PORT || '4000'}`;
      tileBaseUrl = `${protocol}://${host}`;
    }
    
    const style = {
      version: 8,
      name: 'Basic preview',
      metadata: {
        'openmaptiles:version': '3.x',
      },
      sources: {
        'africa-source': {
          type: 'vector',
          tiles: [`${tileBaseUrl}/tiles/{z}/{x}/{y}.pbf`],
          minzoom: 0,
          maxzoom: 14,
        },
      },
      glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
      layers: mapStyleLayers,
    };

    // Set headers using centralized utility
    setJsonHeaders(res);
    
    res.json(style);
  });

  /**
   * Get tile (PBF format)
   * Route: /tiles/:z/:x/:y.pbf
   */
  router.get('/tiles/:z/:x/:y.pbf', async (req: Request, res: Response) => {
    // Removed console.log to prevent blocking during rapid tile requests when panning
    const { z, x, y } = req.params;

    if (!tileService || !tileService.isInitialized()) {
      setJsonHeaders(res);
      return res.status(503).json({
        error: 'Service Unavailable',
        message: 'Tile service is not initialized',
      });
    }

    // Handle request cancellation (client aborting requests during rapid panning)
    let cancelled = false;
    req.on('close', () => {
      cancelled = true;
    });

    // Reduced timeout for faster failure (2 seconds) - allows faster retry
    const timeout = setTimeout(() => {
      if (!res.headersSent && !cancelled) {
        setTextHeaders(res);
        res.status(504).send('Request timeout');
      }
    }, 2000);

    try {
      const { tile, headers } = await tileService.getTile(
        parseInt(z),
        parseInt(x),
        parseInt(y)
      );

      // Check if request was cancelled
      if (cancelled || res.headersSent) {
        return;
      }

      clearTimeout(timeout);

      // Set headers using centralized utility
      setTileHeaders(res, headers);

      // Send the tile buffer
      res.send(tile);
    } catch (error: any) {
      // Check if request was cancelled
      if (cancelled || res.headersSent) {
        return;
      }

      clearTimeout(timeout);
      // Handle tiles that don't exist (404) - this is normal for areas outside map coverage
      const errorMessage = error.message?.toLowerCase() || '';
      if (
        errorMessage.includes('tile not found') ||
        errorMessage.includes('tile does not exist') ||
        errorMessage.includes('does not exist') ||
        error.code === 'SQLITE_EMPTY' ||
        error.code === 'SQLITE_NOTFOUND'
      ) {
        // Return 404 for missing tiles (no error log, this is expected behavior)
        setTextHeaders(res);
        return res.status(404).send('Tile not found');
      }

      // Log unexpected errors
      console.error('Error serving tile:', error);
      setJsonHeaders(res);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to serve tile',
      });
    }
  });

  return router;
}

