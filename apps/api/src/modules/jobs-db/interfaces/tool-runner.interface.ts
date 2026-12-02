import type { CallToolResult } from '@job-agent/mcp';

import type { IToolAnswer } from './jobs-db-tool.interface.js';

/**
 * Runs the work of a tool and turns its outcome into the answer of the call: the data, or an error with a code
 *
 * @param {string} tool
 * @param {() => Promise<IToolAnswer>} work
 *
 * @returns {Promise<CallToolResult>}
 */
export type IToolRunner = (tool: string, work: () => Promise<IToolAnswer>) => Promise<CallToolResult>;
