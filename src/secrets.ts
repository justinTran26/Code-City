/**
 * Secret codes: the Konami code, and a few things the search box answers that
 * are not files. Pure functions, so the rules are easy to test. App.tsx and
 * SearchBox.tsx do the listening.
 */

/** Something that happens in the city when a secret is found. */
export type SecretEffect = 'fireworks' | 'friday' | 'monday'

export type SecretReply = { text: string; effect?: SecretEffect }

/** Up, up, down, down, left, right, left, right, B, A: as `KeyboardEvent.code` values. */
export const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA']

/**
 * How far into the Konami code the user is after pressing `code`, given how
 * far they were before. It is complete when the answer equals KONAMI.length.
 */
export function konamiProgress(progress: number, code: string): number {
  if (code === KONAMI[progress]) return progress + 1
  // A third "up" in a row still leaves two ups entered.
  if (code === 'ArrowUp' && progress === 2) return 2
  return code === KONAMI[0] ? 1 : 0
}

const REPLIES: [matches: RegExp, reply: SecretReply][] = [
  [/^42$/, { text: 'This is the answer. No person knows the question.' }],
  [/^sudo( .*)?$/, { text: 'You do not have permission.' }],
  [/^rm -rf( .*)?$/, { text: 'The app did not delete files. You cannot change this city.' }],
  [/^hello,? world!?$/, { text: 'Hello, developer.', effect: 'fireworks' }],
  [/^(fireworks|party)$/, { text: 'Here are your fireworks.', effect: 'fireworks' }],
  [/^friday$/, { text: 'It is Friday now. The rockets stay on the ground. Enter "monday" to let them fly.', effect: 'friday' }],
  [/^monday$/, { text: 'It is Monday now. The rockets can fly.', effect: 'monday' }],
  [/^xyzzy$/, { text: 'Nothing occurs.' }],
  [/^(:q!?|:wq|vim|exit vim)$/, { text: 'You cannot use :q here. Stay in the city.' }],
  [/^git blame$/, { text: 'You did it. It is always you.' }],
  [/^(418|teapot|coffee)$/, { text: '418: I am a teapot.' }],
  [/^(konami|konami code)$/, { text: 'Up, up, down, down, left, right, left, right, B, A.' }],
  [/^easter eggs?$/, { text: 'Find the whales, ghosts, rockets and aliens. Enter "friday". Then enter the Konami code.' }],
]

/** Added to the reply of a word that sets off fireworks, while the animation is off. */
export const START_TO_SEE = 'Start the animation to see the fireworks.'

/** What the search box says to a query that is a secret word, or null for an ordinary search. */
export function secretReply(query: string): SecretReply | null {
  const asked = query.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!asked) return null
  return REPLIES.find(([matches]) => matches.test(asked))?.[1] ?? null
}
