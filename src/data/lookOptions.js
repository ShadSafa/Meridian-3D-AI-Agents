// The options for a rep's 3D look (pure data, no app imports).
// Everything the Character Studio can change about a rep's 3D look.
export const SKIN_TONES = ['#f6d2b8', '#f3c9a8', '#e9b892', '#d8a27c', '#c58a63', '#b67852', '#8d5a3b', '#6b4029']
export const HAIR_STYLES = [
  ['short', 'Short'],
  ['spiky', 'Spiky'],
  ['bun', 'Bun'],
  ['long', 'Long'],
  ['bob', 'Bob'],
  ['curly', 'Curly'],
  ['hijab', 'Hijab'],
  ['ponytail', 'Ponytail'],
  ['afro', 'Afro'],
  ['braids', 'Braids'],
  ['bald', 'Bald'],
  ['waves', 'Long waves'],
  ['lowbun', 'Low bun'],
  ['sidebraid', 'Side braid'],
  ['pixie', 'Pixie cut'],
  ['ghutra', 'Ghutra'],
  ['shemagh', 'Red shemagh'],
]
export const BEARDS = [
  ['', 'None'],
  ['moustache', 'Moustache'],
  ['goatee', 'Goatee'],
  ['beard', 'Full beard'],
]
// Gender is set by you per rep (never guessed). It only narrows the look choices: a rep with no gender set sees everything.
export const GENDERS = [
  ['', 'Not set'],
  ['male', 'Male'],
  ['female', 'Female'],
]
const MALE_ONLY = new Set(['ghutra', 'shemagh', 'thobe', 'moustache', 'goatee', 'beard'])
const FEMALE_ONLY = new Set(['hijab', 'abaya', 'waves', 'lowbun', 'sidebraid'])
export const forGender = (options, gender) => options.filter(([key]) => (gender === 'female' ? !MALE_ONLY.has(key) : gender === 'male' ? !FEMALE_ONLY.has(key) : true))
// Head covers (hijab, ghutra, shemagh) hide the hair and the ears; the colour picked is the cloth colour.
export const COVERS = ['hijab', 'ghutra', 'shemagh']
export const HAIR_COLORS = ['#121212', '#2b1a12', '#5a3a22', '#8a5a2b', '#c99a5b', '#b0b0b5', '#3B2A4F', '#E8DCCB', '#F4F1EA']
export const OUTFITS = [
  ['blazer', 'Blazer'],
  ['hoodie', 'Hoodie'],
  ['tee', 'T-shirt'],
  ['polo', 'Polo'],
  ['suit', 'Suit and tie'],
  ['thobe', 'Thobe'],
  ['abaya', 'Abaya'],
]
// Small extras that can be added together (a rep can wear several).
export const EXTRAS = [
  ['earrings', 'Earrings'],
  ['watch', 'Watch'],
  ['badge', 'Name badge'],
  ['scarf', 'Scarf'],
]
export const DESK_ITEMS = [
  ['', 'None'],
  ['plant', 'Plant'],
  ['mug', 'Mug'],
  ['frame', 'Photo frame'],
  ['flag', 'Flag'],
  ['headphones', 'Headphones'],
]
// Ready-made looks: one click, then fine-tune.
export const LOOK_PRESETS = [
  ['Classic', { outfit: 'blazer', hair: 'short', accessory: null, beard: '', extras: ['badge'] }],
  ['Creative', { outfit: 'hoodie', hair: 'spiky', accessory: 'headset', beard: '', extras: [] }],
  ['Executive', { outfit: 'suit', hair: 'short', accessory: 'glasses', beard: 'goatee', extras: ['watch'] }],
  ['Gulf formal', { outfit: 'thobe', hair: 'short', accessory: null, beard: 'beard', extras: ['watch'], color: '#2A2A2E' }],
  ['Gulf traditional', { outfit: 'thobe', hair: 'ghutra', hairColor: '#F4F1EA', accessory: null, beard: 'beard', extras: ['watch'], color: '#2A2A2E' }],
  ['Abaya', { outfit: 'abaya', hair: 'hijab', accessory: null, beard: '', extras: ['earrings'] }],
  ['Casual', { outfit: 'tee', hair: 'curly', accessory: 'cap', beard: '', extras: [] }],
]

const pickOf = (list) => list[Math.floor(Math.random() * list.length)]
// A random look. The team colour and name stay as they are.
export function randomLook(gender = '') {
  const hair = pickOf(forGender(HAIR_STYLES, gender))[0]
  const outfit = pickOf(forGender(OUTFITS, gender))[0]
  return {
    skin: pickOf(SKIN_TONES),
    hair,
    hairColor: pickOf(HAIR_COLORS),
    outfit,
    accessory: Math.random() < 0.4 ? pickOf(ACCESSORIES.slice(1))[0] : null,
    beard: gender !== 'female' && hair !== 'hijab' && Math.random() < 0.2 ? pickOf(BEARDS.slice(1))[0] : '',
    extras: EXTRAS.map(([k]) => k).filter(() => Math.random() < 0.25),
  }
}
export const ACCESSORIES = [
  ['', 'None'],
  ['headset', 'Headset'],
  ['glasses', 'Glasses'],
  ['cap', 'Cap'],
]
export const SHIRT_COLORS = ['#F26B3A', '#2F6FEB', '#1FA971', '#0EA5E9', '#7B61FF', '#1F2A44', '#14B8A6', '#E9B949', '#E5484D', '#2A2A2E']

