// The office sounds, written as data so they can be checked without a browser. Every sound is made in code
// (no audio files, so nothing to license): tones { f, t, d, g, type } and noise bursts { noise, t, d, g, from, to }.
// f and from/to are Hz; t is the start and d the length in seconds; g is the loudness (0 to 1).
export const RECIPES = {
  // Something waits for you: two soft notes.
  approval: { channel: 'alerts', steps: [{ f: 659, t: 0, d: 0.3, g: 0.5 }, { f: 880, t: 0.13, d: 0.45, g: 0.5 }] },
  // A sale is won or a card is finished: a rising arpeggio.
  win: { channel: 'alerts', steps: [{ f: 523, t: 0, d: 0.2, g: 0.45, type: 'triangle' }, { f: 659, t: 0.09, d: 0.2, g: 0.45, type: 'triangle' }, { f: 784, t: 0.18, d: 0.2, g: 0.45, type: 'triangle' }, { f: 1047, t: 0.27, d: 0.7, g: 0.5, type: 'triangle' }] },
  // You approved something: one bright ding.
  approved: { channel: 'alerts', steps: [{ f: 1047, t: 0, d: 0.5, g: 0.5 }] },
  // You rejected or sent back: a low, soft thunk.
  rejected: { channel: 'alerts', steps: [{ f: [160, 85], t: 0, d: 0.2, g: 0.7 }] },
  // A rep filed a document: paper, then a drawer tick.
  file: { channel: 'alerts', steps: [{ noise: true, from: 3500, to: 1800, t: 0, d: 0.14, g: 0.35 }, { f: 330, t: 0.16, d: 0.06, g: 0.3, type: 'square' }] },
  // The CEO answered in the chat.
  pop: { channel: 'alerts', steps: [{ f: [520, 780], t: 0, d: 0.1, g: 0.45 }] },
  // Compass flies to a rep.
  blip: { channel: 'alerts', steps: [{ noise: true, from: 600, to: 2200, t: 0, d: 0.25, g: 0.18 }, { f: [900, 1250], t: 0.18, d: 0.1, g: 0.35, type: 'triangle' }] },
  // The camera zooms in on the wall, and back out.
  // The camera zooms in on the wall: air that swells and rushes past, rising in pitch, then fades. `peak` is where the swell tops out.
  whoosh: { channel: 'ui', steps: [{ noise: true, from: 200, to: 3200, t: 0, d: 0.75, g: 0.6, peak: 0.6, q: 2.2 }, { f: [70, 200], t: 0, d: 0.7, g: 0.22, peak: 0.6 }] },
  // Zooming back out: the same rush, falling in pitch, swelling early.
  whooshBack: { channel: 'ui', steps: [{ noise: true, from: 3200, to: 200, t: 0, d: 0.75, g: 0.6, peak: 0.4, q: 2.2 }, { f: [200, 70], t: 0, d: 0.7, g: 0.22, peak: 0.4 }] },
  // A button.
  click: { channel: 'ui', steps: [{ f: 1800, t: 0, d: 0.025, g: 0.12, type: 'square' }] },
  // One key of the keyboard hum.
  key: { channel: 'ambience', steps: [{ noise: true, from: 5000, to: 3000, t: 0, d: 0.02, g: 0.12 }] },
}
export const CHANNELS = ['alerts', 'ui', 'ambience']
export const DEFAULT_SOUND = { on: false, volume: 0.6, alerts: true, ui: true, ambience: false }
