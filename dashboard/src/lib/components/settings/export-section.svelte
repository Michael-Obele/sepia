<script lang="ts">
	import { Download, FileJson, FileText } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { toast } from 'svelte-sonner';
	import { exportAll } from '$lib/remote/index.js';
	import SectionCard from './section-card.svelte';

	let exporting = $state(false);

	async function downloadJson() {
		exporting = true;
		try {
			const data = await exportAll();
			const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `sepia-export-${new Date().toISOString().slice(0, 10)}.json`;
			a.click();
			URL.revokeObjectURL(url);
			toast.success('JSON export downloaded');
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Export failed');
		} finally {
			exporting = false;
		}
	}

	async function downloadMarkdown() {
		exporting = true;
		try {
			const data = await exportAll();
			let md = `# Sepia Memory Export\n\n_Generated ${new Date().toISOString()}_\n\n`;
			for (const ns of data.namespaces) {
				md += `\n## Namespace: ${ns.name}\n\n`;
				md += `Entities: ${ns.entity_count} · Memories: ${ns.memory_count} · Relations: ${ns.relation_count}\n\n`;
				const nsEntities = data.entities.filter((e) => e.namespace === ns.name);
				if (nsEntities.length) {
					md += `### Entities\n\n`;
					for (const e of nsEntities) {
						md += `- **${e.name}** (${e.type}, importance ${Math.round((e.importance ?? 0.5) * 100)}%)\n`;
						if (e.summary) md += `  - ${e.summary}\n`;
					}
					md += '\n';
				}
				const nsMemories = data.memories.filter((m) => m.namespace === ns.name);
				if (nsMemories.length) {
					md += `### Memories\n\n`;
					for (const m of nsMemories) {
						md += `- [${m.type}] ${m.content}\n`;
					}
					md += '\n';
				}
			}
			const blob = new Blob([md], { type: 'text/markdown' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `sepia-export-${new Date().toISOString().slice(0, 10)}.md`;
			a.click();
			URL.revokeObjectURL(url);
			toast.success('Markdown export downloaded');
		} catch (e) {
			toast.error((e as Error)?.message ?? 'Export failed');
		} finally {
			exporting = false;
		}
	}
</script>

<SectionCard
	description="Download everything in memory as JSON or human-readable Markdown."
	contentClass="flex flex-wrap gap-2"
>
	{#snippet title()}<Download class="size-4" /> Data export{/snippet}
	<Button
		variant="outline"
		onclick={downloadJson}
		disabled={exporting}
		class="min-h-11 gap-1 md:min-h-9"
	>
		<FileJson class="size-4" /> Export JSON
	</Button>
	<Button
		variant="outline"
		onclick={downloadMarkdown}
		disabled={exporting}
		class="min-h-11 gap-1 md:min-h-9"
	>
		<FileText class="size-4" /> Export Markdown
	</Button>
</SectionCard>
