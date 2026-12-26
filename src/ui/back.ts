import { useEffect, useRef } from 'preact/hooks';
import { onBack, type Layer } from '../app/back.ts';

/** What the back button of the phone does as long as this is on screen. Undefined leaves it to what is underneath. */
export function useBack(go: (() => void) | undefined, layer: Layer): void {
  const now = useRef(go);
  now.current = go;
  const on = go !== undefined;
  useEffect(() => (on ? onBack(() => now.current?.(), layer) : undefined), [on, layer]);
}
