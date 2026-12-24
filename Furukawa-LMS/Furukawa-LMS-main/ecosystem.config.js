module.exports = {
  apps: [
    {
      name: "lms-backend",
      cwd: "./server",
      script: "index.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 3000
      }
    },
    {
      name: "lms-frontend",
      cwd: "./admin",
      script: "./node_modules/vite/bin/vite.js",
      args: "preview --host --port 5174",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: "production",
        VITE_BASE_URL: ""
      }
    },
    {
      name: "lms-video-worker",
      cwd: "./worker",
      script: "video.py",
      interpreter: process.platform === "win32" ? "python" : "python3",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      env: {
        PYTHONUNBUFFERED: "1"
      }
    }
  ]
};
