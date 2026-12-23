<script lang="ts">
  // One render: its preview, whether it is outdated, and its actions. All but Delete ask the assistant.
  import { BaseActionMenuButton, BaseAlert, BaseBadge, BaseButton, BaseDialog, MediaView, type AfeContext } from '$afe';
  import { MEDIA_KIND, type Creation } from '../../core/creations.ts';
  import { errorText, type Source } from '../../core/places.ts';
  import { actionMessage, type Action } from '../../core/prompts.ts';

  // `brand`: its name, to show when the cards around are of several brands.
  let {
    afe,
    source,
    home,
    creation,
    brand,
    ondeleted
  }: { afe: AfeContext; source: Source; home: string; creation: Creation; brand?: string; ondeleted: () => void } = $props();

  let asking = $state(false);
  let deleting = $state(false);
  let failure = $state('');

  const FORMATS = ['horizontal', 'vertical', 'square', 'feed45', 'link', 'banner'];
  const about = $derived(
    [
      brand,
      creation.group === 'animated' ? creation.name.slice(creation.name.lastIndexOf('.') + 1).toUpperCase() : undefined,
      creation.made?.format && FORMATS.includes(creation.made.format) ? afe.t(`motion.formats.${creation.made.format}`) : creation.made?.format,
      creation.made?.fps && creation.group === 'videos' ? afe.t('motion.fps', { fps: creation.made.fps }) : undefined,
      creation.made?.kind === 'video-sound' ? afe.t('motion.withSound') : undefined
    ]
      .filter(Boolean)
      .join(' · ')
  );
  const items = $derived([
    ...(creation.made ? [{ value: 'again', name: afe.t('motion.actions.again') }] : []),
    { value: 'change', name: afe.t('motion.actions.change') },
    ...(creation.group === 'sounds' ? [] : [{ value: 'formats', name: afe.t('motion.actions.formats') }]),
    ...(source.root ? [{ value: 'delete', name: afe.t('motion.actions.delete'), danger: true }] : [])
  ]);

  function act(action: string) {
    if (action === 'delete') {
      failure = '';
      asking = true;
      return;
    }
    const { text, note } = actionMessage(afe.t, action as Action, creation, source, home);
    void afe.confirmSend(text, { note });
  }

  async function remove() {
    if (!source.root) return;
    deleting = true;
    try {
      await afe.files.remove(source.root, creation.path);
      asking = false;
      ondeleted();
    } catch (err) {
      failure = errorText(err, afe.t);
    } finally {
      deleting = false;
    }
  }
</script>

<article class="card" aria-label={creation.name}>
  <MediaView file={{ path: creation.path, name: creation.name, kind: MEDIA_KIND[creation.group], size: creation.size }} src={source.url(creation.path)} compact />
  <div class="foot">
    <div class="about">
      {#if about}<span class="muted">{about}</span>{/if}
      {#if creation.outdated}<BaseBadge tone="warning">{afe.t('motion.outdated')}</BaseBadge>{/if}
    </div>
    <BaseActionMenuButton
      variant="ghost"
      size="sm"
      label={afe.t('motion.actions.label', { name: creation.name })}
      menuLabel={afe.t('motion.actions.menu')}
      {items}
      onselect={act}
    />
  </div>
</article>

{#if asking}
  <BaseDialog bind:open={asking} title={afe.t('motion.delete.title')} dismissible={!deleting}>
    <p class="ask">{afe.t('motion.delete.text', { name: creation.name })}</p>
    {#if failure}<BaseAlert tone="danger">{failure}</BaseAlert>{/if}
    {#snippet actions()}
      <BaseButton disabled={deleting} onclick={() => (asking = false)}>{afe.t('motion.delete.cancel')}</BaseButton>
      <BaseButton variant="danger" loading={deleting} onclick={remove}>{afe.t('motion.delete.confirm')}</BaseButton>
    {/snippet}
  </BaseDialog>
{/if}

<style>
  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--afe-glass-fill);
    border: 1px solid var(--afe-glass-edge-soft);
    border-radius: var(--afe-radius-lg);
  }
  /* The card is the one box: AFE's preview drops its own. */
  .card :global(figure) {
    background: none;
    border: 0;
    box-shadow: none;
  }
  .foot {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--afe-space-2);
    padding: 0 var(--afe-space-1) var(--afe-space-3) var(--afe-space-3);
  }
  .about {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--afe-space-1) var(--afe-space-2);
    min-width: 0;
  }
  .about :global(.badge) {
    white-space: normal;
  }
  .muted {
    color: var(--afe-muted);
    font-size: var(--afe-text-sm);
    overflow-wrap: anywhere;
  }
  .ask {
    margin: 0 0 var(--afe-space-3);
    overflow-wrap: anywhere;
  }
</style>
