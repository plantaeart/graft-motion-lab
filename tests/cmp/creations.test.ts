import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render as draw, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import CreationsPage from '../../ui/components/creations-page.svelte';
import CreationsShow from '../../ui/components/creations-show.svelte';
import CreationsTool from '../../ui/components/creations-tool.svelte';
import { fakeAfe, fetchChatFile } from '../support/afe';
import { makeHome, render, tempFolder } from '../support/home';

beforeEach(() => void vi.stubGlobal('fetch', fetchChatFile));

const show = (component: typeof CreationsPage, fake: ReturnType<typeof fakeAfe>, props?: Record<string, unknown>) =>
  draw(component as never, { props: { afe: fake.afe, props } as never });
const group = (name: string) => screen.queryByRole('region', { name });
const chatHome = async () => {
  const chat = tempFolder();
  await makeHome(join(chat, 'outputs/motion'));
  return chat;
};
const pickAction = async (u: ReturnType<typeof userEvent.setup>, card: HTMLElement, name: string) => {
  await u.click(within(card).getByRole('button', { name: /^Actions for/ }));
  await u.click(within(card).getByRole('menuitem', { name }));
};

test('the page shows renders by type with their preview; drafts only when asked', async () => {
  const u = userEvent.setup();
  show(CreationsPage, fakeAfe({ roots: { work: { path: await makeHome() } } }));
  expect(await screen.findByText('3 files')).toBeTruthy();
  expect(within(group('Videos')!).getAllByRole('article')).toHaveLength(2);
  expect(within(group('GIFs and animated WebP')!).getByRole('img').getAttribute('src')).toBe('/files/work/outputs/acme/Solo_square_30fps.gif');
  expect(screen.queryByRole('article', { name: 'Plain_square_30fps_draft.mp4' })).toBeNull();
  await u.click(screen.getByRole('switch', { name: 'Show drafts (1)' }));
  expect(screen.getByRole('article', { name: 'Plain_square_30fps_draft.mp4' })).toBeTruthy();
  expect(screen.queryByText(/private to/)).toBeNull();
});

test('a brand shows its identity first, then its files; no brand shows only its own', async () => {
  const u = userEvent.setup();
  show(CreationsPage, fakeAfe({ roots: { work: { path: await makeHome() } } }));
  await screen.findByText('3 files');
  await u.selectOptions(screen.getByRole('combobox', { name: 'Brand' }), 'Acme');
  const identity = within(group('Identity of Acme')!);
  expect(identity.getByRole('img', { name: 'Logo: primary' }).getAttribute('src')).toBe('/files/work/brands/acme/assets/logo.svg');
  expect(identity.getByText('We build things')).toBeTruthy();
  expect(identity.getByText('#FF4D2E')).toBeTruthy();
  expect(identity.getByText('jingle.mp3')).toBeTruthy();
  expect(screen.getAllByRole('article')).toHaveLength(2);
  await u.selectOptions(screen.getByRole('combobox', { name: 'Brand' }), 'No brand');
  expect(screen.getByText(/Only drafts here so far/)).toBeTruthy();
});

test('another folder shows its own files, from Everything again', async () => {
  const u = userEvent.setup();
  const other = tempFolder();
  await render(other, 'outputs/Only_square_30fps.mp4', { scene: 'animations/cube_orbit/scene.ts' });
  show(CreationsPage, fakeAfe({ roots: { work: { path: await makeHome() }, small: { path: other } } }));
  await screen.findByText('3 files');
  await u.selectOptions(screen.getByRole('combobox', { name: 'Brand' }), 'Acme');
  await u.selectOptions(screen.getByRole('combobox', { name: 'Folder' }), 'small');
  expect(await screen.findByRole('article', { name: 'Only_square_30fps.mp4' })).toBeTruthy();
  expect(screen.getByText('1 file')).toBeTruthy();
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Brand' }).value).toBe('all');
});

