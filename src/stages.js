// The eight hand-built stages. Each one is pure data, so the game, the tests and (later)
// any tool that drafts new stages all read the same shape.
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  penta: [0, 2, 4, 7, 9],
  minpenta: [0, 3, 5, 7, 10],
};
export const SCALE_NAMES = {
  major: 'Major', minor: 'Minor', dorian: 'Dorian', lydian: 'Lydian',
  penta: 'Major pentatonic', minpenta: 'Minor pentatonic',
};
// The environments a stage can pass through (built in realms.js). One per wave, plus a lair
// for the guardian; a portal opens whenever the next one differs.
export const REALMS = ['conduit', 'hall', 'horizon', 'canyon', 'orrery', 'prism', 'goo', 'drift', 'kelp', 'trench', 'moonpool', 'grove', 'undergrowth', 'clearing', 'nave', 'lake', 'belltower', 'cloudsea', 'starfield', 'moonrise', 'market', 'canal', 'plaza', 'lavariver', 'caldera', 'heart', 'lagoon', 'datarain', 'circuit', 'kernel'];
// Each world's senses (stage.sense): its band (audio.js), what drifts past instead of light streaks,
// how its shots and lock-on rings look, how the camera moves and the font on screen. Hayden asked for
// the shared technology theme to go, so every world becomes its own sensory experience; a world without
// a sense keeps the original electronic look and sound (Cipher keeps it on purpose).
export const SENSE = {
  band: ['synth', 'reef', 'grove', 'glass', 'lullaby', 'jazz', 'taiko', 'jelly', 'chip'],
  motes: ['streaks', 'snow', 'petals', 'rain', 'ash', 'bubbles'],
  shot: ['beam', 'bubble', 'seed', 'shard', 'star', 'lantern', 'ember', 'drop', 'packet'],
  reticle: ['diamond', 'bubble', 'leaf', 'flake', 'star', 'lantern', 'flame', 'drop', 'glitch'],
};
export const SHAPES = ['orb', 'cube', 'star', 'jelly', 'ring', 'petal'];
// The four shared patterns, then two of each world's own (Hayden, Dec 14: "more unique enemies and patterns").
// A wave can mix two patterns as 'a+b'; they take turns, six notes at a time.
export const PATTERNS = ['rain', 'stream', 'spiral', 'bloom',
  'school', 'swell', 'canopy', 'creeper', 'crystal', 'avalanche', 'constellation', 'eclipse',
  'conga', 'crosswalk', 'geyser', 'fissure', 'grid', 'scanline', 'drip', 'marble'];
// Living worlds (built in life.js): each world has its own creatures moving to the beat outside
// the play area, and one big set piece that happens once a ride, as the third wave starts.
export const CREATURES = ['fish', 'firefly', 'glassbird', 'satellite', 'drone', 'cinder', 'packet', 'bubble', 'moth'];
// Each world's own enemy (moves in rules.js sigMove, looks in world.js). One kind per world, so every
// world plays a little differently, not just looks different.
export const ENEMIES = {
  splitter: 'Twin jelly: splits in two when popped',
  bloomer: 'Bud: bursts into three if you let it get close',
  shell: 'Frost shell: two locks, and popping it slows everything else',
  orbiter: 'Moonlet: circles as it comes, hard to pin down',
  blinker: 'Strobe: only lockable on the beat',
  flare: 'Flare: speeds up, and hurts if it gets past',
  glitch: 'Glitch: jumps to a new spot every beat',
  drop: 'Goo drop: bounces on every beat, squashing as it lands',
  // Each world's two newer enemies (stage.foes): the first joins in wave 2, the second in wave 3.
  eel: 'Eel: four segments weaving through the water',
  puffer: 'Puffer: puffs up on the beat; pop it puffed for double points',
  vine: 'Vine: a chain of buds curling toward you',
  dandelion: 'Dandelion: pop it and its fluff drifts off as five more notes',
  snowflake: 'Snowflake: drifts down, swaying as it spins',
  icicle: 'Icicle: drops from above, and hurts if it gets past',
  comet: 'Comet: streaks across fast, trailing its tail',
  binary: 'Binary stars: circle each other; pop one and the other races',
  umbrella: 'Umbrella: shut except on beats two and four',
  dancers: 'Dancers: a pair stepping apart on the swung off-beat',
  bomb: 'Lava bomb: thrown up from below, then falls back',
  swarm: 'Cinder swarm: five sparks that scatter when one is hit',
  firewall: 'Firewall: the front pair shields the back pair',
  worm: 'Worm: a chain that moves one square every beat',
  bubble: 'Bubble: floats up; pop it to free the note inside',
  gummy: 'Gummy twins: stretch apart and snap back on the beat',
};
export const PIECES = ['leviathan', 'bloom', 'aurora', 'meteors', 'skytrain', 'eruption', 'glitch', 'melt', 'lanterns'];

