// Dimuat hanya di proses Node dalam salinan uji, termasuk pekerja Next dan Vitest.
import { Socket, isIP } from "node:net";

const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0] : args;
  const opts = first[0];
  const host = typeof opts === "object" ? opts.host : first[1];
  // IPC lokal (named pipe) tidak memakai TCP.
  if (opts?.path && !opts.port && !host) return connect.apply(this, args);
  if (!isIP(host) || !["127.0.0.1", "::1"].includes(host)) {
    throw new Error("Uji terisolasi memblokir sambungan Node di luar loopback.");
  }
  return connect.apply(this, args);
};
