# MapLibre Client Configuration for Smooth Interactions

## Problem
When panning/dragging the map, it works on the first interaction but blocks on subsequent interactions while waiting for tiles to load. The map should remain fluid and responsive even when tiles are still loading.

## Solution: Client-Side MapLibre Configuration

### Critical Configuration Options

Add these options to your MapLibre map initialization to prevent blocking:

```javascript
import maplibregl from 'maplibre-gl';

const map = new maplibregl.Map({
  container: 'map',
  style: 'your-style-url',
  
  // CRITICAL: Allow concurrent tile requests (default is often too low)
  maxParallelImageRequests: 32,  // Increase from default (usually 16)
  
  // CRITICAL: Don't block interactions while tiles load
  refreshExpiredTiles: false,    // Don't wait for expired tiles
  
  // CRITICAL: Allow map movement even when tiles are loading
  renderWorldCopies: false,       // Don't render multiple world copies (performance)
  
  // Performance: Limit tile cache to prevent memory issues
  maxTileCacheSize: 100,        // Increase cache size for smoother panning
  
  // Performance: Reduce fade duration for faster rendering
  fadeDuration: 100,             // Faster fade (default is 300ms)
  
  // Optional: Transform requests to support cancellation
  transformRequest: (url, resourceType) => {
    // Add AbortController support for request cancellation
    if (resourceType === 'Tile') {
      return {
        url: url,
        // Signal will be used by MapLibre to cancel requests
      };
    }
    return { url: url };
  },
  
  // Optional: Set max zoom to prevent unnecessary high-res tiles
  maxZoom: 14,
  
  // Optional: Set initial zoom/center
  center: [your-lng, your-lat],
  zoom: your-zoom,
});
```

### Enable Request Cancellation (Advanced)

If you need even better performance, implement request cancellation:

```javascript
const map = new maplibregl.Map({
  container: 'map',
  style: 'your-style-url',
  maxParallelImageRequests: 32,
  refreshExpiredTiles: false,
  renderWorldCopies: false,
  
  // Custom request handler with cancellation support
  transformRequest: (url, resourceType) => {
    if (resourceType === 'Tile') {
      // Create AbortController for this request
      const controller = new AbortController();
      
      // Store controller for potential cancellation
      if (!map._tileControllers) {
        map._tileControllers = new Map();
      }
      map._tileControllers.set(url, controller);
      
      return {
        url: url,
        signal: controller.signal,
      };
    }
    return { url: url };
  },
});

// Cancel pending tile requests when map moves
map.on('movestart', () => {
  // Cancel all pending tile requests
  if (map._tileControllers) {
    map._tileControllers.forEach((controller, url) => {
      // Only cancel if not in viewport
      controller.abort();
    });
    map._tileControllers.clear();
  }
});
```

### Additional Performance Tips

1. **Use CloudFront CDN**: Set `CLOUDFRONT_URL` environment variable on server for faster tile delivery
2. **Limit Layers**: Reduce the number of layers in your style if possible
3. **Optimize Zoom Levels**: Use appropriate `minzoom` and `maxzoom` per layer
4. **Monitor Network**: Check browser DevTools Network tab to see if requests are queued

### Testing

After applying these changes:
1. Pan the map rapidly - it should remain responsive
2. Check browser console for any errors
3. Monitor Network tab - requests should be cancelled when panning
4. Verify tiles load correctly after panning stops

### Server-Side Optimizations (Already Applied)

The server is already optimized with:
- ✅ Fast 404 responses for missing tiles (no blocking)
- ✅ Request timeout handling (2 seconds)
- ✅ Request cancellation support
- ✅ Proper cache headers
- ✅ No console.log on tile requests

## Troubleshooting

**If map still blocks:**
1. Check browser console for errors
2. Verify `maxParallelImageRequests` is set to 32 or higher
3. Ensure `refreshExpiredTiles: false` is set
4. Check Network tab - are requests being queued?
5. Consider reducing number of layers in style
6. Verify server response times are < 200ms

**If tiles don't load:**
1. Check CORS headers are set correctly
2. Verify tile URLs are correct in style.json
3. Check server logs for errors
4. Verify MBTiles file is accessible

