import type { Target } from './types.js';

export const targets: Target[] = [
	{
		id: 'chatgpt',
		name: 'ChatGPT',
		auth: 'OAuth',
		steps: [
			'Settings → Apps → Developer mode → Create',
			'Choose "Custom app"',
			'Paste the MCP URL',
			'Complete OAuth sign-in'
		],
		instructionsLocation: 'Settings → Custom instructions'
	},
	{
		id: 'claude-web',
		name: 'Claude (web)',
		auth: 'OAuth',
		steps: [
			'Settings → Connectors → Add connector',
			'Choose "Custom"',
			'Paste the MCP URL',
			'Sign in with OAuth'
		],
		instructionsLocation: 'Settings → Custom instructions'
	},
	{
		id: 'grok',
		name: 'Grok (xAI)',
		auth: 'OAuth',
		popular: true,
		steps: [
			'grok.com/connectors → New Connector → Custom',
			'Paste the MCP URL',
			'Complete OAuth sign-in'
		],
		instructionsLocation: 'Settings → Memory'
	},
	{
		id: 'perplexity',
		name: 'Perplexity',
		auth: 'OAuth',
		steps: [
			'Settings → Connectors → Custom connector → Remote',
			'Paste the MCP URL',
			'Complete OAuth sign-in'
		],
		instructionsLocation: 'Settings → Custom instructions'
	},
	{
		id: 'lechat',
		name: 'Le Chat',
		auth: 'OAuth',
		steps: ['Connectors → + Add', 'Paste the MCP URL', 'Auto-detect OAuth 2.1'],
		instructionsLocation: 'Settings → Custom instructions'
	},
	{
		id: 'other',
		name: 'Other AI (Gemini, …)',
		auth: 'OAuth',
		steps: [
			'Look for "Connectors", "Apps", or "Custom MCP" in settings',
			'Choose "Custom" / "Remote" and paste the MCP URL',
			'Complete the OAuth sign-in'
		],
		instructionsLocation: 'Look for "Custom instructions" or "Memory" in settings'
	},
	{
		id: 'claude-code',
		name: 'Claude Code',
		auth: 'Bearer',
		steps: ['Add the server to your MCP config', 'Set the Authorization header to your token']
	},
	{
		id: 'cursor',
		name: 'Cursor',
		auth: 'Bearer',
		steps: ['Add a remote MCP server', 'Paste the MCP URL', 'Set the Authorization header']
	},
	{
		id: 'vscode',
		name: 'VS Code',
		auth: 'Bearer',
		steps: [
			'Open MCP settings (Ctrl+Shift+P → MCP: Add Server)',
			'Add a remote server config',
			'Set the Authorization header'
		]
	},
	{
		id: 'lmstudio',
		name: 'LM Studio (Bionic)',
		auth: 'OAuth',
		steps: [
			'Open LM Studio → Connected Apps (or MCP Servers)',
			'Add a custom connection → paste the MCP URL',
			'Approve in the browser — token stored automatically'
		],
		instructionsLocation: 'Chat → Paste into your prompt or custom instructions'
	},
	{
		id: 'zed',
		name: 'Zed',
		auth: 'Bearer',
		steps: ['Add a remote MCP server', 'Paste the MCP URL', 'Set the Authorization header']
	}
];
