import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Client } from "pg";

const run = promisify(execFile);

/**
 * Owns a fresh cluster on a private Unix socket, with TCP disabled.
 * Does not read DATABASE_URL, PGHOST, or any application configuration.
 * Missing PostgreSQL binaries are a failure, never a skipped concurrency check.
 */
export async function localPostgres() {
  // Replit's PostgreSQL module exposes server binaries in the login-shell PATH,
  // but does not necessarily expose pg_config to npm subprocesses.
  const { stdout } = await run("bash", ["-lc", "command -v initdb"]);
  const bin = dirname(stdout.trim());
  const root = await mkdtemp(join(tmpdir(), "minutes-postgres-"));
  const data = join(root, "data");
  const clients: Client[] = [];
  let started = false;
  const close = async () => {
    await Promise.all(clients.map(client => client.end().catch(() => {})));
    if (started) {
      await run(join(bin, "pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"]);
      started = false;
    }
    await rm(root, { recursive: true, force: true });
  };
  try {
    await run(join(bin, "initdb"), ["-D", data, "-U", "minutes_test", "-A", "trust", "--no-locale", "--encoding=UTF8"]);
    await run(join(bin, "pg_ctl"), ["-D", data, "-l", join(root, "postgres.log"),
      "-o", `-k ${root} -c listen_addresses='' -c fsync=off`, "-w", "start"]);
    started = true;
    const connect = async () => {
      const client = new Client({
        host: root, port: 5432, database: "postgres", user: "minutes_test",
        password: "", ssl: false, connectionTimeoutMillis: 5000,
        statement_timeout: 10000, lock_timeout: 8000,
      });
      clients.push(client);
      await client.connect();
      return client;
    };
    return { connect, close };
  } catch (error) {
    await close();
    throw error;
  }
}
