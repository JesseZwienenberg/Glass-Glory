/**
 * The faces that players can have. Their pictures and shapes are in `src/view/bodies`, made by `tools/bodies/people.py`; here is what the rest of
 * the game has to know about them. Careers keep the names, so never give one to somebody else.
 */
import type { Hair } from '../view/figure.ts';

export interface FaceInfo { id: string; hair: Hair; beard?: boolean; old?: boolean; /** A man whose hair hangs to his shoulders. */ long?: boolean }

const row = (ids: string, hair: Hair, o: Partial<FaceInfo> = {}): FaceInfo[] => ids.split(' ').map((id) => ({ id, hair, ...o }));

export const FACES: readonly FaceInfo[] = [
  ...row('m01 m02 m08 m09 m12 m14 m16', 'crop'), ...row('m13', 'crop', { beard: true }), ...row('m03', 'crop', { beard: true, old: true }), ...row('m04 m05', 'crop', { old: true }),
  ...row('m06', 'bald'), ...row('m07', 'bald', { old: true }), ...row('m15', 'bald', { beard: true }), ...row('m10', 'curls', { beard: true }), ...row('m11', 'curls'),
  ...row('w01 w03 w10', 'ponytail'), ...row('w07', 'ponytail', { old: true }), ...row('w02 w04 w12', 'bun'), ...row('w05 w06', 'curls'), ...row('w08 w09 w11', 'crop'), ...row('w13', 'crop', { old: true }),
].sort((a, b) => (a.id < b.id ? -1 : 1));

/**
 * Men with long hair, whom the library doesn't have: `tools/bodies/likeness.py` puts them together. Each has a head in a file of its own, as the professionals do, so only whoever was
 * given one has it: nobody who is made up does.
 */
export const LONG_HAIR: readonly FaceInfo[] = [...row('m17 m18', 'ponytail'), ...row('m19', 'curls', { long: true })];

/**
 * The faces of the forty professionals of `professionals.ts`, made by `tools/bodies/likeness.py`. They belong to one person each: nobody can choose them, and nobody who is
 * made up gets them.
 */
export const PRO_FACES: readonly FaceInfo[] = [
  ...row('m-tapia m-guerrero m-galan m-chingotto m-lebron m-stupaczuk m-sanz m-paquito m-di-nenno m-alfonso m-libaak m-tello m-arce m-bergamini m-leal m-esbri m-momo', 'crop'),
  ...row('m-coello m-augsburger m-yanguas', 'curls'),
  ...row('w-triay w-brea w-josemaria w-ustero w-claudia-fernandez w-martina-calvo w-araujo w-jensen w-ortega w-alonso w-salazar w-osoro w-virseda w-eugenio w-icardo w-caldera', 'ponytail'),
  ...row('w-bea-gonzalez w-ari-sanchez w-guinart w-nuria-rodriguez', 'bun'),
];

const ALL = new Map([...FACES, ...LONG_HAIR, ...PRO_FACES].map((f) => [f.id, f]));
export const faceInfo = (id: string | undefined): FaceInfo | undefined => (id === undefined ? undefined : ALL.get(id));

const of = (all: readonly FaceInfo[], woman: boolean): readonly FaceInfo[] => all.filter((f) => (f.id[0] === 'w') === woman);
/** What somebody who is made up can get. */
export const facesOf = (woman: boolean): readonly FaceInfo[] => of(FACES, woman);
/** Jesse: whoever is described without a skin or a country is white. They never get one of these faces. */
export const NOT_WHITE = 'm08 m09 m10 w04 w05 w08 w11';
export const whiteFacesOf = (woman: boolean): readonly FaceInfo[] => facesOf(woman).filter((f) => !NOT_WHITE.includes(f.id));
/** The skin of somebody white of whom nobody knows if it is a man or a woman. Their face is drawn in `bodyOf`, which goes by this. */
export const WHITE = '#e3b291';
/** What can be given to somebody, or chosen. */
export const CHOICE: readonly FaceInfo[] = [...FACES, ...LONG_HAIR];
export const choiceOf = (woman: boolean): readonly FaceInfo[] => of(CHOICE, woman);
