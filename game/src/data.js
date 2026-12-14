// Tideglass Angler — data: species, waters, tackle, quests.
// Every name here is invented for this game. A species carries its habits with it:
// where it lives, when it feeds, what bait it cannot resist, and how hard it fights.

export const RARITY = [
  { id: 0, name: 'Common',    color: '#b8c7c9', stars: 1 },
  { id: 1, name: 'Uncommon',  color: '#7fd08a', stars: 2 },
  { id: 2, name: 'Rare',      color: '#5fb4e8', stars: 3 },
  { id: 3, name: 'Epic',      color: '#c792ea', stars: 4 },
  { id: 4, name: 'Legendary', color: '#ffc857', stars: 5 },
];

// zones: 0 Willow Pond, 1 Ember River, 2 Moonlit Bay
// active: [fromHour, toHour] feeding window (wraps midnight when from > to)
// bait: preferred bait id (big curiosity bonus), fight: 0..1 strength, shy: spookiness
export const SPECIES = [
  { id:'mottle',   name:'Mottled Minnow',   zone:0, rarity:0, kg:[0.04,0.3],  cm:[6,14],   price:4,   fight:0.08, shy:0.2, active:[5,21],  bait:'crumb',  hue:95,  body:'#9db87a', belly:'#e6efc8', fin:'#6f8f4e', pattern:'spots',  blurb:'The pond’s gossip. Always first to the crumb, always last to learn.' },
  { id:'sunperch', name:'Sunperch',         zone:0, rarity:0, kg:[0.2,0.9],   cm:[12,26],  price:9,   fight:0.22, shy:0.3, active:[7,19],  bait:'worm',   hue:38,  body:'#e8a94e', belly:'#ffe3ae', fin:'#c97b2d', pattern:'bands',  blurb:'Wears the afternoon on its flank and fights like it owns the reeds.' },
  { id:'reedpike', name:'Reed Pike',        zone:0, rarity:1, kg:[0.8,3.4],   cm:[35,72],  price:26,  fight:0.48, shy:0.55,active:[5,10],  bait:'spinner',hue:130, body:'#5d8a5a', belly:'#d9e8c9', fin:'#3d6140', pattern:'stripe', blurb:'An ambush with a heartbeat. Dawn is when it forgets to be patient.' },
  { id:'pondkoi',  name:'Pond Koi',         zone:0, rarity:2, kg:[1.2,4.5],   cm:[30,58],  price:64,  fight:0.4,  shy:0.8, active:[9,17],  bait:'corn',   hue:14,  body:'#f2ede4', belly:'#ffffff', fin:'#e4572e', pattern:'patch',  blurb:'Somebody’s escaped ornament, now pond royalty. It inspects every offering twice.' },
  { id:'gloamcat', name:'Gloam Catfish',    zone:0, rarity:2, kg:[2.0,7.5],   cm:[45,95],  price:78,  fight:0.62, shy:0.5, active:[19,4],  bait:'worm',   hue:262, body:'#5a5570', belly:'#a49fc0', fin:'#3c3850', pattern:'plain',  blurb:'Whiskers first, questions never. It surfaces only when the lanterns do.' },
  { id:'embertrout',name:'Ember Trout',     zone:1, rarity:1, kg:[0.4,1.8],   cm:[22,45],  price:34,  fight:0.5,  shy:0.65,active:[6,11],  bait:'fly',    hue:18,  body:'#d97b4f', belly:'#ffd9b0', fin:'#a34a28', pattern:'spots',  blurb:'A coal that learned to swim upstream. Takes a dry fly like a dare.' },
  { id:'rapidbass',name:'Rapid Bass',       zone:1, rarity:1, kg:[0.7,3.0],   cm:[28,55],  price:40,  fight:0.58, shy:0.45,active:[8,20],  bait:'spinner',hue:160, body:'#4f8a7a', belly:'#cfe8d8', fin:'#2f5f52', pattern:'bands',  blurb:'Lives where the current argues loudest and hits like the verdict.' },
  { id:'glassling',name:'Glassling',        zone:1, rarity:2, kg:[0.15,0.6],  cm:[10,22],  price:88,  fight:0.3,  shy:0.9, active:[17,22], bait:'fly',    hue:195, body:'#bfe3ea', belly:'#f2fbfd', fin:'#7fb8c9', pattern:'plain',  blurb:'Nearly transparent, entirely vain. Dusk light is its mirror.' },
  { id:'stonejaw', name:'Stonejaw',         zone:1, rarity:3, kg:[3.5,11],    cm:[55,110], price:190, fight:0.8,  shy:0.6, active:[4,8],   bait:'spinner',hue:30,  body:'#8a7a63', belly:'#d8cbb2', fin:'#5f5240', pattern:'patch',  blurb:'Old river muscle. When it runs, the whole bank hears about it.' },
  { id:'tideperch',name:'Tide Perch',       zone:2, rarity:0, kg:[0.3,1.2],   cm:[16,34],  price:16,  fight:0.3,  shy:0.3, active:[6,22],  bait:'shrimp', hue:205, body:'#6fa8c9', belly:'#dceef7', fin:'#42708f', pattern:'bands',  blurb:'The bay’s welcome committee. Polite, plentiful, surprisingly strong.' },
  { id:'lanternfish',name:'Lanternfish',    zone:2, rarity:2, kg:[0.5,2.2],   cm:[20,48],  price:120, fight:0.45, shy:0.7, active:[20,3],  bait:'shrimp', hue:48,  body:'#3a4a6b', belly:'#8fb4d8', fin:'#22304d', pattern:'glow',   blurb:'Carries its own porch light. On moonless nights the bay is dotted with them.' },
  { id:'sailfin',  name:'Sailfin Marlin',   zone:2, rarity:3, kg:[8,32],      cm:[120,240],price:340, fight:0.92, shy:0.75,active:[9,16],  bait:'spinner',hue:222, body:'#33507e', belly:'#cfe0f2', fin:'#1d3357', pattern:'stripe', blurb:'A flagpole with opinions. Hooking one is a negotiation, not a catch.' },
  { id:'moonmoth', name:'Moonmoth Ray',     zone:2, rarity:3, kg:[4,15],      cm:[80,160], price:280, fight:0.7,  shy:0.85,active:[21,2],  bait:'shrimp', hue:275, body:'#6b5a8a', belly:'#d9cfee', fin:'#463a61', pattern:'spots',  blurb:'It glides under the surface like a slow thought, wings edged in silver.' },
  { id:'oldglass', name:'Old Glassback',    zone:2, rarity:4, kg:[18,55],     cm:[160,310],price:950, fight:1.0,  shy:0.95,active:[0,4],   bait:'fly',    hue:180, body:'#9fd8d2', belly:'#eafffb', fin:'#4f9a94', pattern:'glow',   blurb:'The bay’s founding rumor. One angler in a generation gets to argue with it.' },
];

