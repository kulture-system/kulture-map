import { Router } from 'express';
import createTileRoutes from './tiles.routes';
import { TileService } from '../services/tile.service';

export default function createRoutes(tileService: TileService): Router {
  const router = Router();

  // API info route
  router.get('/', (req, res) => {
    res.json({
      message: 'Inzo Map API',
      version: '1.0.0',
      endpoints: {
        style: '/style.json',
        tiles: '/tiles/:z/:x/:y.pbf',
      },
    });
  });

  // Tile routes (style.json and tiles)
  router.use('/', createTileRoutes(tileService));

  return router;
}

