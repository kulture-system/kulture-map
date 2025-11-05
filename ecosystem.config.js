module.exports = {
  apps: [
    {
      name: 'kulture-map',
      script: './dist/app.js',
      instances: 1,
      exec_mode: 'fork',
      // Default environment (used when no --env flag is specified)
      // WARNING: This defaults to development. For production, use: npm run pm2:start:prod
      env: {
        NODE_ENV: 'development',
        PORT: process.env.PORT || 4000,
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: process.env.PORT || 4000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: process.env.PORT || 3300,
      },
      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      
      // Auto restart
      watch: false,
      ignore_watch: ['node_modules', 'logs', 'data'],
      max_memory_restart: '1G',
      
      // Restart behavior
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,
      
      // Process management
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
    },
  ],
};