export const ZONES = [
  { id:0, name:'Willow Pond',  unlock:0,   depth:'shallow', desc:'Reeds, lily pads and forgiving fish. Learn the water here.',
    sky:['#8fd0e8','#cdeef2','#fdf3d8'], water:['#3f8f8a','#1f5f63'], hill:'#5d8a6a', hill2:'#41684e' },
  { id:1, name:'Ember River',  unlock:220, depth:'current', desc:'Fast water, faster trout. The current pushes your bobber downstream.',
    sky:['#f2b183','#f7d9b0','#fdeed3'], water:['#4f7f96','#274b63'], hill:'#7a6a52', hill2:'#574a38' },
  { id:2, name:'Moonlit Bay',  unlock:650, depth:'deep',    desc:'Open salt water. Big shadows cruise the drop-off after dark.',
    sky:['#7fb2d9','#c3dcee','#eef6ee'], water:['#2f6f9f','#173f63'], hill:'#3f5a6e', hill2:'#2a4054' },
];

export const RODS = [
  { id:'twig',    name:'Willow Twig',    price:0,    reel:1.0,  safe:0.62, cast:0.8,  desc:'A bent branch and optimism.' },
  { id:'bamboo',  name:'Bamboo Rod',     price:90,   reel:1.15, safe:0.68, cast:0.9,  desc:'Light, honest, forgiving.' },
  { id:'carbon',  name:'Carbon Rod',     price:260,  reel:1.32, safe:0.74, cast:1.0,  desc:'Feels a nibble through your elbows.' },
  { id:'tideglass',name:'Tideglass Rod', price:620,  reel:1.52, safe:0.8,  cast:1.12, desc:'Woven glass that sings under load.' },
  { id:'moonreel',name:'Moonreel',       price:1400, reel:1.78, safe:0.86, cast:1.25, desc:'The reel hums in a key only fish respect.' },
];

