<script lang="ts">
  // The creations of one place (a granted folder, the Dev chat's project, a chat's private files) and one brand. The page and the Toolbox (`tool`) both show it.
  import { BaseAlert, BaseButton, BaseSelect, BaseSpinner, BaseSwitch, type AfeContext } from '$afe';
  import { grouped, loadHome, type Loaded, type Pick } from '../../core/creations.ts';
  import { errorText, findPlaces, type Place, type Places } from '../../core/places.ts';
  import { moveMessage } from '../../core/prompts.ts';
  import BrandIdentity from './brand-identity.svelte';
  import CreationCard from './creation-card.svelte';

  let { afe, tool = false }: { afe: AfeContext; tool?: boolean } = $props();

  /** AFE versions that can move a chat's files themselves give `moveFiles`; on older ones the assistant does it. */
  type MoveFiles = (options: { chatId?: string; path?: string }) => Promise<{ moved: boolean }>;
  const moveFiles = $derived((afe as { moveFiles?: MoveFiles }).moveFiles);

  const ALL = 'all';
  const NONE = 'none';
  const brandKey = (slug: string) => `brand:${slug}`;

  let found = $state.raw<Places | null>(null);
  let loaded = $state.raw<Loaded | null>(null);
  let failure = $state('');
  let placeFailure = $state('');
  let busy = $state(false);
  let picked = $state('');
  let brandPicked = $state(ALL);
  let drafts = $state(false);
  let seq = 0;

  const place = $derived(found?.places.find((p) => p.key === picked));

  /** Looks again at the places and at the one shown; what is on screen stays until the new state is there. `known`: the places before a folder was asked for, a new one is then shown. */
  async function refresh(known?: Place[]) {
    const mine = ++seq;
    busy = true;
    try {
      const next = await findPlaces(afe, { tool, chatId: afe.chatId() });
      if (mine !== seq) return;
      const added = known && next.places.find((p) => !known.some((k) => k.key === p.key));
      const shown = added ?? next.places.find((p) => p.key === picked) ?? next.places[0];
      [found, failure] = [next, ''];
      await show(shown, mine);
    } catch (err) {
      if (mine === seq) [found, failure] = [null, errorText(err, afe.t)];
    } finally {
      if (mine === seq) busy = false;
    }
  }

  async function show(next: Place | undefined, mine: number) {
    if (next?.key !== picked) [loaded, brandPicked] = [null, ALL];
    [picked, placeFailure] = [next?.key ?? '', ''];
    if (!next) return;
    try {
      const result = await loadHome(next.list, next.read, next.home);
      if (mine !== seq) return;
      loaded = result;
      if (!brands.some((b) => b.value === brandPicked)) brandPicked = ALL;
    } catch (err) {
      if (mine === seq) [loaded, placeFailure] = [null, errorText(err, afe.t)];
    }
  }

  async function choose(key: string) {
    const mine = ++seq;
    busy = true;
    loaded = null;
    brandPicked = ALL;
    await show(found?.places.find((p) => p.key === key), mine);
    if (mine === seq) busy = false;
  }

  async function addFolder() {
    try {
      await afe.files.request();
      await refresh(found?.places ?? []);
    } catch (err) {
      failure = errorText(err, afe.t);
    }
  }

  const reaction = $derived(afe.mascot().reaction);
  // Read when the view opens and again when a reply ends: that is when the assistant has made files.
  const turn = $derived(reaction?.trigger === 'working' ? null : (reaction?.seq ?? 0));
  let opened = false;
  $effect(() => {
    // The first read never waits: the view may be opened while a reply is running.
    if (turn === null && opened) return;
    opened = true;
    void refresh();
  });

  const brands = $derived([
    { value: ALL, label: afe.t('motion.brand.all') },
    ...(loaded?.brands ?? []).map((b) => ({ value: brandKey(b.slug), label: b.name, description: b.slug })),
    ...(loaded?.creations.some((c) => c.brand === null) ? [{ value: NONE, label: afe.t('motion.brand.none') }] : [])
  ]);
  const brand = $derived(loaded?.brands.find((b) => brandKey(b.slug) === brandPicked));
  const pick = $derived<Pick>(brand ? { brand: brand.slug } : brandPicked === NONE ? { brand: null } : 'all');
  const groups = $derived(loaded ? grouped(loaded.creations, pick, drafts) : []);
  const everything = $derived(loaded ? grouped(loaded.creations, pick, true).flatMap((g) => g.creations) : []);
  const draftCount = $derived(everything.filter((c) => c.draft).length);
  const count = $derived(groups.reduce((n, g) => n + g.creations.length, 0));
  const nameOf = (slug: string | null) => (slug === null ? undefined : (loaded?.brands.find((b) => b.slug === slug)?.name ?? slug));

  async function move() {
    if (!place) return;
    try {
      if (!brand && moveFiles) {
        if ((await moveFiles.call(afe, { chatId: place.chatId, path: place.home })).moved) await refresh();
        return;
      }
      const { text, note } = moveMessage(afe.t, brand ?? null, place, place.home);
      await afe.confirmSend(text, { note });
    } catch (err) {
      afe.toast(errorText(err, afe.t), { tone: 'danger' });
    }
  }
</script>

