<script lang="ts">
  // The chat block `afe:graft-motion-lab/creations-show`: finished renders by `{ "paths": [...] }`, each as the chat names it.
  import { BaseAlert, BaseSpinner, type AfeContext } from '$afe';
  import { loadCreation, type Creation } from '../../core/creations.ts';
  import { errorText, sourcesOfPath, type Source } from '../../core/places.ts';
  import CreationCard from './creation-card.svelte';

  let { props, afe }: { props: Record<string, unknown>; afe: AfeContext } = $props();

  const MAX = 12;
  type Shown = { creation: Creation; source: Source; home: string } | { problem: string };
  const paths = $derived.by((): unknown[] => (Array.isArray(props?.paths) ? props.paths.slice(0, MAX) : []));
  let shown = $state.raw<Shown[] | null>(null);
  let seq = 0;

  async function find(value: unknown): Promise<Shown> {
    try {
      const at = await sourcesOfPath(afe, value, afe.chatId());
      if (!at) return { problem: afe.t('motion.show.invalid') };
      for (const source of at.sources) {
        const found = await loadCreation(source.list, source.read, at.path);
        if (found) return { ...found, source };
      }
      return { problem: afe.t('motion.show.missing', { path: String(value) }) };
    } catch (err) {
      return { problem: `${String(value)}: ${errorText(err, afe.t)}` };
    }
  }
  async function load() {
    const mine = ++seq;
    const next = await Promise.all(paths.map(find));
    if (mine === seq) shown = next;
  }
  $effect(() => void load());
</script>

{#if !paths.length}
  <BaseAlert tone="warning">{afe.t('motion.show.invalid')}</BaseAlert>
{:else if !shown}
  <BaseSpinner />
{:else}
  <div class="show">
    {#if shown.some((item) => 'creation' in item)}
      <div class="cards">
        {#each shown as item, i (i)}
          {#if 'creation' in item}<CreationCard {afe} source={item.source} home={item.home} creation={item.creation} ondeleted={load} />{/if}
        {/each}
      </div>
    {/if}
    {#each shown as item, i (i)}
      {#if 'problem' in item}<BaseAlert tone="warning">{item.problem}</BaseAlert>{/if}
    {/each}
  </div>
{/if}

<style>
  .show {
    display: flex;
    flex-direction: column;
    gap: var(--afe-space-3);
    max-width: 48rem;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: var(--afe-space-4);
  }
</style>
