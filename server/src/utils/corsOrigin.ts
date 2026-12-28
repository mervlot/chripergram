import { isIP } from "net";
import { env } from "../config/env";

function isPrivateIPv4(hostname: string): boolean {
  if (isIP(hostname) !== 4) return false;

  const [first, second] = hostname.split(".").map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

// Shared by the REST API and Socket.io. In development devices on the same
// network (including an iPhone using the HTTPS dev proxy) connect from private
// LAN addresses, so local/private origins are allowed outside production.
export function isAllowedOrigin(origin: string | undefined | null): boolean {
  if (!origin) return true;

  try {
    const allowLocalOrigins = !env.isProd || env.isDesktop;
    const allowed = new Set([
      ...env.clientUrls,
      ...(allowLocalOrigins ? env.localNetworkOrigins : []),
    ]);
    const originUrl = new URL(origin);
    const isLocalHost = [
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
      "[::1]",
    ].includes(originUrl.hostname);
    const isTrustedLocalHost = !env.isProd && isLocalHost;
    const isTrustedPrivateHost =
      !env.isProd && isPrivateIPv4(originUrl.hostname);

    return (
      allowed.has(origin) || isTrustedLocalHost || isTrustedPrivateHost
    );
  } catch {
    return false;
  }
}
