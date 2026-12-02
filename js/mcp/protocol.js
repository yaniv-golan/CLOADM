/*
 * The Model Context Protocol revisions CLOADM's two MCP servers speak, in one place: the stdio server (cli/mcp.js,
 * `cloadm --mcp`) and the remote connector (connector/worker/src/server.js). Both are dual-era, as the specification
 * allows (2026-07-28, basic/versioning), and both list each era newest first:
 *   MODERN_VERSIONS     the stateless revisions: a request names its version in params._meta;
 *   HANDSHAKE_VERSIONS  the revisions a client opens with `initialize`, and the stdio server's list of them;
 *   HTTP_HANDSHAKE_VERSIONS  the connector's: those that define the Streamable HTTP transport, which it serves.
 *     2024-11-05 has only HTTP+SSE (Streamable HTTP came in 2025-03-26), so it is spoken on stdio alone.
 * A revision is added here, once, and reaches both servers; tests/mcp-versions.test.js checks both serve these lists.
 */
export const MODERN_VERSIONS = Object.freeze(['2026-07-28']);
export const HANDSHAKE_VERSIONS = Object.freeze(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']);
export const STREAMABLE_HTTP_SINCE = '2025-03-26';
export const HTTP_HANDSHAKE_VERSIONS = Object.freeze(HANDSHAKE_VERSIONS.filter((v) => v >= STREAMABLE_HTTP_SINCE));
