import { cleanCopy } from './clean-copy/clean-copy.ts';
import type { EngineError, Input, Result, ToolId } from './contract.ts';

const TOOLS = { cleanCopy };

/** The tools that run through here so far. Each new one is added to TOOLS. */
export type RunnableTool = keyof typeof TOOLS & ToolId;

export function run(tool: RunnableTool, input: Input): Result | EngineError {
  return TOOLS[tool](input);
}
