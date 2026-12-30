// Preload in Node workers too. An unexpected request must fail the check even
// when the application catches the exception (e.g. best-effort analytics).
const { Socket } = process.getBuiltinModule('node:net');
const connect = Socket.prototype.connect;

function blocked() {
  process.exitCode = 1;
  throw new Error('Unexpected network access in offline verification');
}

globalThis.fetch = blocked;
Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof options === 'object' ? options.host : args[1];
  // Next.js uses pipes and loopback sockets between build workers.
  if (options?.path || ['localhost', '127.0.0.1', '::1'].includes(host)) {
    return connect.apply(this, args);
  }
  return blocked();
};
