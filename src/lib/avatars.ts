// Profile photos: an uploaded image (/media/...) or one of our own illustrated avatars in public/avatars.
// Shared by the profile schema (server) and the photo picker (client).

const NAMES = [
  "Short dark hair, black top", "Curly hair, red top", "Long auburn hair, glasses", "Headscarf, cream top",
  "Afro, olive top", "Hair bun, red top", "Buzz cut and beard", "Blonde bob",
  "Side part, glasses, collared shirt", "Ponytail, navy top", "Short hair and beard", "Grey hair, glasses and beard",
];

/** The illustrated avatars anyone can pick. Exact paths only: users can never point avatarUrl at an SVG of their own. */
export const AVATAR_PRESETS = NAMES.map((name, i) => ({ src: `/avatars/a${String(i + 1).padStart(2, "0")}.svg`, name }));

const MEDIA = /^\/media\/[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/;

/** A value allowed in Profile.avatarUrl: our own uploaded media, or one of the presets. */
export const isAvatarPath = (v: string) => MEDIA.test(v) || AVATAR_PRESETS.some((p) => p.src === v);
