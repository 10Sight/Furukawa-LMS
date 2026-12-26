const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

function resolvePython() {
  if (process.env.PYTHON_PATH && fs.existsSync(process.env.PYTHON_PATH)) {
    return process.env.PYTHON_PATH;
  }

  const isWin = process.platform === "win32";

  // 1. Prefer a local virtualenv if present
  const venvCandidates = isWin
    ? [
        path.join(__dirname, "worker", ".venv", "Scripts", "python.exe"),
        path.join(__dirname, "worker", "venv", "Scripts", "python.exe"),
        path.join(__dirname, ".venv", "Scripts", "python.exe"),
        path.join(__dirname, "venv", "Scripts", "python.exe")
      ]
    : [
        path.join(__dirname, "worker", ".venv", "bin", "python"),
        path.join(__dirname, "worker", "venv", "bin", "python"),
        path.join(__dirname, ".venv", "bin", "python"),
        path.join(__dirname, "venv", "bin", "python")
      ];

  for (const candidate of venvCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  // 2. Resolve real executable path via python / py launcher
  const commands = isWin ? ["python", "py", "python3"] : ["python3", "python"];
  for (const cmd of commands) {
    try {
      const out = execFileSync(cmd, ["-c", "import sys; print(sys.executable)"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 3000
      }).trim();
      if (out && fs.existsSync(out) && !out.toLowerCase().includes("windowsapps")) {
        return out;
      }
    } catch (_) {
      // Try next candidate
    }
  }

  // 3. Scan common Windows Python install directories when not in PATH
  if (isWin) {
    const searchRoots = [
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Programs", "Python") : null,
      "C:\\",
      process.env.ProgramFiles || "C:\\Program Files"
    ].filter(Boolean);

    for (const root of searchRoots) {
      try {
        const dirs = fs
          .readdirSync(root, { withFileTypes: true })
          .filter((d) => d.isDirectory() && /^Python\d+/i.test(d.name))
          .map((d) => d.name)
          .sort((a, b) => parseInt(b.replace(/\D/g, ""), 10) - parseInt(a.replace(/\D/g, ""), 10));
        for (const dir of dirs) {
          const exe = path.join(root, dir, "python.exe");
          if (fs.existsSync(exe)) return exe;
        }
      } catch (_) {
        // Ignore unreadable directories
      }
    }
  }

  return isWin ? "python" : "python3";
}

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
      interpreter: resolvePython(),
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