test('Render again needs a record; it asks before sending, with the paths in the note', async () => {
  const u = userEvent.setup();
  const home = await makeHome();
  const fake = fakeAfe({ roots: { work: { path: home } } });
  appendFileSync(join(home, 'animations/solo/scene.ts'), '//');
  show(CreationsPage, fake);
  const card = await screen.findByRole('article', { name: 'Solo_square_30fps.gif' });
  expect(within(card).getByText('Outdated')).toBeTruthy();
  expect(screen.getAllByText('Outdated')).toHaveLength(1);
  await pickAction(u, card, 'Render again');
  expect(fake.asked[0]!.text).toBe('Render Solo_square_30fps.gif again.');
  expect(fake.asked[0]!.note).toContain(`Home: ${home}`);
  cleanup();
  appendFileSync(join(home, 'outputs/acme/motion-renders.json'), 'cut');
  show(CreationsPage, fake);
  const same = await screen.findByRole('article', { name: 'Solo_square_30fps.gif' });
  await u.click(within(same).getByRole('button', { name: /^Actions for/ }));
  expect(within(same).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Change…', 'Other formats…', 'Delete…']);
});

test('Delete asks first, says why it failed, removes the file and refreshes; a read-only folder has none', async () => {
  const u = userEvent.setup();
  const home = await makeHome();
  const file = join(home, 'outputs/acme/Solo_square_30fps.gif');
  const fake = fakeAfe({ roots: { work: { path: home } } });
  show(CreationsPage, fake);
  const card = await screen.findByRole('article', { name: 'Solo_square_30fps.gif' });
  await pickAction(u, card, 'Delete…');
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  expect(existsSync(file)).toBe(true);
  await pickAction(u, card, 'Delete…');
  fake.roots.work!.fail = 503;
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  expect((await within(screen.getByRole('dialog')).findByRole('alert')).textContent).toMatch(/offline/);
  fake.roots.work!.fail = undefined;
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByRole('article', { name: 'Solo_square_30fps.gif' })).toBeNull());
  expect(fake.removed).toEqual(['outputs/acme/Solo_square_30fps.gif']);
  expect(screen.getByText('2 files')).toBeTruthy();
  cleanup();
  show(CreationsPage, fakeAfe({ roots: { work: { path: home, mode: 'read' } } }));
  const other = (await screen.findAllByRole('article'))[0]!;
  await u.click(within(other).getByRole('button', { name: /^Actions for/ }));
  expect(within(other).queryByRole('menuitem', { name: 'Delete…' })).toBeNull();
});

test('private creations say they go with the chat; a brand moves with the assistant, everything with AFE when it can', async () => {
  const u = userEvent.setup();
  const chat = await chatHome();
  const moves: object[] = [];
  const fake = fakeAfe({ chats: { c1: chat }, moveFiles: async (options) => (moves.push(options), { moved: true }) });
  show(CreationsPage, fake);
  expect(await screen.findByText(/private to one chat and are deleted with it/)).toBeTruthy();
  expect(screen.getByRole('option', { name: /^Private to a chat: acme, zen/ })).toBeTruthy();
  await u.click(await screen.findByRole('button', { name: 'Move everything to a folder' }));
  expect(moves).toEqual([{ chatId: 'c1', path: 'outputs/motion' }]);
  expect(fake.asked).toEqual([]);
  await screen.findByText('3 files');
  await u.selectOptions(screen.getByRole('combobox', { name: 'Brand' }), 'Acme');
  await u.click(screen.getByRole('button', { name: 'Move Acme to a folder' }));
  expect(moves).toHaveLength(1);
  expect(fake.asked[0]!.note).toContain(`Home: ${join(chat, 'outputs/motion')}`);
  expect(fake.asked[0]!.note).toContain('just move <this home> <new home> acme');
  cleanup();
  const older = fakeAfe({ chats: { c1: chat } });
  show(CreationsPage, older);
  await u.click(await screen.findByRole('button', { name: 'Move everything to a folder' }));
  expect(older.asked[0]!.text).toBe('Move all these creations to a folder I keep.');
});