<div class="view" class:tool>
  {#if failure}
    <BaseAlert tone="danger">{failure}</BaseAlert>
    <div><BaseButton icon="refresh-cw" loading={busy} onclick={() => refresh()}>{afe.t('motion.retry')}</BaseButton></div>
  {:else if !found}
    <p class="muted" role="status"><BaseSpinner /> {afe.t('motion.loading')}</p>
  {:else}
    <div class="head">
      {#if place}
        <div class="pickers">
          <BaseSelect
            label={afe.t('motion.place.label')}
            options={found.places.map((p) => ({ value: p.key, label: p.label, description: p.full(p.home) }))}
            bind:value={() => picked, (key) => void choose(key)}
          />
          <BaseSelect label={afe.t('motion.brand.label')} options={brands} bind:value={brandPicked} />
        </div>
      {/if}
      <div class="tools">
        <BaseButton icon="plus" size="sm" onclick={addFolder}>{afe.t('motion.place.add')}</BaseButton>
        <BaseButton variant="ghost" size="sm" icon="refresh-cw" label={afe.t('motion.refresh')} loading={busy} onclick={() => refresh()} />
      </div>
    </div>
    {#each found.problems as line, i (i)}<BaseAlert tone="warning">{line}</BaseAlert>{/each}
    {#if !place}
      <BaseAlert tone="info">{afe.t(tool ? 'motion.empty.tool' : 'motion.empty.page')}</BaseAlert>
    {:else}
      {#if place.kind === 'private'}
        <BaseAlert tone="info">
          <div class="private">
            <span>{afe.t(tool ? 'motion.private.thisChat' : 'motion.private.otherChat')}</span>
            {#if loaded}
              <BaseButton size="sm" icon="folder-input" onclick={move}>
                {brand ? afe.t('motion.private.moveBrand', { brand: brand.name }) : afe.t('motion.private.moveAll')}
              </BaseButton>
            {/if}
          </div>
        </BaseAlert>
      {/if}
      {#if placeFailure}
        <BaseAlert tone="danger">{placeFailure}</BaseAlert>
      {:else if !loaded}
        <p class="muted" role="status"><BaseSpinner /> {afe.t('motion.loading')}</p>
      {:else}
        {#if loaded.truncated}<BaseAlert tone="info">{afe.t('motion.truncated')}</BaseAlert>{/if}
        {#if brand}<BrandIdentity {afe} {place} info={brand} />{/if}
        {#if everything.length}
          <div class="bar">
            <span class="muted" role="status">{afe.t('motion.count', { count })}</span>
            {#if draftCount}<BaseSwitch label={afe.t('motion.drafts', { count: draftCount })} bind:checked={drafts} />{/if}
          </div>
        {/if}
        {#each groups as group (group.id)}
          <section aria-label={afe.t(`motion.groups.${group.id}`)}>
            <h4>{afe.t(`motion.groups.${group.id}`)} <span class="muted">({group.creations.length})</span></h4>
            <div class="cards">
              <!-- The date in the key: a file made again under the same name is loaded again. -->
              {#each group.creations as creation (`${creation.path}:${creation.mtime}`)}
                <CreationCard {afe} source={place} home={place.home} {creation} brand={brand ? undefined : nameOf(creation.brand)} ondeleted={() => refresh()} />
              {/each}
            </div>
          </section>
        {:else}
          <p class="muted">{afe.t(draftCount ? 'motion.empty.onlyDrafts' : brand ? 'motion.empty.brand' : 'motion.empty.home', { brand: brand?.name ?? '' })}</p>
        {/each}
      {/if}
    {/if}
    {#if found.without.length && !tool}
      <BaseAlert tone="info">{afe.t('motion.place.without', { folders: found.without.join(', ') })}</BaseAlert>
    {/if}
  {/if}
</div>

<style>
  /* `relative`: AFE hides some inputs with `position: absolute`; held here they scroll with the content. */
  .view {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--afe-space-4);
    height: 100%;
    min-height: 0;
    overflow: auto;
    padding-inline-end: var(--afe-space-2);
    box-sizing: border-box;
  }
  /* The width at which AFE lets a filled page scroll as a whole; a tool scrolls with its card. */
  .tool {
    height: auto;
    overflow: visible;
    padding-inline-end: 0;
  }
  @media (max-width: 640px) {
    .view {
      height: auto;
      overflow: visible;
      padding-inline-end: 0;
    }
  }
  .head,
  .pickers,
  .tools,
  .bar,
  .private {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--afe-space-3);
  }
  .head {
    align-items: flex-end;
    justify-content: space-between;
  }
  .pickers {
    flex: 1 1 20rem;
    align-items: flex-end;
    min-width: 0;
  }
  .pickers > :global(*) {
    flex: 0 1 auto;
    min-width: 0;
  }
  .tools {
    gap: var(--afe-space-2);
  }
  .bar,
  .private {
    justify-content: space-between;
  }
  .private > span {
    flex: 1 1 16rem;
  }
  /* A long label wraps in a narrow tool instead of leaving the box. */
  .private :global(button) {
    max-width: 100%;
    height: auto;
    white-space: normal;
    text-align: start;
  }
  h4 {
    margin: 0;
    color: var(--afe-fg);
  }
  .muted {
    margin: 0;
    color: var(--afe-muted);
    font-weight: normal;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--afe-space-3);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: var(--afe-space-4);
  }
</style>
