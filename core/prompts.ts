/** What the actions send to the assistant: a clean sentence (`text`), and the paths and commands for the assistant only (`note`). */
import type { Creation } from "./creations.ts";
import type { Source, T } from "./places.ts";

export type Message = { text: string; note: string };
export type Action = "again" | "change" | "formats";

/** AFE refuses a longer note. */
const NOTE_MAX = 2000;
const message = (text: string, lines: string[]): Message => ({ text, note: lines.join("\n").slice(0, NOTE_MAX) });

export function actionMessage(t: T, action: Action, creation: Creation, where: Pick<Source, "full">, home: string): Message {
  const { made } = creation;
  const lines = [
    t("motion.note.home", { path: where.full(home) }),
    t("motion.note.file", { path: home ? creation.path.slice(home.length + 1) : creation.path }),
  ];
  if (made) {
    lines.push(t("motion.note.scene", { file: made.scene, scene: made.class }));
    const options = [
      `kind ${made.kind}`,
      ...(made.brand === undefined ? [] : [`--brand ${made.brand}`]), ...(made.palette === undefined ? [] : [`--palette ${made.palette}`]),
      ...(made.format === undefined ? [] : [`--format ${made.format}`]), ...(made.fps === undefined ? [] : [`--fps ${made.fps}`]),
      ...(made.draft ? ["--draft"] : []), ...(made.kind === "still" ? ["--still"] : []), ...(made.at === undefined ? [] : [`--at ${made.at}`]),
    ];
    lines.push(t("motion.note.options", { options: options.join(", ") }));
  } else lines.push(t("motion.note.noRecord"));
  lines.push(t(`motion.note.${action}`));
  return message(t(`motion.prompt.${action}`, { name: creation.name }), lines);
}

/** `brand` null: everything of the home. */
export const moveMessage = (t: T, brand: { slug: string; name: string } | null, where: Pick<Source, "full">, home: string): Message =>
  message(brand ? t("motion.prompt.moveBrand", { brand: brand.name }) : t("motion.prompt.moveAll"), [
    t("motion.note.home", { path: where.full(home) }),
    t(brand ? "motion.note.moveBrand" : "motion.note.moveAll", { brand: brand?.slug ?? "" }),
    t("motion.note.target"),
  ]);
