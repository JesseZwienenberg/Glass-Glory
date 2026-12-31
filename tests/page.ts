/** Pictures that nobody looks at, for tests of what is drawn with a canvas: there is no page to draw them on. */
const pen: unknown = new Proxy({}, {
  get: (_, does) => {
    if (does === 'measureText') return () => ({ width: 100 });
    if (does === 'createLinearGradient' || does === 'createRadialGradient') return () => ({ addColorStop: () => {} });
    if (does === 'getImageData' || does === 'createImageData') return (...o: number[]) => ({ data: new Uint8ClampedArray(4 * (o.at(-2) || 1) * (o.at(-1) || 1)) });
    return () => {};
  },
  set: () => true,
});
Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) } });
