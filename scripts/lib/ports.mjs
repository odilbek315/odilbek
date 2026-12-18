import net from 'node:net';

/** Resolves true if `port` can be bound on the given host (or all interfaces when host is omitted). */
function canBind(port, host, ignoreUnsupported = false) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', (err) => resolve(ignoreUnsupported && (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT')));
    server.listen({ port, host, exclusive: true }, () => {
      server.close(() => resolve(true));
    });
  });
}

/** A port is free only if it can be bound on the wildcard address and on both loopbacks. */
export async function isPortFree(port) {
  return (await canBind(port)) && (await canBind(port, '127.0.0.1')) && (await canBind(port, '::1', true));
}

/** Returns the first free port >= start (checked by really binding). */
export async function findFreePort(start, maxAttempts = 100) {
  for (let port = start; port < start + maxAttempts && port <= 65535; port++) {
    if (await isPortFree(port)) return port;
  }
  throw new Error(`No free port found starting at ${start}`);
}
