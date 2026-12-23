<script lang="ts">
	// What MediaView draws, by kind, with the same `src`; the real one needs AFE's app stores.
	let { file, src }: { file: { name: string; kind: string }; src?: string; compact?: boolean } = $props();
</script>

<figure data-kind={file.kind}>
	{#if file.kind === 'image'}<img {src} alt={file.name} />
	{:else if file.kind === 'audio'}<audio {src} controls></audio>
	{:else if file.kind === 'model'}<div role="img" aria-label={file.name} data-src={src}></div>
	{:else}<span>{file.name}</span>{/if}
	<figcaption>{file.name}</figcaption>
</figure>
