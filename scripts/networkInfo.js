import os from 'os';

const VIRTUAL_ADAPTER_REGEX = /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|tailscale|zerotier|hamachi|bluetooth|npcap)/i;

function isPrivateLanIPv4(ip) {
  if (ip.startsWith('192.168.')) return 1;
  if (ip.startsWith('10.')) return 2;
  const parts = ip.split('.').map(Number);
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return 3;
  return 4;
}

/**
 * Discovers non-internal LAN IPv4 addresses so smartphones on the same Wi-Fi can connect.
 * @param {number} port
 * @returns {{ port: number, primaryUrl: string, urls: Array<{ name: string, address: string, url: string }> }}
 */
export function getLanUrls(port = 3000) {
  const nets = os.networkInterfaces();
  const physical = [];
  const all = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const net of addrs) {
      const isIPv4 = net.family === 'IPv4' || net.family === 4;
      if (!isIPv4 || net.internal) continue;
      if (net.address.startsWith('169.254.')) continue;

      const entry = {
        name,
        address: net.address,
        url: `http://${net.address}:${port}`,
        priority: isPrivateLanIPv4(net.address)
      };

      all.push(entry);
      if (!VIRTUAL_ADAPTER_REGEX.test(name)) {
        physical.push(entry);
      }
    }
  }

  const chosen = (physical.length > 0 ? physical : all)
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name))
    .map(({ name, address, url }) => ({ name, address, url }));

  const fallbackUrl = `http://localhost:${port}`;
  return {
    port,
    primaryUrl: chosen.length > 0 ? chosen[0].url : fallbackUrl,
    urls: chosen
  };
}
