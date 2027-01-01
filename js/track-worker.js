// Музыка для пластинок считается в стороне, чтобы картинка не замирала
import { track } from './decks.js';
onmessage = e => { const { id, a } = e.data, d = track(...a); postMessage({ id, d }, [d.buffer]); };
