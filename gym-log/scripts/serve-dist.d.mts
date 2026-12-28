import type { Server } from 'node:http';
export function serve(options?: { dir?: string; port?: number; base?: string }): Promise<Server>;
