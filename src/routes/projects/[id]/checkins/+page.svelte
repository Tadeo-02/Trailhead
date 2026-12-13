<script lang="ts">
	import { resolve } from '$app/paths';
	import Markdown from '#lib/components/Markdown.svelte';
	import ToolSketch from '#lib/components/ToolSketch.svelte';
	import {
		STARTER_QUESTIONS,
		askedOnInSentence,
		describeSchedule,
		formatAskedOn
	} from '#lib/checkins.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const newHref = $derived(resolve('/projects/[id]/checkins/new', { id: data.project.id }));
	const questionHref = (questionId: string) =>
		resolve('/projects/[id]/checkins/[questionId]', { id: data.project.id, questionId });
</script>

<svelte:head>
	<title>Check-ins · {data.project.name} · Trailhead</title>
</svelte:head>

<p class="back">
	<a href={resolve('/projects/[id]', { id: data.project.id })}>{data.project.name}</a>
</p>

<header>
	<h1>Check-ins</h1>
	{#if data.questions.length > 0}
		<a class="btn primary" href={newHref}>New question</a>
	{/if}
</header>

{#if data.questions.length === 0}
	<div class="panel empty">
		<div class="sketch"><ToolSketch tool="checkins" /></div>
		<h2>Ask yourself on a schedule</h2>
		<p class="muted">
			A check-in is a question that comes back every day or week. It waits on Home until you answer,
			and your answers build up into a timeline.
		</p>
		<a class="btn primary" href={newHref}>New question</a>
		<p class="muted starter-label">Or start with one of these:</p>
		<ul class="starters">
			{#each STARTER_QUESTIONS as starter, i (starter.prompt)}
				<li>
					<form method="POST" action="?/starter">
						<input type="hidden" name="index" value={i} />
						<button class="btn">
							{starter.prompt}
							<span class="muted">{describeSchedule(starter)}</span>
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</div>
{:else}
	<ul class="questions">
		{#each data.questions as q (q.id)}
			<li>
				<a href={questionHref(q.id)}>
					<span class="prompt">{q.prompt}</span>
					<span class="meta muted">
						{describeSchedule(q)} · {q.answerCount}
						{q.answerCount === 1 ? 'answer' : 'answers'}
					</span>
				</a>
				{#if q.paused}
					<span class="status paused">Paused</span>
				{:else if q.dueOn}
					<a class="status due" href={questionHref(q.id)}>
						{q.dueOn === data.today
							? 'Answer now'
							: `Answer for ${formatAskedOn(q.dueOn, data.today)}`}
					</a>
				{:else if q.nextOn}
					<span class="status muted">Next asked {askedOnInSentence(q.nextOn, data.today)}</span>
				{/if}
			</li>
		{/each}
	</ul>

	<section aria-labelledby="recent-title">
		<h2 id="recent-title">Latest answers</h2>
		{#if data.recent.length === 0}
			<p class="muted">Nothing answered yet.</p>
		{:else}
			<ol class="timeline">
				{#each data.recent as answer, i (answer.id)}
					<li>
						{#if i === 0 || data.recent[i - 1].askedOn !== answer.askedOn}
							<p class="day">
								<time datetime={answer.askedOn}>{formatAskedOn(answer.askedOn, data.today)}</time>
							</p>
						{/if}
						<a class="asked" href={questionHref(answer.questionId)}>{answer.prompt}</a>
						<div class="body"><Markdown source={answer.body} /></div>
					</li>
				{/each}
			</ol>
		{/if}
	</section>
{/if}

<style>
	.back {
		margin: 0 0 calc(var(--space) * 2);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: calc(var(--space) * 2);
		margin-bottom: calc(var(--space) * 3);
	}
	h1 {
		color: var(--tool);
	}
	ul,
	ol {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.questions {
		border: 1px solid var(--border-soft);
		border-radius: var(--radius);
		margin-bottom: calc(var(--space) * 5);
	}
	.questions li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: calc(var(--space) * 2);
		padding: 12px 16px;
	}
	.questions li + li {
		border-top: 1px solid var(--border-soft);
	}
	.questions li > a:first-child {
		display: grid;
		gap: 2px;
		color: var(--text);
		text-decoration: none;
	}
	.questions li > a:first-child:hover .prompt {
		text-decoration: underline;
	}
	.prompt {
		font-weight: 650;
	}
	.meta,
	.status {
		font-size: var(--step--1);
	}
	.status {
		flex-shrink: 0;
		font-weight: 600;
	}
	.status.due {
		padding: 3px 12px;
		border: 1px solid var(--accent);
		border-radius: 999px;
		text-decoration: none;
	}
	.status.due:hover {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.status.paused {
		color: var(--pin);
	}
	section h2 {
		font-size: var(--step-1);
		color: var(--tool);
		margin-bottom: calc(var(--space) * 2);
	}
	.timeline {
		border-left: 2px solid var(--border-soft);
		margin-left: 6px;
		padding-left: calc(var(--space) * 3);
	}
	.timeline li {
		position: relative;
		padding-bottom: calc(var(--space) * 2.5);
	}
	.day {
		position: relative;
		margin: 0 0 6px;
		font-weight: 650;
		font-size: var(--step--1);
	}
	.timeline li:not(:first-child) .day {
		margin-top: calc(var(--space) * 1.5);
	}
	.day::before {
		content: '';
		position: absolute;
		left: calc(var(--space) * -3 - 8px);
		top: 5px;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 3px var(--bg);
	}
	.asked {
		color: var(--muted);
		font-size: var(--step--1);
		font-weight: 600;
		text-decoration: none;
	}
	.asked:hover {
		color: var(--text);
		text-decoration: underline;
	}
	.body :global(> :first-child) {
		margin-top: 2px;
	}
	.body :global(> :last-child) {
		margin-bottom: 0;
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
	.empty .starter-label {
		margin: calc(var(--space) * 2) 0 0;
		font-size: var(--step--1);
	}
	.starters {
		display: grid;
		gap: var(--space);
		justify-items: center;
	}
	.starters .muted {
		font-weight: 500;
	}
</style>
