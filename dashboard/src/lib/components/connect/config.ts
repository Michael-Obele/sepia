import { API_KEY_PREFIX } from '@sepia/shared/types';

export const MCP_URL = 'https://sepia.fly.dev/mcp';
export const BASE = 'https://sepia.fly.dev';

/** Masks a credential for the config previews, which are hidden by default. */
export function maskToken(t: string): string {
	if (t === 'YOUR_TOKEN' || t === 'YOUR_API_KEY' || t.length <= 8) return t;
	// Keep the brand prefix readable — recognising `sepia_…` is its whole job.
	const head = t.startsWith(API_KEY_PREFIX) ? API_KEY_PREFIX : t.slice(0, 4);
	return `${head}••••••••${t.slice(-4)}`;
}

export function buildBearer(t: string): string {
	return `{
  "mcpServers": {
    "sepia": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer ${t}"
      }
    }
  }
}`;
}

export function buildConfigs(t: string) {
	return {
		vscode: `{
  "servers": {
    "sepia": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer ${t}"
      }
    }
  }
}`,
		cursor: `{
  "mcpServers": {
    "sepia": {
      "type": "http",
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer ${t}"
      }
    }
  }
}`,
		opencode: `{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "sepia": {
      "type": "remote",
      "url": "${MCP_URL}",
      "enabled": true,
      "headers": {
        "Authorization": "Bearer ${t}"
      }
    }
  }
}`,
		zedRemote: `{
  "context_servers": {
    "sepia": {
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer ${t}"
      }
    }
  }
}`,
		zedBridge: `{
  "context_servers": {
    "sepia": {
      "source": "custom",
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${MCP_URL}",
        "--header", "Authorization: Bearer ${t}"
      ],
      "env": {}
    }
  }
}`,
		claude: `claude mcp add --transport http sepia ${MCP_URL} --header "Authorization: Bearer ${t}"`
	};
}

export type EditorConfigKey = keyof ReturnType<typeof buildConfigs>;
