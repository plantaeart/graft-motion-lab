<script lang="ts">
	// Render an animation without typing: what, which animation, format, fps. Sends a plain-language request.
	import { BaseButton, BaseCard, BaseInput, BaseSelect, type AfeContext } from '$afe';

	let { props, afe }: { props: Record<string, unknown>; afe: AfeContext } = $props();

	// props.scenes: scene class names the assistant (or afe.yaml) knows about; free text when absent.
	const scenes = $derived(
		Array.isArray(props.scenes) ? props.scenes.filter((s): s is string => typeof s === 'string') : []
	);
	let scene = $state('');
	let kind = $state('still');
	let format = $state('vertical');
	let fps = $state('60');

	$effect(() => {
		if (!scene && scenes.length) scene = scenes[0];
	});

	const kinds = [
		{ value: 'still', label: 'Quick picture (seconds)' },
		{ value: 'draft', label: 'Draft video (fast, lower quality)' },
		{ value: 'final', label: 'Final video' }
	];
	const formats = [
		{ value: 'vertical', label: 'Vertical (Reels, TikTok, Shorts)' },
		{ value: 'horizontal', label: 'Horizontal (YouTube, web)' },
		{ value: 'square', label: 'Square (feed post)' }
	];
	const rates = [
		{ value: '30', label: '30 fps' },
		{ value: '60', label: '60 fps (smooth)' },
		{ value: '120', label: '120 fps (slow motion, slow to render)' }
	];

	function request(): string {
		const name = scene.trim();
		if (kind === 'still') return `Make a quick still preview of the ${name} animation, ${format}.`;
		if (kind === 'draft') return `Make a quick draft render of the ${name} animation, ${format}.`;
		return `Render the ${name} animation as a ${format} video at ${fps} fps.`;
	}
</script>

<BaseCard label="Render an animation">
	<div class="form">
		<p class="title">Render an animation</p>
		{#if scenes.length}
			<BaseSelect label="Animation" options={scenes.map((s) => ({ value: s, label: s }))} bind:value={scene} />
		{:else}
			<BaseInput label="Animation" placeholder="e.g. HelloVibrant" bind:value={scene} />
		{/if}
		<BaseSelect label="What do you want?" options={kinds} bind:value={kind} />
		<BaseSelect label="Format" options={formats} bind:value={format} />
		{#if kind === 'final'}
			<BaseSelect label="Smoothness" options={rates} bind:value={fps} />
		{/if}
		<div>
			<BaseButton variant="primary" icon="sparkles" disabled={!scene.trim()} onclick={() => afe.send(request())}>
				Render
			</BaseButton>
		</div>
	</div>
</BaseCard>

<style>
	.form {
		display: grid;
		gap: 0.7rem;
	}
	.title {
		margin: 0;
		font-weight: 600;
	}
</style>
