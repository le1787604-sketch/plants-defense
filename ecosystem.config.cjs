module.exports = {
  apps: [
    {
      name: "pvz-fusion-hub",
      script: "dist/index.cjs",
      instances: "max",          // Use all CPU cores
      exec_mode: "cluster",      // Cluster mode for load balancing
      env_production: {
        NODE_ENV: "production",
        PORT: 5000,
      },
      // Auto-restart on crash
      autorestart: true,
      max_restarts: 10,
      min_uptime: "10s",
      restart_delay: 1000,

      // Memory management
      max_memory_restart: "512M",

      // Logging
      error_file: "logs/pm2-error.log",
      out_file: "logs/pm2-out.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",

      // Graceful shutdown
      kill_timeout: 10000,
      listen_timeout: 5000,
      shutdown_with_message: true,

      // Zero-downtime reload
      wait_ready: true,

      // Watch (dev only)
      watch: false,
    },
  ],
};
