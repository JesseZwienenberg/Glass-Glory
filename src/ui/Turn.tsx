/** The offer to turn the picture, for who holds the phone on its side while that stays upright. It reads the way the phone is held. */
import { offer, turn } from '../app/turn.ts';
import { Turned } from './icons.tsx';

export const TurnOffer = () => offer.value !== 0 && (
  <button type="button" class={`turn-offer ${offer.value > 0 ? 'right' : 'left'}`} onClick={() => void turn()}><Turned />Turn the game</button>
);
