import { createServer } from 'vite';
import QRCode from 'qrcode';
import { getLanUrls } from './scripts/networkInfo.js';

async function start() {
  console.log('\x1b[36m%s\x1b[0m', '================================================');
  console.log('\x1b[32m%s\x1b[0m', '   Brick Studio AI | Klemmbaustein-Generator    ');
  console.log('\x1b[36m%s\x1b[0m', '================================================');
  console.log('Starte lokalen Server (PC + WLAN für Handy)...');

  const server = await createServer({
    configFile: './vite.config.js',
    root: process.cwd(),
    server: {
      host: true,
      port: 3000,
      open: true
    }
  });

  await server.listen();

  const addr = server.httpServer?.address();
  const port = typeof addr === 'object' && addr && addr.port ? addr.port : 3000;
  const info = getLanUrls(port);

  console.log('\n\x1b[32m%s\x1b[0m', `PC-Link:    http://localhost:${port}`);
  if (info.urls.length > 0) {
    console.log('\x1b[36m%s\x1b[0m', `Handy-Link: ${info.primaryUrl}  (im selben WLAN öffnen)`);
    try {
      const qr = await QRCode.toString(info.primaryUrl, { type: 'terminal', small: true });
      console.log('\nQR-Code mit der Handykamera scannen:\n');
      console.log(qr);
    } catch {
      // Ignore terminal QR rendering issues on unsupported consoles
    }
  }
}

start().catch((err) => {
  console.error('Fehler beim Starten:', err);
  process.exit(1);
});
