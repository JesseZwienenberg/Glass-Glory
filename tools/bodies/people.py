"""Who is taken from the Rocketbox library, and for what."""
from pathlib import Path

"""For whoever has a mouth or brows that hang down: more of a smile at rest than the others, see REST."""
GRIM = {'SR_34_Mouth_Smile_Left': 0.6, 'SR_35_Mouth_Smile_Right': 0.6, 'AU_12_LipCornerPuller': 0.25, 'AK_03_BrowInnerUp': 0.3}

"""
Every face that a player can have: whom it is from, how the hair is worn, and if there is a beard. `old` are the older ones. Where hair and skin
have nearly the same colour the picture can't tell them apart: there `pale` says that only the place counts, and HAIRLINE where the hair ends.
The names go into saved careers: add new ones at the end, and never give a name to somebody else.
"""
FACES = {
    'm01': dict(who='Sports_Male_04', hair='crop'),
    'm02': dict(who='Male_Adult_16', hair='crop'),
    'm03': dict(who='Male_Adult_05', hair='crop', beard=True, old=True, rest=GRIM),
    'm04': dict(who='Male_Adult_03', hair='crop', old=True, rest=GRIM),
    'm05': dict(who='Male_Adult_14', hair='crop', old=True, rest=GRIM),
    'm06': dict(who='Business_Male_04', hair='bald', pale=True, rest=GRIM),
    'm07': dict(who='Business_Male_07', hair='bald', old=True, pale=True, rest=GRIM),
    'm08': dict(who='Male_Adult_12', hair='crop', rest=GRIM),
    'm09': dict(who='Business_Male_05', hair='crop'),
    'm10': dict(who='Male_Adult_04', hair='curls', beard=True, rest=GRIM),
    'm11': dict(who='Male_Adult_06', hair='curls'),
    'm12': dict(who='Business_Male_03', hair='crop'),
    'm13': dict(who='Police_Male_07', hair='crop', beard=True),
    'm14': dict(who='Male_Adult_11', hair='crop', rest=GRIM),
    'm15': dict(who='Sports_Male_01', hair='bald', beard=True),
    'm16': dict(who='Male_Adult_20', hair='crop'),
    'w01': dict(who='Female_Adult_01', hair='ponytail'),
    'w02': dict(who='Female_Adult_17', hair='bun'),
    'w03': dict(who='Medical_Female_02', hair='ponytail'),
    'w04': dict(who='Female_Adult_11', hair='bun'),
    'w05': dict(who='Female_Party_02', hair='curls'),
    'w06': dict(who='Female_Party_01', hair='curls'),
    'w07': dict(who='Female_Adult_02', hair='ponytail', old=True, rest=GRIM),
    'w08': dict(who='Business_Female_01', hair='crop'),
    'w09': dict(who='Female_Adult_13', hair='crop'),
    'w10': dict(who='Female_Adult_07', hair='ponytail'),
    'w11': dict(who='Sports_Female_02', hair='crop'),
    'w12': dict(who='Sports_Female_01', hair='bun'),
    'w13': dict(who='Business_Female_03', hair='crop', old=True),
}

"""
Fair hair looks too much like skin to be found by its colour. This is where it ends on those pictures, from the left edge over the forehead to the
right one, in thousandths from the left top. Everything above is hair.
"""
HAIRLINE = {
    'm04': [0, 420, 100, 410, 190, 400, 200, 330, 240, 295, 280, 330, 300, 290, 330, 220, 340, 160, 420, 130, 500, 115, 580, 130, 650, 150, 660, 200, 700, 290, 720, 330, 760, 295, 800, 330, 820, 400, 900, 440, 1000, 440],
    'm02': [0, 410, 100, 410, 200, 400, 210, 320, 250, 300, 290, 320, 300, 360, 320, 300, 335, 230, 365, 178, 425, 160, 500, 154, 590, 162, 645, 188, 675, 245, 685, 310, 710, 310, 760, 300, 800, 330, 800, 400, 900, 410, 1000, 410],
    'w01': [0, 400, 120, 400, 200, 340, 210, 310, 250, 290, 290, 330, 300, 360, 310, 250, 360, 170, 420, 135, 500, 120, 580, 140, 660, 200, 700, 270, 710, 340, 740, 300, 790, 310, 810, 360, 880, 390, 1000, 400],
    'w02': [0, 360, 100, 410, 190, 400, 205, 330, 240, 295, 275, 320, 300, 300, 310, 240, 350, 170, 420, 140, 500, 115, 580, 140, 650, 170, 700, 250, 710, 320, 750, 290, 790, 320, 810, 380, 900, 410, 1000, 370],
    'w06': [0, 460, 170, 460, 200, 360, 220, 280, 280, 250, 300, 190, 350, 145, 420, 130, 500, 125, 600, 135, 640, 180, 700, 250, 730, 300, 780, 360, 830, 420, 1000, 490],
    'w09': [0, 450, 150, 450, 200, 380, 210, 340, 250, 320, 290, 330, 310, 300, 360, 170, 380, 140, 500, 90, 560, 135, 630, 160, 650, 220, 700, 300, 715, 320, 750, 295, 790, 320, 800, 380, 900, 440, 1000, 450],
    'w12': [0, 420, 100, 420, 190, 360, 200, 330, 240, 305, 275, 330, 300, 280, 330, 200, 380, 140, 500, 115, 600, 135, 660, 180, 700, 260, 720, 320, 750, 305, 790, 330, 810, 360, 900, 420, 1000, 420],
}

