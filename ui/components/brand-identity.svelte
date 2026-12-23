<script lang="ts">
  // What a brand is made of: logos on its own background, colours, texts and sound.
  import { BaseAlert, MediaView, type AfeContext } from '$afe';
  import type { BrandInfo } from '../../core/creations.ts';
  import { basename, join } from '../../core/files.ts';
  import type { Place } from '../../core/places.ts';

  let { afe, place, info }: { afe: AfeContext; place: Place; info: BrandInfo } = $props();

  const brand = $derived(info.brand);
  const url = (path: string) => place.url(join(place.home, 'brands', info.slug, path));
  const colours = $derived(
    brand
      ? [
          { role: afe.t('motion.brand.bgTop'), hex: brand.palette.bgTop },
          { role: afe.t('motion.brand.bgBottom'), hex: brand.palette.bgBottom },
          { role: afe.t('motion.brand.text'), hex: brand.palette.text },
          ...brand.palette.colors.map((hex) => ({ role: afe.t('motion.brand.accent'), hex }))
        ]
      : []
  );
  const texts = $derived(Object.entries(brand?.copy ?? {}).filter(([key]) => key !== 'tagline'));
</script>

{#if info.broken}
  <BaseAlert tone="warning">{afe.t('motion.brand.broken', { brand: info.slug })}</BaseAlert>
{:else if !brand}
  <p class="muted">{afe.t('motion.brand.noFile', { brand: info.slug })}</p>
{:else}
  <section aria-label={afe.t('motion.brand.identity', { brand: brand.name })}>
    <header>
      <h3>{brand.name}</h3>
      {#if brand.copy.tagline}<p>{brand.copy.tagline}</p>{/if}
    </header>
    <div class="parts">
      {#if Object.keys(brand.logos).length}
        <div class="logos">
          {#each Object.entries(brand.logos) as [variant, path] (variant)}
            <!-- The brand's own colours: a logo is made for them. -->
            <div class="logo" style:background={`linear-gradient(${brand.palette.bgTop}, ${brand.palette.bgBottom})`}>
              <img src={url(path)} alt={afe.t('motion.brand.logo', { variant })} title={variant} />
            </div>
          {/each}
        </div>
      {/if}
      <ul class="colours" aria-label={afe.t('motion.brand.colours')}>
        {#each colours as { role, hex }, i (i)}
          <li>
            <span class="swatch" style:background={hex}></span>
            <span>{role}<br /><code>{hex}</code></span>
          </li>
        {/each}
      </ul>
      {#if texts.length}
        <dl>
          {#each texts as [key, text] (key)}
            <div><dt>{key}</dt><dd>{text}</dd></div>
          {/each}
        </dl>
      {/if}
      {#if brand.audio}
        <div class="sound"><MediaView file={{ path: brand.audio, name: basename(brand.audio), kind: 'audio' }} src={url(brand.audio)} compact /></div>
      {/if}
    </div>
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--afe-space-3);
    padding: var(--afe-space-4);
    background: var(--afe-glass-fill);
    border: 1px solid var(--afe-glass-edge-soft);
    border-radius: var(--afe-radius-lg);
  }
  h3,
  header p {
    margin: 0;
    color: var(--afe-fg);
    overflow-wrap: anywhere;
  }
  header p,
  .muted {
    margin: 0;
    color: var(--afe-muted);
  }
  .parts,
  .logos,
  .colours,
  dl {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--afe-space-3) var(--afe-space-4);
    margin: 0;
    padding: 0;
  }
  .parts {
    gap: var(--afe-space-4) var(--afe-space-5);
  }
  .logos {
    gap: var(--afe-space-2);
  }
  .logo {
    display: grid;
    place-items: center;
    width: 6rem;
    height: 6rem;
    padding: var(--afe-space-3);
    box-sizing: border-box;
    border: 1px solid var(--afe-border);
    border-radius: var(--afe-radius);
  }
  .logo img {
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: contain;
  }
  .colours {
    list-style: none;
  }
  .colours li {
    display: flex;
    align-items: center;
    gap: var(--afe-space-2);
    color: var(--afe-muted);
    font-size: var(--afe-text-xs);
  }
  .colours code {
    color: var(--afe-fg);
  }
  .swatch {
    width: 2rem;
    height: 2rem;
    border: 1px solid var(--afe-border);
    border-radius: var(--afe-radius);
  }
  dl {
    font-size: var(--afe-text-sm);
  }
  dl div {
    min-width: 0;
  }
  dt {
    color: var(--afe-muted);
    font-size: var(--afe-text-xs);
  }
  dd {
    margin: 0;
    color: var(--afe-fg);
    overflow-wrap: anywhere;
  }
  .sound {
    flex: 1 1 14rem;
    min-width: 0;
    max-width: 24rem;
  }
</style>
