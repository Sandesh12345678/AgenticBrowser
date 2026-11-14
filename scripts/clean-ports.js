const { execSync } = require('child_process');

const ports = [5173, 5000];

for (const port of ports) {
  try {
    const isWindows = process.platform === 'win32';
    if (isWindows) {
      const stdout = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      const lines = stdout.trim().split('\n');
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        // Protocol, LocalAddress, ForeignAddress, State, PID
        if (parts.length >= 5 && parts[3] === 'LISTENING') {
          const pid = parts[4];
          if (pid && pid !== '0' && pid !== process.pid.toString()) {
            console.log(`[Clean Ports] Releasing port ${port} (killing lingering PID ${pid})...`);
            try {
              execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
            } catch {}
          }
        }
      }
    } else {
      execSync(`lsof -ti:${port} | xargs kill -9`, { stdio: 'ignore' });
    }
  } catch {
    // Port is already free, nothing to do
  }
}

console.log('[Clean Ports] Ports 5173 and 5000 are ready.');
