<script lang="ts">
  import type { AfeContext } from '$afe';
  import CreationsView from './creations-view.svelte';

  let { afe }: { props?: Record<string, unknown>; afe: AfeContext } = $props();
</script>

<CreationsView {afe} tool />
