<script lang="ts">
	import { ArrowRightLeft, Check, MessagesSquare, ShieldCheck } from '@lucide/svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
</script>

<!-- Conversation ingest -->
<section class="relative px-4 py-24 sm:py-32">
	<div class="mx-auto max-w-5xl">
		<div class="grid items-center gap-12 lg:grid-cols-2">
			<div>
				<Badge class="mb-4 bg-success/10 text-success hover:bg-success/10">New</Badge>
				<h2
					class="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
					style="letter-spacing: -0.03em"
				>
					Switch AIs mid-task.<br />Lose nothing.
				</h2>
				<p class="mt-4 text-muted-foreground">
					Tell any AI “save this conversation”. Sepia ingests it as a distilled digest — decisions,
					preferences, open questions — and the next model resumes with the signal, not the noise.
				</p>
				<div class="mt-8 space-y-3">
					<div class="flex items-start gap-3">
						<MessagesSquare class="mt-0.5 size-4 shrink-0 text-brand" />
						<div>
							<p class="text-sm font-medium text-foreground">Distilled, not dumped</p>
							<p class="text-sm text-muted-foreground">
								A digest of decisions, preferences, and open questions — not a raw transcript. The
								next model gets the signal, not the noise.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<ArrowRightLeft class="mt-0.5 size-4 shrink-0 text-warning" />
						<div>
							<p class="text-sm font-medium text-foreground">Resume in any AI</p>
							<p class="text-sm text-muted-foreground">
								Claude → Copilot → Grok. One digest, pasted anywhere, and the new model picks up
								exactly where you left off.
							</p>
						</div>
					</div>
					<div class="flex items-start gap-3">
						<ShieldCheck class="mt-0.5 size-4 shrink-0 text-success" />
						<div>
							<p class="text-sm font-medium text-foreground">Evidence kept verbatim</p>
							<p class="text-sm text-muted-foreground">
								Every decision and preference is stored as a searchable memory — the transcript
								stays optional.
							</p>
						</div>
					</div>
				</div>
			</div>

			<!-- Digest mock: mirrors the real conversation detail page -->
			<div class="rounded-xl border border-border/50 bg-card/40 p-4">
				<div class="rounded-lg border border-border/50 bg-background/60 p-5">
					<div class="flex items-center justify-between gap-3">
						<div class="flex items-center gap-2">
							<MessagesSquare class="size-4 text-brand" />
							<p class="text-sm font-semibold text-foreground">Conversation digest</p>
						</div>
						<Badge class="bg-success/10 text-success hover:bg-success/10">active</Badge>
					</div>
					<p class="mt-3 text-sm font-medium text-foreground">R2 file uploads — decisions</p>
					<p class="mt-1 text-xs text-muted-foreground">Saved from Claude Code · 2026-08-24</p>
					<div class="mt-4 space-y-3">
						<div>
							<p class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
								Decisions
							</p>
							<ul class="mt-1.5 space-y-1.5">
								<li class="flex items-start gap-2 text-sm text-foreground">
									<Check class="mt-0.5 size-3.5 shrink-0 text-success" />
									Presigned URLs for data transfer — files never stream through the server
								</li>
								<li class="flex items-start gap-2 text-sm text-foreground">
									<Check class="mt-0.5 size-3.5 shrink-0 text-success" />
									Server-side upload with a 25MB cap
								</li>
							</ul>
						</div>
						<div>
							<p class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
								Open questions
							</p>
							<ul class="mt-1.5 space-y-1.5">
								<li class="flex items-start gap-2 text-sm text-foreground">
									<span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning"></span>
									Custom domain for file downloads?
								</li>
							</ul>
						</div>
					</div>
				</div>
				<p class="mt-2 text-center text-xs text-muted-foreground">
					Illustrative — paste the digest into any AI to resume.
				</p>
			</div>
		</div>
	</div>
</section>
