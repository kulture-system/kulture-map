import { Response } from 'express';

/**
 * Centralized header utilities for consistent header setting across the application
 */

/**
 * Set response headers for JSON responses
 */
export function setJsonHeaders(res: Response): void {
  res.setHeader('Content-Type', 'application/json');
}

/**
 * Set response headers for PBF tile responses
 */
export function setTileHeaders(res: Response, mbtilesHeaders?: Record<string, string>): void {
  // Set headers from MBTiles first (includes Content-Encoding, etc.)
  if (mbtilesHeaders) {
    res.set(mbtilesHeaders);
  }
  
  // Override Content-Type to ensure it's correct for PBF tiles
  res.setHeader('Content-Type', 'application/x-protobuf');
  
  // Set cache headers
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
}

/**
 * Set response headers for text/plain responses (e.g., 404 errors)
 */
export function setTextHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/plain');
}

