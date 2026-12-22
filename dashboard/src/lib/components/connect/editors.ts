import type { EditorConfigKey } from './config.js';

export type Editor = {
	id: string;
	label: string;
	file: string;
	key: string;
	config: EditorConfigKey;
	note: string;
};

export const editors: Editor[] = [
	{
		id: 'vscode',
		label: 'VS Code',
		file: '.vscode/mcp.json',
		key: '"servers"',
		config: 'vscode',
		note: 'Global fallback: ~/.config/Code/User/mcp.json with "servers". The installer also adds .github/instructions/sepia.instructions.md with applyTo: "**".'
	},
	{
		id: 'cursor',
		label: 'Cursor',
		file: '.cursor/mcp.json',
		key: '"mcpServers"',
		config: 'cursor',
		note: 'Cursor uses "mcpServers" (not "servers"). Rule file: .cursor/rules/sepia.mdc with alwaysApply: true — the installer handles it.'
	},
	{
		id: 'opencode',
		label: 'OpenCode',
		file: 'opencode.json',
		key: '"mcp"',
		config: 'opencode',
		note: 'Supports both mcp.sepia (v1) and mcp.servers.sepia (v2). Place in project opencode.json or ~/.config/opencode/opencode.json. CLI alternative: opencode mcp add.'
	},
	{
		id: 'zed',
		label: 'Zed',
		file: '~/.config/zed/settings.json',
		key: '"context_servers"',
		config: 'zedRemote',
		note: 'Zed key is "context_servers" (not mcpServers). Restart Agent Panel → check green dot. Also respects ./AGENTS.md.'
	},
	{
		id: 'claude',
		label: 'Claude Code',
		file: 'Terminal',
		key: 'claude mcp add',
		config: 'claude',
		note: 'Also install the skill: npx skills add Michael-Obele/sepia — then restart Claude Code.'
	}
];
