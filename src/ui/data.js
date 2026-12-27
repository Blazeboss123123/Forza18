// Everything the player can choose. The game imports these lists too, so ids and colours have one home.
// Colours are sRGB hex. `flake` is the tint of the metallic flakes, `metal` how strong they show (0..1).

export const PAINTS = [
  { id: 'moss', name: 'Citron Moss', text: 'Yellow in the sun, olive in the shade', srgb: '#8c7c1a', flake: '#cfbd55', metal: 0.4 },
  { id: 'indigo', name: 'Indigo Blue', text: 'Deep dyed, like old workwear', srgb: '#1b2d4c', flake: '#5f82b8', metal: 0.5 },
  { id: 'tusche', name: 'Ink Black', text: 'Almost black, a cool grey in the light', srgb: '#101315', flake: '#4b5156', metal: 0.6 },
  { id: 'kiefer', name: 'Pine Green', text: 'Dark as the undergrowth after rain', srgb: '#1d3a2c', flake: '#6d9a72', metal: 0.5 },
  { id: 'torii', name: 'Torii Red', text: 'The red of a shrine gate', srgb: '#b32c17', flake: '#ff8a52', metal: 0.2 },
  { id: 'kastanie', name: 'Chestnut Brown', text: 'Warm and rich, made for autumn', srgb: '#472519', flake: '#b0714a', metal: 0.5 },
  { id: 'ginkgo', name: 'Ginkgo Yellow', text: 'Autumn leaves in their best week', srgb: '#c4942a', flake: '#ffd77a', metal: 0.3 },
  { id: 'nebel', name: 'Mist Silver', text: 'Cool silver that takes on any mood', srgb: '#8d9595', flake: '#e4ecec', metal: 0.8 },
  { id: 'schnee', name: 'Snow White', text: 'Clear, with a fine pearl', srgb: '#dcdcd6', flake: '#ffffff', metal: 0.15 },
];

export const RIMS = [
  { id: 'bronze', name: 'Bronze', srgb: '#7d5a35' },
  { id: 'graphit', name: 'Graphite', srgb: '#75797c' },
  { id: 'schwarz', name: 'Black', srgb: '#111314' },
  { id: 'silber', name: 'Silver', srgb: '#b4b9bb' },
  { id: 'gold', name: 'Matte Gold', srgb: '#a98a4c' },
];

export const CONDITIONS = [
  { id: 'dynamic', name: 'Day to Night', text: 'Starts in daylight. Ends in the dark or in a thunderstorm', clock: 'Changes' },
  { id: 'sun', name: 'Clear Day', text: 'Sunlight falling through the leaves', clock: '15:20' },
  { id: 'overcast', name: 'Overcast', text: 'Soft light, dry ground', clock: '16:40' },
  { id: 'golden', name: 'Golden Hour', text: 'Low sun, long beams between the trunks', clock: '18:05' },
  { id: 'mist', name: 'Morning Mist', text: 'Short sight, damp ground', clock: '06:20' },
  { id: 'rain', name: 'Rain', text: 'Wet ground, little grip, brake early', clock: '14:15' },
  { id: 'moon', name: 'Moonlit Night', text: 'Only headlights, lanterns and the moon', clock: '23:30' },
];

export const MODES = {
  free: { name: 'Free Drive', text: 'The whole mountain, no clock' },
  time: { name: 'Time Trial', text: 'Three laps against your best run' },
  drift: { name: 'Drift Trial', text: 'Two laps, points for angle, speed and length' },
};

/** Car card in the garage. The numbers match src/game/vehicle/params.js. */
export const MODEL = { name: 'Kaze GT', specs: [['Power', '740 hp'], ['Torque', '672 Nm'], ['Weight', '1,460 kg']] };

export const MEDALS = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

export const MAPS = { city: 'Kazemachi City', ridge: 'Kazeyama Ridge' };

/** Defaults for the settings object. Percent values are 0..100, renderScale 50..100. */
export const SETTINGS = {
  version: 2, quality: 'auto', renderScale: 100, motionBlur: 70,
  cameraDistance: 'mid', cameraShake: 50,
  volumeEngine: 80, volumeForest: 70, volumeMusic: 40,
  steerHelp: 'light', gears: 'auto', units: 'mph', language: 'en',
};

export const QUALITY = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['max', 'Max']];

// `keys` marks tips about keys, they are not shown on touch devices.
export const TIPS = [
  'The handbrake frees the tail. Then get on the throttle and countersteer.',
  'Points grow with angle and speed. A long slide multiplies them.',
  'The blue arrows turn red where you are too fast for the next bend.',
  'Leaves on the shoulder are slippery. Keep two wheels on the asphalt.',
  { keys: true, text: 'Press F to stop time and take a photo.' },
  'A drift chain continues if you are sideways again within three seconds.',
];

export const PHOTO = { fov: 45, focus: 5, aperture: 2.8, exposure: 0, tilt: 0 };