test('a failed move is told', async () => {
  const u = userEvent.setup();
  const fake = fakeAfe({ chats: { c1: await chatHome() }, moveFiles: async () => Promise.reject(new Error('disk full')) });
  show(CreationsPage, fake);
  await u.click(await screen.findByRole('button', { name: 'Move everything to a folder' }));
  await waitFor(() => expect(fake.toasts).toEqual(['This did not work: disk full']));
});

test('nothing yet, an added folder, an offline folder and a failure each have their own state', async () => {
  const u = userEvent.setup();
  const home = await makeHome();
  const fake = fakeAfe({ request: () => void (fake.roots.work = { path: home }) });
  show(CreationsPage, fake);
  expect(await screen.findByText(/No creations yet/)).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Add folder' }));
  expect(await screen.findByText('3 files')).toBeTruthy();
  cleanup();
  show(CreationsPage, fakeAfe({ roots: { far: { path: home, fail: 503 }, work: { path: home } } }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/far: .*offline/);
  expect(await screen.findByText('3 files')).toBeTruthy();
  cleanup();
  const broken = fakeAfe();
  broken.afe.files.roots = async () => Promise.reject(new Error('no server'));
  show(CreationsPage, broken);
  expect((await screen.findByRole('alert')).textContent).toMatch(/no server/);
  broken.afe.files.roots = fakeAfe({ roots: { work: { path: home } } }).afe.files.roots;
  await u.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByText(/no server/)).toBeNull());
});

test('the tool starts on the project, then the chat, and reads again when a reply ends', async () => {
  const [project, chat] = [await makeHome(), await chatHome()];
  let reaction: { trigger: string; seq: number } | null = null;
  const options = { roots: { chat: { path: project } }, chats: { c1: chat }, chatId: 'c1', reaction: () => reaction };
  const fake = fakeAfe(options);
  const { rerender } = show(CreationsTool, fake);
  expect(await screen.findByText('3 files')).toBeTruthy();
  expect(within(screen.getByRole('combobox', { name: 'Folder' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['This project', 'This chat (private)']);
  await render(project, 'outputs/New_square_30fps.mp4', { scene: 'animations/plain/scene.ts' });
  reaction = { trigger: 'done', seq: 1 };
  await rerender({ afe: { ...fake.afe } } as never);
  expect(await screen.findByText('4 files')).toBeTruthy();
});

test('opened during a reply, the list shows at once and is read again when the reply ends', async () => {
  const project = await makeHome();
  let reaction = { trigger: 'working', seq: 1 };
  const fake = fakeAfe({ roots: { chat: { path: project } }, chatId: 'c1', reaction: () => reaction });
  const { rerender } = show(CreationsTool, fake);
  expect(await screen.findByText('3 files')).toBeTruthy();
  await render(project, 'outputs/New_square_30fps.mp4', { scene: 'animations/plain/scene.ts' });
  reaction = { trigger: 'done', seq: 2 };
  await rerender({ afe: { ...fake.afe } } as never);
  expect(await screen.findByText('4 files')).toBeTruthy();
});

test('the block shows several renders and explains a bad path without hiding the others', async () => {
  const chat = await chatHome();
  const fake = fakeAfe({ chats: { c1: chat }, chatId: 'c1' });
  const own = 'outputs/motion/outputs/acme/';
  show(CreationsShow as never, fake, { paths: [`${own}Solo_square_30fps.gif`, `${own}none.mp4`, '../../etc/passwd', 7] });
  expect(await screen.findByRole('article', { name: 'Solo_square_30fps.gif' })).toBeTruthy();
  const alerts = screen.getAllByRole('alert').map((a) => a.textContent);
  expect(alerts).toHaveLength(3);
  expect(alerts[0]).toContain(`${own}none.mp4 is not there`);
  expect(alerts[1]).toMatch(/needs the paths/);
  cleanup();
  for (const props of [{}, { paths: 'x' }, { paths: [] }, undefined]) {
    show(CreationsShow as never, fake, props);
    expect((await screen.findByRole('alert')).textContent).toMatch(/needs the paths/);
    cleanup();
  }
});
