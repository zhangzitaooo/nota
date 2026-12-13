import { existsSync } from 'node:fs';
import { delimiter, isAbsolute, join } from 'node:path';
import { homedir } from 'node:os';

// Windows npm publishes .cmd shims. Resolve the known JS entry point directly
// so that user text, JSON arguments and paths with spaces never go through cmd.
export function agentLaunch(name, override = process.env[name.toUpperCase() + '_BIN']) {
  const native = bin => ({ bin, prefix: [], env: process.env });
  const script = file => ({ bin: process.execPath, prefix: [file], env: process.env });
  if (override) return /\.[cm]?js$/i.test(override) ? script(override) : native(override);
  if (process.platform !== 'win32') return native(name);
  const entry = name === 'codex' ? ['@openai', 'codex', 'bin', 'codex.js'] :
    ['@anthropic-ai', 'claude-code', 'cli.js'];
  const dirs = [...(process.env.PATH || '').split(delimiter), join(homedir(), '.local', 'bin')];
  if (process.env.APPDATA) dirs.push(join(process.env.APPDATA, 'npm'));
  for (const dir of new Set(dirs.filter(isAbsolute))) {
    const binary = join(dir, name + '.exe');
    if (existsSync(binary)) return native(binary);
    const js = join(dir, 'node_modules', ...entry);
    if (existsSync(js)) return script(js);
  }
  return native(name);
}
