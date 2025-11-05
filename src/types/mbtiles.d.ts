declare module '@mapbox/mbtiles' {
  interface MBTilesInstance {
    getTile: (
      z: number,
      x: number,
      y: number,
      callback: (err: Error | null, tile?: Buffer, headers?: Record<string, string>) => void
    ) => void;
    getInfo: (callback: (err: Error | null, info?: any) => void) => void;
    close: (callback?: (err?: Error) => void) => void;
  }

  interface MBTilesConstructor {
    new (
      path: string,
      callback: (err: Error | null, mbtiles?: MBTilesInstance) => void
    ): void;
  }

  const MBTiles: MBTilesConstructor;
  export = MBTiles;
}

