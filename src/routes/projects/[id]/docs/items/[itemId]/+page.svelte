<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import DocsCrumbs from '#lib/components/DocsCrumbs.svelte';
	import DocsIcon from '#lib/components/DocsIcon.svelte';
	import Markdown from '#lib/components/Markdown.svelte';
	import {
		fileExtension,
		folderLabel,
		formatSize,
		isPreviewableImage,
		linkSource
	} from '#lib/docs.ts';
	import { formatPosted } from '#lib/messages.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const item = $derived(data.item);
	const params = $derived({ id: data.project.id, itemId: item.id });
	const fileHref = $derived(resolve('/projects/[id]/docs/items/[itemId]/file', params));
	const editHref = $derived(resolve('/projects/[id]/docs/items/[itemId]/edit', params));
	const kindName = $derived({ doc: 'doc', file: 'file', link: 'link' }[item.kind]);
	const mime = $derived(item.mimeType ?? '');
</script>

<svelte:head>
	<title>{item.title} · Docs & Files · {data.project.name} · Trailhead</title>
</svelte:head>

<DocsCrumbs project={data.project} path={data.path} />

<article class="panel">
	<header>
		<div>
			<h1>{item.title}</h1>
			<p class="meta muted">
				Added {formatPosted(item.createdAt)}
				{#if item.updatedAt}· edited {formatPosted(item.updatedAt)}{/if}
			</p>
		</div>
		<a class="btn" href={editHref}>Edit</a>
	</header>

	{#if item.kind === 'doc'}
		{#if item.body}
			<Markdown source={item.body} />
		{:else}
			<p class="muted">This doc is empty. <a href={editHref}>Start writing</a></p>
		{/if}
	{:else if item.kind === 'link'}
		<div class="link">
			<div class="mark"><DocsIcon kind="link" /></div>
			<div>
				<p class="source">{linkSource(item.url ?? '')}</p>
				<p class="url muted">{item.url}</p>
			</div>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="btn primary" href={item.url} target="_blank" rel="noopener noreferrer">
				Open in {linkSource(item.url ?? '')}
			</a>
		</div>
		{#if item.body}<p class="note">{item.body}</p>{/if}
	{:else}
		{#if isPreviewableImage(mime)}
			<a class="image" href={fileHref}><img src={fileHref} alt={item.title} /></a>
		{:else if mime.startsWith('video/')}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src={fileHref} controls preload="metadata"></video>
		{:else if mime.startsWith('audio/')}
			<audio src={fileHref} controls preload="metadata"></audio>
		{/if}
		<div class="link">
			<div class="mark"><DocsIcon kind="file" label={fileExtension(item.fileName ?? '')} /></div>
			<div>
				<p class="source">{item.fileName}</p>
				<p class="url muted">{formatSize(item.size ?? 0)} · {mime || 'Unknown type'}</p>
			</div>
			<div class="row">
				{#if mime === 'application/pdf' || mime === 'text/plain'}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a class="btn" href={fileHref} target="_blank" rel="noopener">Open</a>
				{/if}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="btn primary" href="{fileHref}?download" download={item.fileName}>Download</a>
			</div>
		</div>
		{#if item.body}<p class="note">{item.body}</p>{/if}
	{/if}
</article>

<section class="manage">
	<form method="POST" action="?/move" use:enhance>
		<label for="folder" class="muted">Folder</label>
		<select id="folder" name="folderId" value={item.folderId ?? ''}>
			<option value="">Docs & Files (top level)</option>
			{#each data.tree as option (option.id)}
				<option value={option.id}>{folderLabel(option.path)}</option>
			{/each}
		</select>
		<button class="btn">Move</button>
		{#if form?.move?.error}<p class="error">{form.move.error}</p>{/if}
		{#if form?.move?.saved}<p class="saved" role="status">Moved.</p>{/if}
	</form>
	<form
		method="POST"
		action="?/delete"
		onsubmit={(e) => {
			if (!confirm(`Delete this ${kindName}? This can’t be undone.`)) e.preventDefault();
		}}
	>
		<button class="btn danger">Delete {kindName}</button>
	</form>
</section>

<style>
	header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: calc(var(--space) * 2);
		margin-bottom: calc(var(--space) * 3);
		padding-bottom: calc(var(--space) * 2);
		border-bottom: 1px solid var(--border-soft);
	}
	h1 {
		font-size: var(--step-2);
		overflow-wrap: anywhere;
	}
	.meta {
		margin: 6px 0 0;
		font-size: var(--step--1);
	}
	.link {
		display: grid;
		grid-template-columns: 56px 1fr auto;
		align-items: center;
		gap: calc(var(--space) * 2);
	}
	.mark {
		width: 56px;
	}
	.source {
		margin: 0;
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.url {
		margin: 2px 0 0;
		font-size: var(--step--1);
		overflow-wrap: anywhere;
	}
	.row {
		display: flex;
		gap: var(--space);
	}
	.note {
		margin: calc(var(--space) * 3) 0 0;
		white-space: pre-line;
	}
	.image {
		display: block;
		margin-bottom: calc(var(--space) * 3);
	}
	img,
	video {
		display: block;
		max-width: 100%;
		max-height: 70vh;
		margin: 0 auto;
		border-radius: var(--radius-sm);
	}
	video,
	audio {
		width: 100%;
		margin-bottom: calc(var(--space) * 3);
	}
	.manage {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: calc(var(--space) * 2);
		margin-top: calc(var(--space) * 3);
	}
	.manage form {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space);
	}
	label {
		font-size: var(--step--1);
		font-weight: 650;
	}
	select {
		font: inherit;
		font-size: var(--step--1);
		color: var(--text);
		padding: 6px 10px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.saved {
		margin: 0;
		color: var(--success);
		font-size: var(--step--1);
	}
	@media (max-width: 600px) {
		.link {
			grid-template-columns: 48px 1fr;
		}
		.link > :last-child {
			grid-column: 1 / -1;
		}
	}
</style>