// Which way the camera faces during a wave, as yaw (turning left/right) and pitch (up/down)
// in radians. Enemies in that wave come from the direction you are facing: from the walls,
// from above, or catching up from behind. Guardians are always faced head-on.
export const VIEWS = {
  ahead: { yaw: 0, pitch: 0 },
  right: { yaw: 1.15, pitch: 0.05 },
  left: { yaw: -1.15, pitch: 0.05 },
  up: { yaw: 0.3, pitch: 0.55 },
  behind: { yaw: Math.PI, pitch: 0.06 },
};

// palette: [background, primary, accent, light]. bpm sets both the song and how fast
// targets fly in, so the stages climb in tempo from Tidal to Ember.
export const STAGES = [
  { id: 'tidal', enemy: 'splitter', foes: ['eel', 'puffer'], life: { creature: 'fish', piece: 'leviathan' },
    // The deep dive: kelp forest, then a coral trench, then the moonlit pool where the Lantern Mother waits.
    sense: { band: 'reef', motes: 'snow', shot: 'bubble', reticle: 'bubble', bob: 1, current: 1, font: 'Comfortaa' }, name: 'Tidal', line: 'A reef that glows at midnight, breathing in slow minor tones.', boss: 'The Lantern Mother',
    palette: ['#03201f', '#19c3b1', '#ff7a59', '#f4f1e6'], scale: 'minpenta', bpm: 96, root: 50, shapes: ['jelly', 'orb'], waves: ['rain+school', 'stream+swell', 'school+bloom', 'swell+spiral'], views: ['ahead', 'right', 'left', 'ahead'], realms: ['kelp', 'kelp', 'trench', 'trench'], lair: 'moonpool' },
  { id: 'verdant', enemy: 'bloomer', foes: ['vine', 'dandelion'], life: { creature: 'firefly', piece: 'bloom' },
    // The living forest: the grove of giant trunks, the undergrowth (beetle-sized among the grass), then the
    // clearing where the First Seed waits. Targets you miss take root and sprout again further down the path.
    sense: { band: 'grove', motes: 'petals', shot: 'seed', reticle: 'leaf', bob: 0.4, sprout: true, font: 'Fraunces' }, name: 'Verdant', line: 'A forest growing in fast-forward, every petal a bright chord.', boss: 'The First Seed',
    palette: ['#0a1a0c', '#5fd36a', '#ff8fb1', '#f5fbe9'], scale: 'penta', bpm: 104, root: 55, shapes: ['petal', 'orb'], waves: ['bloom+canopy', 'rain+creeper', 'canopy+spiral', 'creeper+stream'], views: ['ahead', 'left', 'up', 'right'], realms: ['grove', 'grove', 'undergrowth', 'undergrowth'], lair: 'clearing' },
  { id: 'frost', enemy: 'shell', foes: ['snowflake', 'icicle'], life: { creature: 'glassbird', piece: 'aurora' },
    // The ice cathedral: the nave of ice columns and icicle arches, the frozen lake under the aurora, then the
    // bell tower where the Glass Bell waits. A full lock of eight shatters the next target along in a chain.
    sense: { band: 'glass', motes: 'snow', shot: 'shard', reticle: 'flake', bob: 0.5, shatter: true, font: 'Cinzel' }, name: 'Frost', line: 'An ice cathedral ringing like struck glass.', boss: 'The Glass Bell',
    palette: ['#0a1620', '#9fe3ff', '#c7b8ff', '#ffffff'], scale: 'lydian', bpm: 110, root: 57, shapes: ['cube', 'star'], waves: ['stream+crystal', 'spiral+avalanche', 'crystal+rain', 'avalanche+bloom'], views: ['ahead', 'right', 'behind', 'left'], realms: ['nave', 'nave', 'lake', 'lake'], lair: 'belltower' },
  { id: 'orbit', enemy: 'orbiter', foes: ['comet', 'binary'], life: { creature: 'satellite', piece: 'meteors' },
    // The storybook night: the cloud sea under paper stars, the star field of drawn constellations, then the
    // moonrise. Locked targets join up as a constellation, and five or more in one volley score a bonus.
    sense: { band: 'lullaby', motes: 'snow', shot: 'star', reticle: 'star', bob: 0.6, constellation: true, font: 'Cormorant Garamond' }, name: 'Orbit', line: 'Rings of light circling a sleeping planet.', boss: 'The Sleeping Moon',
    palette: ['#060a1f', '#5b8cff', '#ffd36e', '#f2f4ff'], scale: 'lydian', bpm: 116, root: 53, shapes: ['ring', 'star'], waves: ['spiral+constellation', 'bloom+eclipse', 'constellation+stream', 'eclipse+rain'], views: ['up', 'left', 'behind', 'right'], realms: ['cloudsea', 'cloudsea', 'starfield', 'starfield'], lair: 'moonrise' },
  { id: 'neon', enemy: 'blinker', foes: ['umbrella', 'dancers'], life: { creature: 'moth', piece: 'lanterns' },
    // The rainy night market: lantern-hung lanes of food stalls, a canal with lantern boats under little
    // bridges, then the lantern plaza. Late-night jazz in the rain, and the whole band swings, shots too.
    sense: { band: 'jazz', motes: 'rain', shot: 'lantern', reticle: 'lantern', bob: 0.3, swing: 0.3, font: 'Playfair Display' }, name: 'Neon', line: 'Rain over a city that hums in the dark.', boss: 'The Lantern Keeper',
    palette: ['#120818', '#ff3d9a', '#2ee6d6', '#fbefff'], scale: 'dorian', bpm: 124, root: 48, shapes: ['cube', 'ring'], waves: ['rain+conga', 'spiral+crosswalk', 'conga+stream', 'crosswalk+bloom'], views: ['ahead', 'behind', 'right', 'left'], realms: ['market', 'market', 'canal', 'canal'], lair: 'plaza' },
  { id: 'ember', enemy: 'flare', foes: ['bomb', 'swarm'], life: { creature: 'cinder', piece: 'eruption' },
    // Inside the volcano: the lava river gorge, the caldera with its lava falls, then the magma heart. Taiko
    // and brass, anvil shots, the camera shaking on the beat, and some targets burst up out of the lava.
    sense: { band: 'taiko', motes: 'ash', shot: 'ember', reticle: 'flame', shake: 0.6, erupt: true, font: 'Alfa Slab One' }, name: 'Ember', line: 'A volcano singing its loudest song.', boss: 'The Magma Choir',
    palette: ['#1c0904', '#ff5a1f', '#ffc23d', '#fff1dc'], scale: 'dorian', bpm: 132, root: 52, shapes: ['star', 'petal'], waves: ['stream+geyser', 'bloom+fissure', 'geyser+spiral', 'fissure+rain'], views: ['right', 'behind', 'left', 'up'], realms: ['lavariver', 'lavariver', 'caldera', 'caldera'], lair: 'heart' },
  // Hayden asked for a cyberpunk world built around #570CEE, then "a smidge more purple": #6A0CEE.
  // It is the fastest stage, so it comes last; acid lime keeps it apart from Neon's pink and teal.
  // Cipher is the one world that keeps the technology theme, and leans into it: its own data-rain, circuit
  // and kernel realms, a crushed chip band, packet shots, glitch lock boxes and a screen that glitches on kills.
  { id: 'cipher', enemy: 'glitch', foes: ['firewall', 'worm'], life: { creature: 'packet', piece: 'glitch' },
    sense: { band: 'chip', motes: 'streaks', shot: 'packet', reticle: 'glitch', glitch: true, font: 'VT323' }, name: 'Cipher', line: 'A city made of circuitry, running hot in violet.', boss: 'The Glitch Regent',
    palette: ['#0d0420', '#6a0cee', '#c6ff3d', '#f3eaff'], scale: 'minor', bpm: 140, root: 46, shapes: ['cube', 'star'], waves: ['stream+grid', 'rain+scanline', 'grid+bloom', 'scanline+spiral'], views: ['ahead', 'up', 'right', 'behind'], realms: ['datarain', 'datarain', 'circuit', 'circuit'], lair: 'kernel' },
  // Hayden shared a picture of a pastel dreamscape made of iridescent goo and asked for a world like it.
  // The only daylight world: it rides through its own two realms (the goo sea and the drip isles) under
  // a bright sky, so its background colour is only the fallback and the enemies wear hot pink to stand out.
  // Its sound and feel (Hayden's one-world-one-sense plan): a bubbly, squishy band, bubbles rising, goo-drop
  // shots, a camera that bounces like jelly on the beat and targets that squish when hit. It now stays in its
  // own goo realms the whole ride instead of passing through the shared tech ones.
  { id: 'opal', enemy: 'drop', foes: ['bubble', 'gummy'], life: { creature: 'bubble', piece: 'melt' },
    sense: { band: 'jelly', motes: 'bubbles', shot: 'drop', reticle: 'drop', jelly: 0.7, squish: true, font: 'Fredoka' }, name: 'Opal', line: 'A melting candy sky, where everything drips in rainbows.', boss: 'The Molten Pearl',
    palette: ['#10264a', '#8f7dff', '#ff5fc8', '#fff4cc'], scale: 'major', bpm: 146, root: 55, shapes: ['orb', 'ring'], waves: ['bloom+drip', 'spiral+marble', 'drip+rain', 'marble+stream'], views: ['ahead', 'up', 'behind', 'right'], realms: ['goo', 'goo', 'drift', 'drift'], lair: 'lagoon' },
];

