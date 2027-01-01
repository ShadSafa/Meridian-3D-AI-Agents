# Office sounds

Off by default. Turn them on with the speaker button in the top bar, or in Settings > Sounds (on/off, volume, three groups). The choice is kept in this browser only (`localStorage`, key `meridian.sound`).

| Sound | When |
| --- | --- |
| Two soft notes | An approval is waiting |
| Rising arpeggio | A sale is won or a card is finished |
| Ding / low thunk | You approve / reject or send back |
| Paper and tick | A rep files a document in the cabinet |
| Pop | The CEO answers in the chat |
| Blip | Compass flies to a rep |
| Whoosh | The camera zooms to the calendar or chart, and back |
| Click | Any button |
| Room tone and key ticks (optional, off by default) | Ticks come faster when more reps are working |

All sounds are generated in code with the Web Audio API (`src/audio/recipes.js` holds them as data; `src/audio/sfx.js` plays them), so there are no audio files and no licences to track. Browsers only allow audio after a click, so the first click or key press starts it. Nothing plays while the tab is hidden. Events are wired in `src/ui/SoundEvents.jsx`.

The sound layer only reacts to what the app already does; it sends and publishes nothing.
