// `$afe` for component tests: AFE's own small components from its checkout (`AFE_DIR`), and stand-ins for what jsdom
// cannot do (the actions popover, the dropdown, the media viewer).
export { default as BaseAlert } from '@afe-lib/components/base/feedback/BaseAlert.svelte';
export { default as BaseBadge } from '@afe-lib/components/base/feedback/BaseBadge.svelte';
export { default as BaseButton } from '@afe-lib/components/base/form/BaseButton.svelte';
export { default as BaseDialog } from '@afe-lib/components/base/overlay/BaseDialog.svelte';
export { default as BaseSpinner } from '@afe-lib/components/base/feedback/BaseSpinner.svelte';
export { default as BaseSwitch } from '@afe-lib/components/base/form/BaseSwitch.svelte';
export { default as BaseActionMenuButton } from './stubs/BaseActionMenuButton.svelte';
export { default as BaseSelect } from './stubs/BaseSelect.svelte';
export { default as MediaView } from './stubs/MediaView.svelte';
export type { AfeContext } from '@afe-lib/afe.ts';
