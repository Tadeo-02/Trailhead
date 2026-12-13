<script lang="ts">
	import { renderMarkdown } from '#lib/messages.ts';

	let { source }: { source: string } = $props();

	// renderMarkdown escapes raw HTML and unsafe links, so this is safe to insert.
	const html = $derived(renderMarkdown(source));
</script>

<div class="prose">
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html html}
</div>

<style>
	.prose {
		overflow-wrap: anywhere;
	}
	.prose :global(> :first-child) {
		margin-top: 0;
	}
	.prose :global(> :last-child) {
		margin-bottom: 0;
	}
	.prose :global(p),
	.prose :global(ul),
	.prose :global(ol),
	.prose :global(blockquote),
	.prose :global(pre),
	.prose :global(table) {
		margin: 0 0 calc(var(--space) * 2);
	}
	.prose :global(h1),
	.prose :global(h2),
	.prose :global(h3),
	.prose :global(h4) {
		margin: calc(var(--space) * 3) 0 var(--space);
		font-size: var(--step-1);
	}
	.prose :global(h1) {
		font-size: var(--step-2);
	}
	.prose :global(ul),
	.prose :global(ol) {
		padding-left: calc(var(--space) * 3);
	}
	.prose :global(blockquote) {
		padding-left: calc(var(--space) * 2);
		border-left: 3px solid var(--border);
		color: var(--muted);
	}
	.prose :global(code) {
		font-size: 0.9em;
		padding: 1px 5px;
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.prose :global(pre) {
		padding: calc(var(--space) * 1.5) calc(var(--space) * 2);
		border: 1px solid var(--border-soft);
		border-radius: var(--radius-sm);
		background: var(--bg);
		overflow-x: auto;
	}
	.prose :global(pre code) {
		padding: 0;
		background: none;
	}
	.prose :global(hr) {
		border: 0;
		border-top: 1px solid var(--border-soft);
		margin: calc(var(--space) * 3) 0;
	}
	.prose :global(img) {
		max-width: 100%;
	}
	.prose :global(table) {
		border-collapse: collapse;
	}
	.prose :global(th),
	.prose :global(td) {
		padding: 4px 10px;
		border: 1px solid var(--border-soft);
	}
</style>
