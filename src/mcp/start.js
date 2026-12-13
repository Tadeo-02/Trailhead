#!/usr/bin/env node
// Launches the Trailhead MCP server (src/mcp/main.ts) without a build step:
// tsx compiles the TypeScript on the fly. Point your agent's MCP config at this file.
import { register } from 'tsx/esm/api';

register();
await import('./main.ts');