export const BAITS = [
  { id:'crumb',   name:'Bread Crumb', price:1,  desc:'Pond fish cannot resist.' },
  { id:'worm',    name:'Garden Worm', price:2,  desc:'The classic. Everything notices.' },
  { id:'corn',    name:'Sweet Corn',  price:3,  desc:'Koi candy.' },
  { id:'fly',     name:'Dry Fly',     price:4,  desc:'For trout and other snobs.' },
  { id:'spinner', name:'Spinner Lure',price:5,  desc:'Flash that provokes predators.' },
  { id:'shrimp',  name:'Bay Shrimp',  price:4,  desc:'Salt-water favourite.' },
];

export const GEAR = [
  { id:'line',    name:'Braided Line',  price:180, desc:'Tension climbs 25% slower. Fewer heartbreaks.' },
  { id:'lantern', name:'Storm Lantern', price:240, desc:'Night fish bite 40% sooner.' },
  { id:'creel',   name:'Woven Creel',   price:300, desc:'Every catch sells for 15% more.' },
  { id:'boots',   name:'Wading Boots',  price:420, desc:'Cast 15% farther into the good water.' },
];

export const WEATHERS = [
  { id:'clear', name:'Clear',  bite:1.0,  desc:'Glass-calm. Fish can see you think.' },
  { id:'breeze',name:'Breeze', bite:1.15, desc:'A ripple hides your line. Bites come sooner.' },
  { id:'rain',  name:'Rain',   bite:1.35, desc:'Rain rings the surface — the fish feed boldly.' },
  { id:'fog',   name:'Fog',    bite:1.2,  desc:'Fog swallows the far bank. Shy fish venture close.' },
];

export const QUEST_POOL = [
  { id:'q_catch5',  text:'Land 5 fish',            goal:5,   reward:40,  kind:'catch' },
  { id:'q_catch12', text:'Land 12 fish',           goal:12,  reward:110, kind:'catch' },
  { id:'q_rare',    text:'Land a Rare-or-better fish', goal:1, reward:90, kind:'rare' },
  { id:'q_perfect', text:'Make 3 perfect casts',   goal:3,   reward:60,  kind:'perfect' },
  { id:'q_earn',    text:'Earn 300 coins from catches', goal:300, reward:80, kind:'earn' },
  { id:'q_night',   text:'Land 2 fish after dark', goal:2,   reward:100, kind:'night' },
  { id:'q_big',     text:'Land a fish over 3 kg',  goal:1,   reward:120, kind:'big' },
  { id:'q_species', text:'Land 4 different species', goal:4, reward:130, kind:'species' },
];

export const ACHIEVEMENTS = [
  { id:'first',   name:'First Splash',     desc:'Land your first fish.' },
  { id:'ten',     name:'Regular',          desc:'Land 10 fish.' },
  { id:'fifty',   name:'Old Hand',         desc:'Land 50 fish.' },
  { id:'rare1',   name:'Something Shiny',  desc:'Land a Rare-or-better fish.' },
  { id:'epic1',   name:'Bankside Legend',  desc:'Land an Epic-or-better fish.' },
  { id:'codex7',  name:'Half the Book',    desc:'Record 7 species in the codex.' },
  { id:'codexAll',name:'The Whole Water',  desc:'Record every species in the codex.' },
  { id:'rich',    name:'Good Day’s Worth', desc:'Earn 1,000 coins from catches.' },
  { id:'perfect5',name:'Bullseye',         desc:'Make 5 perfect casts.' },
  { id:'nightowl',name:'Night Owl',        desc:'Land a fish between midnight and 4am.' },
];

export const TIPS = [
  'Hold to charge the cast, release to throw. Land in the golden ring for a perfect cast.',
  'A nibble is a question. The big dip with the “!” is the answer — strike then.',
  'Reel in bursts. When the fish runs, let go and let the tension fall.',
  'Every species keeps its own hours. The codex remembers what you learn.',
  'Rain makes fish bold. Fog makes shy fish brave. Night belongs to other mouths.',
  'Match the bait to the fish: corn for koi, shrimp for the bay, a fly for trout.',
  'Far casts reach deeper, richer water — but a long line fights back harder.',
];