// Returns a list of problems with a stage, empty when it is playable. The tests run every
// stage through this, and anything that generates stages later must pass it too.
export function validateStage(s) {
  const bad = [];
  const hex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  if (!s || typeof s !== 'object') return ['not an object'];
  if (!s.id || !/^[a-z0-9-]+$/.test(s.id)) bad.push('id');
  if (!s.name || s.name.length > 40) bad.push('name');
  if (!Array.isArray(s.palette) || s.palette.length !== 4 || !s.palette.every(hex)) bad.push('palette');
  else if (luminance(s.palette[0]) > 0.22) bad.push('background too light for the glow to read');
  if (!SCALES[s.scale]) bad.push('scale');
  if (!(s.bpm >= 80 && s.bpm <= 150)) bad.push('bpm');
  if (!(s.root >= 45 && s.root <= 60)) bad.push('root');
  if (!Array.isArray(s.shapes) || !s.shapes.length || !s.shapes.every(x => SHAPES.includes(x))) bad.push('shapes');
  if (!Array.isArray(s.waves) || s.waves.length !== 4 || !s.waves.every(x => typeof x === 'string' && x.split('+').length <= 2 && x.split('+').every(p => PATTERNS.includes(p)))) bad.push('waves');
  if (!Array.isArray(s.views) || s.views.length !== 4 || !s.views.every(x => VIEWS[x])) bad.push('views');
  if (!Array.isArray(s.realms) || s.realms.length !== 4 || !s.realms.every(x => REALMS.includes(x))) bad.push('realms');
  if (!REALMS.includes(s.lair)) bad.push('lair');
  if (!s.boss) bad.push('boss');
  // Life is optional (a drafted stage can leave it out), but when given it must name real kinds.
  if (s.enemy && !ENEMIES[s.enemy]) bad.push('enemy');
  if (s.foes !== undefined && (!Array.isArray(s.foes) || s.foes.length > 2 || !s.foes.every(x => ENEMIES[x]))) bad.push('foes');
  if (s.life && (!CREATURES.includes(s.life.creature) || !PIECES.includes(s.life.piece))) bad.push('life');
  if (s.sense) {
    for (const k of Object.keys(SENSE)) if (s.sense[k] !== undefined && !SENSE[k].includes(s.sense[k])) bad.push('sense.' + k);
    if (s.sense.bob !== undefined && !(s.sense.bob >= 0 && s.sense.bob <= 2)) bad.push('sense.bob');
    if (s.sense.constellation !== undefined && typeof s.sense.constellation !== 'boolean') bad.push('sense.constellation');
    if (s.sense.shatter !== undefined && typeof s.sense.shatter !== 'boolean') bad.push('sense.shatter');
    if (s.sense.sprout !== undefined && typeof s.sense.sprout !== 'boolean') bad.push('sense.sprout');
    if (s.sense.swing !== undefined && !(s.sense.swing >= 0 && s.sense.swing <= 0.5)) bad.push('sense.swing');
    if (s.sense.shake !== undefined && !(s.sense.shake >= 0 && s.sense.shake <= 1)) bad.push('sense.shake');
    if (s.sense.erupt !== undefined && typeof s.sense.erupt !== 'boolean') bad.push('sense.erupt');
    if (s.sense.jelly !== undefined && !(s.sense.jelly >= 0 && s.sense.jelly <= 1)) bad.push('sense.jelly');
    if (s.sense.squish !== undefined && typeof s.sense.squish !== 'boolean') bad.push('sense.squish');
    if (s.sense.glitch !== undefined && typeof s.sense.glitch !== 'boolean') bad.push('sense.glitch');
    if (s.sense.current !== undefined && !(s.sense.current >= 0 && s.sense.current <= 2)) bad.push('sense.current');
  }
  return bad;
}

export function luminance(h) {
  const n = parseInt(h.slice(1), 16);
  return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
}