"""A grey beard is as light as skin as well: what is inside of this is beard, in the same measures."""
BEARDS = {
    'm03': [300, 328, 331, 380, 377, 410, 433, 420, 428, 395, 449, 374, 500, 362, 551, 374, 577, 395, 582, 415, 628, 400, 669, 369, 700, 323, 720, 400, 720, 461, 669, 507, 602, 554, 520, 579, 449, 559, 362, 523, 300, 487, 275, 431, 295, 390],
}

"""
Everybody was photographed with an empty face, like for a passport, and that looks grim on a court. The library has expressions for all of them, and
these are made of those: how much of each. `REST` is what everybody looks like when nothing happens, and the game goes from there to MOODS.
"""
REST = {
    'SR_34_Mouth_Smile_Left': 0.36, 'SR_35_Mouth_Smile_Right': 0.36, 'AU_12_LipCornerPuller': 0.16, 'AK_07_CheekSquintLeft': 0.2, 'AK_08_CheekSquintRight': 0.2,
    'AK_03_BrowInnerUp': 0.2,
}
MOODS = {
    # Glad: a real smile, with the teeth, the cheeks and the eyes.
    'joy': {
        'SR_34_Mouth_Smile_Left': 0.6, 'SR_35_Mouth_Smile_Right': 0.6, 'HB_07_MouthSmile': 0.6, 'AK_19_EyeSquintLeft': 1,
        'AK_20_EyeSquintRight': 1,
    },
    # As hard as they can: the brows down, the eyes narrow and the teeth on each other.
    'strain': {
        'AK_01_BrowDownLeft': 0.9, 'AK_02_BrowDownRight': 0.9, 'AK_50_NoseSneerLeft': 0.4, 'AK_51_NoseSneerRight': 0.4, 'AK_46_MouthStretchLeft': 0.5,
        'AK_47_MouthStretchRight': 0.5, 'AU_25_LipsPart': 0.4, 'AK_34_MouthLowerDownLeft': 0.5, 'AK_35_MouthLowerDownRight': 0.5,
        'AK_19_EyeSquintLeft': 0.6, 'AK_20_EyeSquintRight': 0.6,
    },
}


def expressions():
    """The names of all expressions that are used."""
    return sorted({k for r in (REST, *MOODS.values(), *(f.get('rest', {}) for f in FACES.values())) for k in r})


"""Whose clothes and limbs the two bodies are made of."""
MAN = dict(shirt='Male_Adult_16', legs='Sports_Male_04', bare='Sports_Male_01', skull='Business_Male_04')
WOMAN = dict(shirt='Female_Adult_17', bare='Sports_Female_01', skull='Sports_Female_01')


def everybody():
    return sorted({f['who'] for f in FACES.values()} | set(MAN.values()) | set(WOMAN.values()))


def folder(library, name):
    """Where somebody is in the library."""
    return next(p for p in (Path(library) / 'Assets/Avatars').glob(f'*/{name}'))


def picture(library, name, which):
    """One of somebody's pictures, such as `head_color`, or nothing."""
    found = sorted((folder(library, name) / 'Textures').glob(f'*{which}*.tga'))
    return found[0] if found else None
