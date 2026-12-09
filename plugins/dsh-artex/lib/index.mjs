// dsh-artex — HOST half. Mounts the ARTEX-CC penetration-testing MCP server
// through @deepseek-ai/dsh-mcp-client so the model sees the ARTEX tool catalog
// as mcp__artex__<name> native tools (graph_overview, insert_assets,
// report_finding, generate_report, traffic_search, ...).
//
// ARTEX-CC is a prebuilt darwin-arm64 binary at /Users/admin/.dsh/artex-cc/bin/
// artex-cc (no vendored runtime, unlike dsh-rea). This Host half resolves that
// binary and delegates transport, discovery, tool registration and reconnect to
// the official MCP client bridge.
//
// Security note: the PostgreSQL password lives in <dataDir>/pgpass and is read
// at launch time only — it is never written into cordis.patch.yml, so it never
// appears in dump-config output or in argv of any long-lived process. The
// connection string is passed to artex-cc via the ARTEX_PG environment variable
// (not argv) for the same reason.
//
// Toggle: honours ~/.dsh/desktop-settings.json -> plugins.dsh-artex.enabled
// (default true). Flip it in Settings; restart the backend to apply, as with
// every other plugin.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

import * as mcpClient from '@deepseek-ai/dsh-mcp-client'

export const name = 'dsh-artex'
export const inject = ['tools']

const SERVER_NAME = 'artex'

// ARTEX data directory. Override with ARTEX_HOME; default mirrors the documented
// install layout. artex-cc serve uses this as its -data root.
function dataDir() {
  return process.env.ARTEx_HOME
    ? process.env.ARTEx_HOME
    : join(homedir(), '.dsh', 'artex-cc')
}

// Binary path. ARTEX_HOME-aware so a relocated install still resolves.
function binaryPath(dir) {
  return process.env.ARTEX_BIN || join(dir, 'bin', 'artex-cc')
}

// Assemble postgres://... from <dataDir>/pgpass (single-line hex secret) without
// ever embedding the secret in static config. Returns null when unconfigured so
// the caller can degrade gracefully instead of mounting a broken server.
function pgConnectionString(dir) {
  if (process.env.ARTEX_PG) return process.env.ARTEX_PG
  const pgpass = join(dir, 'pgpass')
  if (!existsSync(pgpass)) return null
  const secret = readFileSync(pgpass, 'utf8').trim().split(/\r?\n/)[0]?.trim()
  if (!secret) return null
  return `postgres://ccartex:${secret}@127.0.0.1:15432/ccartex?sslmode=disable`
}

// Recording proxy address. artex-cc serve binds this in-process; traffic_*
// tools are only registered when a proxy is configured. Loopback default avoids
// non-loopback auth requirements (ARTEX_PROXY_AUTH).
function proxyAddress() {
  return process.env.ARTEX_PROXY_ADDR || '127.0.0.1:18789'
}

export function apply(ctx) {
  const dir = dataDir()
  const bin = binaryPath(dir)
  const pg = pgConnectionString(dir)

  if (!existsSync(bin)) {
    ctx.logger?.warn?.(
      `[dsh-artex] artex-cc binary not found at ${bin}; set ARTEX_HOME or install ARTEX-CC to mount the tool catalog`,
    )
    return
  }
  if (!pg) {
    ctx.logger?.warn?.(
      '[dsh-artex] no PostgreSQL config (set ARTEX_PG or create <dataDir>/pgpass); skipping mount',
    )
    return
  }

  // The connection string travels in ARTEX_PG (env), never in argv: `ps`
  // shows argv to every local user, an environment block does not. artex-cc reads
  // ARTEX_PG when --pg is omitted.
  const args = ['serve', '--stdio', '--proxy', proxyAddress()]
  ctx.logger?.info?.(
    `[dsh-artex] mounting ARTEX-CC MCP server (${SERVER_NAME}) at ${bin}`,
  )
  ctx.plugin(mcpClient, {
    serverName: SERVER_NAME,
    transport: 'stdio',
    command: bin,
    args,
    env: { ARTEX_PG: pg },
    cwd: dir,
    toolCallTimeoutMs: 300_000,
    failOnStartupError: false,
  })
}
