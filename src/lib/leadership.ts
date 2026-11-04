/** CORTEX posts in display order; any other title sorts after these. */
export const LEADERSHIP_POSTS = [
  "President",
  "Vice President",
  "Junior President",
  "Junior Vice President",
  "Chief Coordinator",
  "Faculty Coordinator",
  "Web Development Lead",
  "AI/ML Lead",
  "DSA Lead",
  "Event Management Lead",
];
const POST_RANK = new Map(LEADERSHIP_POSTS.map((post, i) => [post.toLowerCase(), i]));

export function titleRank(title: string) {
  return POST_RANK.get(title.trim().toLowerCase()) ?? LEADERSHIP_POSTS.length;
}
