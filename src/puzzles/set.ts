import { unpack, type Packed } from './unpack.ts';
const PACKED: readonly Packed[] = [];
export const SET = PACKED.map(unpack);
