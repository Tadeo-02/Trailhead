<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Markdown from '#lib/components/Markdown.svelte';
	import MarkdownField from '#lib/components/MarkdownField.svelte';
	import { askedOnInSentence, describeSchedule, formatAskedOn } from '#lib/checkins.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const question = $derived(data.question);
	let editing = $state<string | null>(null);

	const answerError = $derived(
		form?.answer && 'error' in form.answer ? form.answer.error : undefined
	);
	const editErrors = $derived(form?.edit && 'errors' in form.edit ? form.edit : undefined);

	function monthOf(date: string): string {
		const [y, m] = date.split('-').map(Number);
		return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
			month: 'long',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}
</script>

<svelte:head>
	<title>{question.prompt} · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
	<span class="muted">›</span>
	<a href={resolve('/projects/[id]/checkins', { id: data.project.id })}>Check-ins</a>
</p>

<header>
	<h1>{question.prompt}</h1>
	<p class="meta muted">
		{describeSchedule(question)}
		{#if question.paused}
			· <span class="paused">Paused</span>
		{:else if data.nextOn}
			· next asked {askedOnInSentence(data.nextOn, data.today)}
		{/if}
	</p>
	<div class="actions">
		<a
			class="btn"
			href={resolve('/projects/[id]/checkins/[questionId]/edit', {
				id: data.project.id,
				questionId: question.id
			})}
		>
			Edit
		</a>
		<form method="POST" action={question.paused ? '?/resume' : '?/pause'} use:enhance>
			<button class="btn">{question.paused ? 'Resume' : 'Pause'}</button>
		</form>
		<form
			method="POST"
			action="?/delete"
			use:enhance={({ cancel }) => {
				if (!confirm('Delete this check-in and all its answers?')) cancel();
			}}
		>
			<button class="btn danger">Delete</button>
		</form>
	</div>
</header>

{#if data.dueOn}
	{#key data.dueOn}
		<form
			class="panel composer"
			method="POST"
			action="?/answer"
			use:enhance={() =>
				async ({ update }) =>
					update({ reset: false })}
		>
			<input type="hidden" name="askedOn" value={data.dueOn} />
			<MarkdownField
				id="answer"
				label="Your answer for {askedOnInSentence(data.dueOn, data.today)}"
				rows={6}
				placeholder="A few lines is plenty…"
				error={answerError}
			/>
			<button class="btn primary" type="submit">Save answer</button>
		</form>
	{/key}
{:else if !question.paused}
	<p class="caught-up muted">You're caught up on this one.</p>
{/if}

<section aria-labelledby="timeline-title">
	<h2 id="timeline-title">
		{data.answers.length === 0
			? 'Answers'
			: `${data.answers.length} ${data.answers.length === 1 ? 'answer' : 'answers'}`}
	</h2>
	{#if data.answers.length === 0}
		<p class="muted">Answers show up here as a timeline, newest first.</p>
	{:else}
		<ol class="timeline">
			{#each data.answers as answer, i (answer.id)}
				{#if i === 0 || monthOf(answer.askedOn) !== monthOf(data.answers[i - 1].askedOn)}
					<li class="month">{monthOf(answer.askedOn)}</li>
				{/if}
				<li class="entry">
					<p class="day">
						<time datetime={answer.askedOn}>{formatAskedOn(answer.askedOn, data.today)}</time>
						{#if answer.updatedAt}<span class="muted">· edited</span>{/if}
					</p>
					{#if editing === answer.askedOn}
						<form
							method="POST"
							action="?/edit"
							use:enhance={() =>
								async ({ result, update }) => {
									await update({ reset: false });
									if (result.type === 'success') editing = null;
								}}
						>
							<input type="hidden" name="askedOn" value={answer.askedOn} />
							<MarkdownField
								id="edit-{answer.id}"
								label="Edit answer"
								value={answer.body}
								rows={6}
								error={editErrors?.askedOn === answer.askedOn ? editErrors.errors.body : undefined}
							/>
							<div class="row-actions">
								<button class="btn primary" type="submit">Save</button>
								<button class="btn" type="button" onclick={() => (editing = null)}>Cancel</button>
							</div>
						</form>
					{:else}
						<div class="body"><Markdown source={answer.body} /></div>
						<div class="row-actions quiet">
							<button class="link" type="button" onclick={() => (editing = answer.askedOn)}>
								Edit
							</button>
							<form
								method="POST"
								action="?/deleteAnswer"
								use:enhance={({ cancel }) => {
									if (!confirm('Delete this answer?')) cancel();
								}}
							>
								<input type="hidden" name="answerId" value={answer.id} />
								<button class="link danger">Delete</button>
							</form>
						</div>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		margin-bottom: calc(var(--space) * 3);
	}
	h1 {
		font-size: var(--step-2);
	}
	.meta {
		margin: var(--space) 0 calc(var(--space) * 2);
		font-size: var(--step--1);
	}
	.paused {
		color: var(--pin);
		font-weight: 650;
	}
	.actions,
	.row-actions {
		display: flex;
		gap: var(--space);
		align-items: center;
	}
	.composer {
		margin-bottom: calc(var(--space) * 5);
	}
	.caught-up {
		margin: 0 0 calc(var(--space) * 5);
	}
	section h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 2);
	}
	.timeline {
		list-style: none;
		margin: 0;
		padding: 0 0 0 calc(var(--space) * 3);
		border-left: 2px solid var(--border-soft);
		margin-left: 6px;
	}
	.month {
		margin: 0 0 calc(var(--space) * 2) calc(var(--space) * -3 - 7px);
		padding-left: calc(var(--space) * 3 + 7px);
		color: var(--muted);
		font-size: var(--step--1);
		font-weight: 650;
		background: var(--bg);
		position: relative;
	}
	.month:not(:first-child) {
		margin-top: var(--space);
	}
	.entry {
		position: relative;
		padding-bottom: calc(var(--space) * 3);
	}
	.entry::before {
		content: '';
		position: absolute;
		left: calc(var(--space) * -3 - 8px);
		top: 6px;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 3px var(--bg);
	}
	.day {
		margin: 0 0 4px;
		font-weight: 650;
		font-size: var(--step--1);
	}
	.body :global(> :first-child) {
		margin-top: 0;
	}
	.body :global(> :last-child) {
		margin-bottom: 0;
	}
	.quiet {
		margin-top: 4px;
	}
	.row-actions form {
		display: flex;
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--muted);
		font: 600 var(--step--1) / 1.4 var(--font);
		cursor: pointer;
	}
	.link:hover {
		color: var(--text);
		text-decoration: underline;
	}
	.link.danger:hover {
		color: var(--danger);
	}
</style>
