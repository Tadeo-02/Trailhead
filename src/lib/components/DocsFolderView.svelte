<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { DocsFolder, DocsItem } from '#lib/server/db/schema.ts';
	import type { FolderOption, FolderSummary } from '#lib/server/docs.ts';
	import {
		MAX_UPLOAD_BYTES,
		fileExtension,
		folderLabel,
		formatSize,
		isPreviewableImage,
		linkSource,
		type FolderForm
	} from '#lib/docs.ts';
	import { excerpt, formatPosted } from '#lib/messages.ts';
	import DocsIcon from './DocsIcon.svelte';
	import ToolSketch from './ToolSketch.svelte';

	let {
		project,
		folder,
		path,
		tree,
		folders,
		items,
		form
	}: {
		project: { id: string; name: string };
		folder: DocsFolder | null;
		path: DocsFolder[];
		tree: FolderOption[];
		folders: FolderSummary[];
		items: DocsItem[];
		form?: FolderForm | null;
	} = $props();

	type Panel = 'upload' | 'link' | 'folder' | 'options' | null;
	let open = $state<Panel>(null);
	let uploading = $state(false);

	// Reopen the panel whose form came back with an error.
	$effect(() => {
		if (form?.addLink?.errors) open = 'link';
		else if (form?.newFolder?.errors) open = 'folder';
		else if (form?.upload?.error) open = 'upload';
		else if (form?.renameFolder?.errors || form?.moveFolder?.error) open = 'options';
	});

	const root = $derived(resolve('/projects/[id]/docs', { id: project.id }));
	const empty = $derived(folders.length === 0 && items.length === 0);
	const newDocHref = $derived(
		resolve('/projects/[id]/docs/new', { id: project.id }) + (folder ? `?folder=${folder.id}` : '')
	);
	const parentHref = $derived(
		folder?.parentId
			? resolve('/projects/[id]/docs/folders/[folderId]', {
					id: project.id,
					folderId: folder.parentId
				})
			: root
	);
	// A folder can move anywhere except into itself or its own subfolders.
	const moveTargets = $derived(
		folder ? tree.filter((t) => !t.path.some((f) => f.id === folder.id)) : []
	);

	function toggle(panel: Panel) {
		open = open === panel ? null : panel;
	}

	const closeOnSuccess: SubmitFunction = () => {
		return async ({ result, update }) => {
			if (result.type === 'success') open = null;
			await update();
		};
	};

	const trackUpload: SubmitFunction = () => {
		uploading = true;
		return async ({ result, update }) => {
			uploading = false;
			if (result.type === 'success') open = null;
			await update();
		};
	};

	function itemHref(item: DocsItem) {
		return resolve('/projects/[id]/docs/items/[itemId]', { id: project.id, itemId: item.id });
	}
	function fileHref(item: DocsItem) {
		return resolve('/projects/[id]/docs/items/[itemId]/file', { id: project.id, itemId: item.id });
	}
	function itemMeta(item: DocsItem): string {
		const when = formatPosted(item.updatedAt ?? item.createdAt);
		if (item.kind === 'file') return `${formatSize(item.size ?? 0)} · ${when}`;
		if (item.kind === 'link') return `${linkSource(item.url ?? '')} · ${when}`;
		return `Doc · ${when}`;
	}
</script>

<p class="back">
	<a href={resolve('/projects/[id]', { id: project.id })}>{project.name}</a>
	{#if folder}
		<span class="muted">›</span>
		<a href={root}>Docs & Files</a>
		{#each path.slice(0, -1) as crumb (crumb.id)}
			<span class="muted">›</span>
			<a
				href={resolve('/projects/[id]/docs/folders/[folderId]', {
					id: project.id,
					folderId: crumb.id
				})}
			>
				{crumb.name}
			</a>
		{/each}
	{/if}
</p>

<header>
	<h1>
		{#if folder}<span class="folder-mark"><DocsIcon kind="folder" /></span>{folder.name}{:else}Docs
			& Files{/if}
	</h1>
	<div class="actions">
		<button class="btn" aria-expanded={open === 'upload'} onclick={() => toggle('upload')}>
			Upload files
		</button>
		<button class="btn" aria-expanded={open === 'link'} onclick={() => toggle('link')}>
			Add link
		</button>
		<button class="btn" aria-expanded={open === 'folder'} onclick={() => toggle('folder')}>
			New folder
		</button>
		{#if folder}
			<button class="btn" aria-expanded={open === 'options'} onclick={() => toggle('options')}>
				Folder options
			</button>
		{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="btn primary" href={newDocHref}>New doc</a>
	</div>
</header>

{#if open === 'upload'}
	<form
		class="panel tool-panel"
		method="POST"
		action="?/upload"
		enctype="multipart/form-data"
		use:enhance={trackUpload}
	>
		<label class="drop">
			<input type="file" name="files" multiple required />
			<span class="muted">
				Choose files or drop them here. Up to {formatSize(MAX_UPLOAD_BYTES)} each.
			</span>
		</label>
		{#if form?.upload?.error}<p class="error">{form.upload.error}</p>{/if}
		<div class="row">
			<button class="btn primary" disabled={uploading}>
				{uploading ? 'Uploading…' : 'Upload'}
			</button>
			<button type="button" class="btn" onclick={() => (open = null)}>Cancel</button>
		</div>
	</form>
{:else if open === 'link'}
	<form class="panel tool-panel" method="POST" action="?/addLink" use:enhance={closeOnSuccess}>
		<div class="field">
			<label for="link-url">Link</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="link-url"
				name="url"
				placeholder="Paste a Google Drive, Figma or any web link…"
				value={form?.addLink?.values?.url ?? ''}
				autofocus
				required
			/>
			{#if form?.addLink?.errors?.url}<p class="error">{form.addLink.errors.url}</p>{/if}
		</div>
		<div class="field">
			<label for="link-title">Title <span class="muted">(optional)</span></label>
			<input
				id="link-title"
				name="title"
				placeholder="Named after the site if left blank"
				value={form?.addLink?.values?.title ?? ''}
			/>
			{#if form?.addLink?.errors?.title}<p class="error">{form.addLink.errors.title}</p>{/if}
		</div>
		<div class="field">
			<label for="link-note">Note <span class="muted">(optional)</span></label>
			<input id="link-note" name="body" value={form?.addLink?.values?.body ?? ''} />
			{#if form?.addLink?.errors?.body}<p class="error">{form.addLink.errors.body}</p>{/if}
		</div>
		<div class="row">
			<button class="btn primary">Add link</button>
			<button type="button" class="btn" onclick={() => (open = null)}>Cancel</button>
		</div>
	</form>
{:else if open === 'folder'}
	<form class="panel tool-panel" method="POST" action="?/newFolder" use:enhance={closeOnSuccess}>
		<div class="field">
			<label for="folder-name">Folder name</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input id="folder-name" name="name" autofocus required />
			{#if form?.newFolder?.errors?.name}<p class="error">{form.newFolder.errors.name}</p>{/if}
		</div>
		<div class="row">
			<button class="btn primary">Create folder</button>
			<button type="button" class="btn" onclick={() => (open = null)}>Cancel</button>
		</div>
	</form>
{:else if open === 'options' && folder}
	<div class="panel tool-panel options">
		<form method="POST" action="?/renameFolder" use:enhance={closeOnSuccess}>
			<div class="field">
				<label for="rename">Name</label>
				<input id="rename" name="name" value={folder.name} required />
				{#if form?.renameFolder?.errors?.name}<p class="error">
						{form.renameFolder.errors.name}
					</p>{/if}
			</div>
			<button class="btn">Rename</button>
		</form>
		<form method="POST" action="?/moveFolder" use:enhance={closeOnSuccess}>
			<div class="field">
				<label for="move">Inside</label>
				<select id="move" name="parentId" value={folder.parentId ?? ''}>
					<option value="">Docs & Files (top level)</option>
					{#each moveTargets as option (option.id)}
						<option value={option.id}>{folderLabel(option.path)}</option>
					{/each}
				</select>
				{#if form?.moveFolder?.error}<p class="error">{form.moveFolder.error}</p>{/if}
			</div>
			<button class="btn">Move</button>
		</form>
		<form
			method="POST"
			action="?/deleteFolder"
			onsubmit={(e) => {
				if (!confirm(`Delete “${folder.name}” and everything in it?`)) e.preventDefault();
			}}
		>
			<p class="muted">Deleting a folder deletes the docs, files and folders inside it too.</p>
			<button class="btn danger">Delete folder</button>
		</form>
	</div>
{/if}

{#if form?.upload?.added}
	<p class="notice" role="status">
		Uploaded {form.upload.added}
		{form.upload.added === 1 ? 'file' : 'files'}.
	</p>
{/if}

{#if !empty}
	<ul class="grid">
		{#each folders as sub (sub.id)}
			<li>
				<a
					class="tile"
					href={resolve('/projects/[id]/docs/folders/[folderId]', {
						id: project.id,
						folderId: sub.id
					})}
				>
					<div class="preview icon"><DocsIcon kind="folder" /></div>
					<h2>{sub.name}</h2>
					<p class="meta muted">
						{sub.childCount === 0
							? 'Empty'
							: `${sub.childCount} ${sub.childCount === 1 ? 'thing' : 'things'}`}
					</p>
				</a>
			</li>
		{/each}
		{#each items as item (item.id)}
			<li>
				<a class="tile" href={itemHref(item)}>
					{#if item.kind === 'file' && isPreviewableImage(item.mimeType)}
						<div class="preview image">
							<img src={fileHref(item)} alt="" loading="lazy" />
						</div>
					{:else if item.kind === 'doc' && item.body}
						<div class="preview doc"><p>{excerpt(item.body, 220)}</p></div>
					{:else}
						<div class="preview icon">
							<DocsIcon kind={item.kind} label={fileExtension(item.fileName ?? '')} />
						</div>
					{/if}
					<h2>{item.title}</h2>
					<p class="meta muted">{itemMeta(item)}</p>
				</a>
			</li>
		{/each}
	</ul>
{:else if folder}
	<p class="muted">
		This folder is empty. Upload files, add a link or start a doc here.
		<a href={parentHref}>Go back</a>
	</p>
{:else}
	<div class="panel empty">
		<div class="sketch"><ToolSketch tool="docs" /></div>
		<h2>Keep the project’s docs and files here</h2>
		<p class="muted">
			Write docs, upload files, and link the ones that live elsewhere, like Google Drive or Figma.
			Folders keep it tidy.
		</p>
		<div class="row">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="btn primary" href={newDocHref}>New doc</a>
			<button class="btn" onclick={() => (open = 'upload')}>Upload files</button>
		</div>
	</div>
{/if}

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: calc(var(--space) * 2);
		margin-bottom: calc(var(--space) * 3);
	}
	h1 {
		color: var(--tool);
		display: flex;
		align-items: center;
		gap: var(--space);
	}
	.folder-mark {
		width: 40px;
		flex: none;
	}
	.actions,
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space);
		align-items: center;
	}
	.tool-panel {
		margin-bottom: calc(var(--space) * 3);
	}
	.options {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: calc(var(--space) * 3);
		align-items: end;
	}
	.options p {
		margin: 0 0 var(--space);
		font-size: var(--step--1);
	}
	select {
		font: inherit;
		color: var(--text);
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.drop {
		display: grid;
		gap: var(--space);
		place-items: center;
		padding: calc(var(--space) * 4) calc(var(--space) * 2);
		margin-bottom: calc(var(--space) * 2);
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		background: var(--bg);
		text-align: center;
		cursor: pointer;
	}
	.drop:hover,
	.drop:focus-within {
		border-color: var(--muted);
	}
	.drop input {
		font: inherit;
		font-size: var(--step--1);
		color: var(--text);
		max-width: 100%;
	}
	.drop span {
		font-size: var(--step--1);
	}
	.tool-panel .error {
		margin-bottom: calc(var(--space) * 2);
	}
	.notice {
		color: var(--success);
		font-size: var(--step--1);
		margin: 0 0 calc(var(--space) * 2);
	}
	.grid {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
		gap: calc(var(--space) * 3) calc(var(--space) * 2);
	}
	.tile {
		display: block;
		color: inherit;
		text-decoration: none;
	}
	.preview {
		aspect-ratio: 4 / 3;
		margin-bottom: var(--space);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		overflow: hidden;
		transition: border-color 0.15s;
	}
	.tile:hover .preview {
		border-color: var(--muted);
	}
	.tile:hover h2 {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.preview.icon {
		display: grid;
		place-items: center;
	}
	.preview.icon :global(svg) {
		width: 45%;
	}
	.preview.image img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.preview.doc {
		padding: calc(var(--space) * 1.5);
	}
	.preview.doc p {
		margin: 0;
		font-size: var(--step--1);
		line-height: 1.45;
		color: var(--muted);
		display: -webkit-box;
		-webkit-line-clamp: 6;
		line-clamp: 6;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.grid h2 {
		font-size: var(--step-0);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.meta {
		margin: 4px 0 0;
		font-size: var(--step--1);
	}
	.empty {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: var(--space);
	}
	.empty .sketch {
		width: 160px;
	}
	.empty p {
		margin: 0 0 var(--space);
		max-width: 50ch;
	}
</style>
