"""
The faces of the forty professionals in `src/data/professionals.ts`, in words and numbers. Every head is made from people of the Rocketbox library. Only Galán has something of a photo in his skin; the shape of whoever has `measured` was measured on photos.

  who      whose head it is, with the hair                       hair     which kind of hair the game should call it
  face     whose face goes under that hair, on the picture       shape    whose faces the shape is made of, and how much of each (without it: `face`)
  sculpt   what is different from that shape, in decimetres, or as a share for the width of something: see `sculpt` in likeness.py
  hair_    the colour of the hair, `streaks` of another colour (which, how much, from and to which height above the eyes)
  skin, eyes                                                     colours
  brows    how much thicker, and how much darker                 beard    whose beard, how much of it, and perhaps only from this height down and this far to the side

Somebody who is made from photos has these as well (`made` fills in what most of them have alike). The measures themselves are in measured/. Who took the photos of the skin of Galán is in
public/LICENSES.txt; the skins of the others are mixed out of the library, until programs that compare faces take them for the player:

  measured   the shape: points all over the face that go to where the photos have them; comes before `sculpt`
  skinned    the skin, the brows, the beard and the hair on the head; `lashes` are drawn over it, this dark
  slit, shut, lip, edge    how much further the eyes are open to both sides, how firmly the lips touch, and a thinner upper lip (how much its edge comes down, how much the seam goes up, where that edge is)
  level      how often the forehead above the brows is smoothed, and no skin behind the eyes; then the hair also begins where their own skin says
  corners, slim    the corners of the mouth up or down, and narrower cheeks below the eyes
  smile      how much of the smile that was measured they have when they are happy, next to what `joy` says
  teeth      the colour of their own teeth; whites: that of the white of the eyes
  locks      loose locks of hair (locks.py): `tufts` say how many, where on the head, which way they fall, how long, broad and high
  keeps      what `KEEPS` in pictures.py is for this face alone
"""

from people import GRIM

"""Whoever is known for a big smile also has a bit of it when nothing happens."""
HAPPY = {'SR_34_Mouth_Smile_Left': 0.66, 'SR_35_Mouth_Smile_Right': 0.66, 'AK_07_CheekSquintLeft': 0.35, 'AK_08_CheekSquintRight': 0.35}

"""Nobody smiles on a card of a player who is known for a stern look: takes away what REST in people.py gives everybody."""
STERN = {'AU_25_LipsPart': -0.12, 'AK_34_MouthLowerDownLeft': -0.04, 'AK_35_MouthLowerDownRight': -0.04, 'SR_34_Mouth_Smile_Left': 0.04, 'SR_35_Mouth_Smile_Right': 0.04, 'AU_12_LipCornerPuller': 0.05, 'AK_07_CheekSquintLeft': 0.1, 'AK_08_CheekSquintRight': 0.1,
         'AK_03_BrowInnerUp': 0, 'AK_01_BrowDownLeft': 0.05, 'AK_02_BrowDownRight': 0.05, 'AK_19_EyeSquintLeft': 0.65, 'AK_20_EyeSquintRight': 0.65}
def made(name, **own):
    """Somebody whose shape was measured on photos, and whose skin is mixed out of the library (see the top): what they all have alike."""
    return dict(measured=name, skinned=name, **{**dict(brows=(0, 0), stubble=0, whites='#aea198', shut=0.004, teeth='#d2c6b6', smile=0, lashes=0.6, keeps=dict(far=0.3, near=0.85, fine=1.0, red=0.5)), **own})


GALAN_LOCKS = dict(tones=((0.75, 0.74, 0.72), (5.5, 5.1, 4.7)), tufts=[
    # His hair is that of the photo, on the head itself; these only break the edge of it, on top and at the back.
    dict(many=26, down=(4, 24), way=(90, 270), go=(16, 26), turn=(-6, 6), wide=(0.16, 0.24), lift=(0.02, 0.03), end=(-0.03, -0.01), wave=(1, 4)),
])
MEN = {
    'm-coello': made('coello', who='Police_Male_07', hair='curls', hair_='#1e1512', skin='#ca9678', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.2, front=0.14),
        locks=dict(curl=0.42, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=140, down=(2, 54), way=(0, 360), go=(11, 18), turn=(-18, 18), wide=(0.1265, 0.23), lift=(0.1035,
        0.1725), end=(0, 0.069), wave=(6, 18)), dict(many=90, down=(64, 87), way=(-52, 52), go=(10, 17), turn=(-16, 16), wide=(0.115, 0.207), lift=(0.092, 0.1495), end=(0, 0.0575), wave=(6,
        16))]), level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.26,
        'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.41,
        'AK_20_EyeSquintRight': 0.41}),
    'm-tapia': made('tapia', who='Police_Male_07', hair='crop', hair_='#1a1210', skin='#d19d7f', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.12, front=0.08),
        locks=dict(curl=0.14, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=120, down=(2, 54), way=(0, 360), go=(13, 22), turn=(-14, 14), wide=(0.119, 0.204), lift=(0.0595,
        0.102), end=(0, 0.034), wave=(2, 8)), dict(many=60, down=(54, 70), way=(-64, 64), go=(7, 13), turn=(2, 26), wide=(0.102, 0.17), lift=(0.0595, 0.102), end=(0.01, 0.0425), wave=(2,
        8))]), level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.25,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.31,
        'AK_20_EyeSquintRight': 0.31}),
    'm-galan': dict(who='Police_Male_07', hair='crop', measured='galan', hair_='#1e1815', skin='#cc8c6e', eyes='#452413', whites='#725a50', slit=0.26, lip=(0.03, 0.012), edge=383, smile=1.0, teeth='#cfc2b2', brows=(0, 0), rest={**STERN, 'AK_19_EyeSquintLeft': 0.85, 'AK_20_EyeSquintRight': 0.85}, joy={'AU_25_LipsPart': 0.45, 'AK_34_MouthLowerDownLeft': 0.3, 'AK_35_MouthLowerDownRight': 0.3, 'SR_34_Mouth_Smile_Left': 1.0, 'SR_35_Mouth_Smile_Right': 1.0, 'AK_50_NoseSneerLeft': 0.15, 'AK_51_NoseSneerRight': 0.15, 'AK_19_EyeSquintLeft': 1.3, 'AK_20_EyeSquintRight': 1.3}, stubble=0, shut=0.006,
                    sculpt=dict(skull=(0.91, 0.8, 0.95, 0.06), ear=(0.08, 0.11), nose=-0.03, noseLong=0.025, long=0.025, jaw=0.02, chin=0.02, cheek=-0.035, cheekbone=0.015, low=-0.05, sides=0.09, top=0.2, front=0.03), keeps=dict(far=0.3, near=0.85, fine=1.0, red=0.5), lashes=0.8, skinned='galan', locks=GALAN_LOCKS),
    'm-chingotto': made('chingotto', who='Police_Male_06', hair='crop', hair_='#120e0d', skin='#a77151', shut=0.02, sculpt=dict(top=0.05, front=0.04), locks=dict(curl=0.05, tones=((0.72,
        0.7, 0.68), (2.3, 2.2, 2.1)), tufts=[dict(many=150, down=(3, 68), way=(0, 360), go=(5, 9), turn=(-12, 12), wide=(0.07, 0.13), lift=(0.02, 0.045), end=(0, 0.02), wave=(0, 3)),
        dict(many=50, down=(64, 80), way=(-62, 62), go=(4, 8), turn=(-10, 10), wide=(0.06, 0.11), lift=(0.025, 0.045), end=(0, 0.02), wave=(0, 3))]), level=14, corners=0.015,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.37,
        'AK_34_MouthLowerDownLeft': 0.17, 'AK_35_MouthLowerDownRight': 0.17, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.41,
        'AK_20_EyeSquintRight': 0.41}),
    'm-lebron': made('lebron', who='Sports_Male_04', hair='crop', hair_='#211713', skin='#c28d6c', shut=0.012, level=14, locks=dict(curl=0.05, tones=((0.72, 0.7, 0.68), (2.3, 2.2, 2.1)),
        tufts=[dict(many=150, down=(3, 68), way=(0, 360), go=(5, 9), turn=(-12, 12), wide=(0.084, 0.156), lift=(0.024, 0.054), end=(0, 0.024), wave=(0, 3)), dict(many=50, down=(64, 80),
        way=(-62, 62), go=(4, 8), turn=(-10, 10), wide=(0.072, 0.132), lift=(0.03, 0.054), end=(0, 0.024), wave=(0, 3))]), joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72,
        'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.26, 'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11,
        'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.28, 'AK_20_EyeSquintRight': 0.28}, sculpt={}),
    'm-augsburger': made('augsburger', who='Police_Male_07', hair='curls', hair_='#17110f', skin='#cc9471', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.2, front=0.12),
        locks=dict(curl=0.6, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=120, down=(2, 46), way=(0, 360), go=(11, 18), turn=(-18, 18), wide=(0.1045, 0.19), lift=(0.0855,
        0.1425), end=(0, 0.057), wave=(6, 18)), dict(many=80, down=(58, 80), way=(-76, 76), go=(8, 15), turn=(-16, 16), wide=(0.095, 0.171), lift=(0.076, 0.1235), end=(0, 0.0475), wave=(6,
        16))]), level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.32,
        'AK_34_MouthLowerDownLeft': 0.14, 'AK_35_MouthLowerDownRight': 0.14, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.49,
        'AK_20_EyeSquintRight': 0.49}),
    'm-stupaczuk': made('stupaczuk', who='Police_Male_07', hair='crop', hair_='#3d3129', skin='#d9a98c', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.1, front=0.06),
        locks=dict(curl=0.1, tones=((0.8, 0.76, 0.72), (3.2, 3, 2.8)), tufts=[dict(many=150, down=(2, 66), way=(0, 360), go=(14, 24), turn=(14, 30), wide=(0.104, 0.176), lift=(0.048, 0.08),
        end=(-0.01, 0.024), wave=(1, 6)), dict(many=56, down=(58, 74), way=(-58, 58), go=(16, 26), turn=(13, 31), wide=(0.088, 0.152), lift=(0.048, 0.08), end=(0.02, 0.04), wave=(1, 6))]),
        level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.28,
        'AK_34_MouthLowerDownLeft': 0.12, 'AK_35_MouthLowerDownRight': 0.12, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.31,
        'AK_20_EyeSquintRight': 0.31}),
    'm-yanguas': made('yanguas', who='Police_Male_07', hair='curls', hair_='#2f2018', skin='#d7a689', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.16, front=0.1),
        locks=dict(curl=0.4, tones=((0.72, 0.68, 0.64), (3.8, 3.5, 3.2)), tufts=[dict(many=120, down=(2, 66), way=(0, 360), go=(11, 18), turn=(-18, 18), wide=(0.1155, 0.21), lift=(0.0945,
        0.1575), end=(0, 0.063), wave=(6, 18)), dict(many=70, down=(64, 88), way=(-52, 52), go=(11, 19), turn=(-16, 16), wide=(0.105, 0.189), lift=(0.084, 0.1365), end=(0, 0.0525), wave=(6,
        16))]), level=14, corners=0.02, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25,
        'AU_25_LipsPart': 0.26, 'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37,
        'AK_19_EyeSquintLeft': 0.32, 'AK_20_EyeSquintRight': 0.32}),
    'm-sanz': made('sanz', who='Police_Male_07', hair='crop', hair_='#1a1311', skin='#dbaa8c', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.08, front=0.04),
        locks=dict(curl=0.06, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=110, down=(3, 66), way=(0, 360), go=(8, 14), turn=(-10, 10), wide=(0.09, 0.16), lift=(0.03,
        0.06), end=(0, 0.02), wave=(0, 4)), dict(many=64, down=(66, 84), way=(-60, 60), go=(-26, -15), turn=(-10, 10), wide=(0.1, 0.18), lift=(0.03, 0.065), end=(0, 0.03), wave=(0, 4),
        combed=True), dict(many=40, down=(44, 60), way=(-60, 60), go=(-26, -15), turn=(-10, 10), wide=(0.1, 0.18), lift=(0.04, 0.07), end=(0, 0.03), wave=(0, 4), combed=True)]), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.31,
        'AK_34_MouthLowerDownLeft': 0.13, 'AK_35_MouthLowerDownRight': 0.13, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.45,
        'AK_20_EyeSquintRight': 0.45}),
    'm-paquito': made('paquito', who='Police_Male_07', hair='crop', hair_='#271b15', skin='#d4987b', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.06, front=0.03),
        locks=dict(curl=0.06, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=110, down=(3, 66), way=(0, 360), go=(8, 14), turn=(-10, 10), wide=(0.0765, 0.136), lift=(0.0255,
        0.051), end=(0, 0.017), wave=(0, 4)), dict(many=64, down=(66, 84), way=(-60, 60), go=(-22, -12), turn=(4, 24), wide=(0.085, 0.153), lift=(0.0255, 0.05525), end=(0, 0.0255), wave=(0,
        4), combed=True), dict(many=40, down=(44, 60), way=(-60, 60), go=(-22, -12), turn=(4, 24), wide=(0.085, 0.153), lift=(0.034, 0.0595), end=(0, 0.0255), wave=(0, 4), combed=True)]),
        level=14, corners=0.02, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.3,
        'AK_34_MouthLowerDownLeft': 0.13, 'AK_35_MouthLowerDownRight': 0.13, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.57,
        'AK_20_EyeSquintRight': 0.57}),
    'm-di-nenno': made('di-nenno', who='Business_Male_03', hair='crop', hair_='#281b15', skin='#d9a78a', eyes='#4b5048', shut=0.012, sculpt=dict(top=0.03, front=0.04),
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.32,
        'AK_34_MouthLowerDownLeft': 0.14, 'AK_35_MouthLowerDownRight': 0.14, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.39,
        'AK_20_EyeSquintRight': 0.39}, level=14),
    'm-guerrero': made('guerrero', who='Police_Male_07', hair='crop', hair_='#181110', skin='#c69170', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.1, front=0.06,
        curl=(0.06, 0.2)), joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.26,
        'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.33,
        'AK_20_EyeSquintRight': 0.33}, locks=dict(curl=0.45, tones=((0.55, 0.55, 0.55), (5, 4.7, 4.4)), tufts=[dict(many=104, down=(2, 62), way=(0, 360), go=(11, 18), turn=(-16, 16),
        wide=(0.11, 0.19), lift=(0.08, 0.13), end=(-0.01, 0.05), wave=(6, 16)), dict(many=80, down=(62, 86), way=(-72, 72), go=(7, 12), turn=(-14, 14), wide=(0.1, 0.17), lift=(0.07, 0.11),
        end=(0, 0.05), wave=(6, 16)), dict(many=46, down=(78, 90), way=(-52, 52), go=(9, 16), turn=(-30, 30), wide=(0.07, 0.13), lift=(0.04, 0.08), end=(-0.01, 0.02), wave=(8, 18))]),
        level=14),
    'm-alfonso': made('alfonso', who='Police_Male_07', hair='crop', hair_='#42352b', skin='#deb095', eyes='#3f4a52', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.1,
        front=0.05), locks=dict(curl=0.05, tones=((0.7, 0.68, 0.66), (3, 2.8, 2.6)), tufts=[dict(many=150, down=(3, 38), way=(0, 360), go=(5, 9), turn=(-12, 12), wide=(0.105, 0.195),
        lift=(0.03, 0.0675), end=(0, 0.03), wave=(0, 3)), dict(many=50, down=(64, 80), way=(-62, 62), go=(4, 8), turn=(-10, 10), wide=(0.09, 0.165), lift=(0.0375, 0.0675), end=(0, 0.03),
        wave=(0, 3))]), level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.28,
        'AK_34_MouthLowerDownLeft': 0.12, 'AK_35_MouthLowerDownRight': 0.12, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.08,
        'AK_20_EyeSquintRight': 0.08}),
    'm-libaak': made('libaak', who='Business_Male_06', hair='crop', hair_='#21160f', skin='#ca9676', shut=0.012, sculpt=dict(top=0.1, front=0.08), locks=dict(curl=0.06, tones=((0.75, 0.71,
        0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=120, down=(2, 52), way=(0, 360), go=(13, 22), turn=(-14, 14), wide=(0.119, 0.204), lift=(0.0595, 0.102), end=(0, 0.034), wave=(0, 4)),
        dict(many=60, down=(54, 70), way=(-64, 64), go=(9, 15), turn=(10, 34), wide=(0.102, 0.17), lift=(0.0595, 0.102), end=(0.01, 0.0425), wave=(0, 4))]), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.32,
        'AK_34_MouthLowerDownLeft': 0.14, 'AK_35_MouthLowerDownRight': 0.14, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.37,
        'AK_20_EyeSquintRight': 0.37}),
    'm-tello': made('tello', who='Police_Male_07', hair='crop', hair_='#2a1d16', skin='#c5906f', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.14, front=0.08),
        locks=dict(curl=0.06, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=110, down=(3, 46), way=(0, 360), go=(8, 14), turn=(-10, 10), wide=(0.09, 0.16), lift=(0.03,
        0.06), end=(0, 0.02), wave=(0, 4)), dict(many=64, down=(66, 84), way=(-60, 60), go=(-16, -8), turn=(6, 26), wide=(0.1, 0.18), lift=(0.03, 0.065), end=(0, 0.03), wave=(0, 4),
        combed=True), dict(many=40, down=(44, 60), way=(-60, 60), go=(-16, -8), turn=(6, 26), wide=(0.1, 0.18), lift=(0.04, 0.07), end=(0, 0.03), wave=(0, 4), combed=True)]), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.33,
        'AK_34_MouthLowerDownLeft': 0.15, 'AK_35_MouthLowerDownRight': 0.15, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.42,
        'AK_20_EyeSquintRight': 0.42}),
    'm-arce': made('arce', who='Sports_Male_01', hair='crop', hair_='#130e0c', skin='#c99676', shut=0.012, sculpt=dict(top=0.03), locks=dict(curl=0.05, tones=((0.72, 0.7, 0.68), (2.3, 2.2,
        2.1)), tufts=[dict(many=150, down=(3, 60), way=(0, 360), go=(5, 9), turn=(-12, 12), wide=(0.0595, 0.1105), lift=(0.017, 0.03825), end=(0, 0.017), wave=(0, 3)), dict(many=44,
        down=(64, 80), way=(-62, 62), go=(4, 8), turn=(-10, 10), wide=(0.051, 0.0935), lift=(0.02125, 0.03825), end=(0, 0.017), wave=(0, 3))]), level=14, joy={'AU_12_LipCornerPuller': 0.59,
        'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.36, 'AK_34_MouthLowerDownLeft': 0.16,
        'AK_35_MouthLowerDownRight': 0.16, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.42, 'AK_20_EyeSquintRight': 0.42}),
    'm-bergamini': made('bergamini', who='Male_Adult_20', hair='crop', hair_='#291c15', skin='#dbac90', shut=0.012, sculpt=dict(top=0.05, front=0.03), locks=dict(curl=0.15, tones=((0.75,
        0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=110, down=(3, 66), way=(0, 360), go=(8, 14), turn=(-10, 10), wide=(0.099, 0.176), lift=(0.033, 0.066), end=(0, 0.022), wave=(0, 4)),
        dict(many=64, down=(66, 84), way=(-60, 60), go=(-26, -15), turn=(-10, 10), wide=(0.11, 0.198), lift=(0.033, 0.0715), end=(0, 0.033), wave=(4, 12), combed=True), dict(many=40,
        down=(44, 60), way=(-60, 60), go=(-26, -15), turn=(-10, 10), wide=(0.11, 0.198), lift=(0.044, 0.077), end=(0, 0.033), wave=(4, 12), combed=True)]), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.26,
        'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.18,
        'AK_20_EyeSquintRight': 0.18}),
    'm-leal': made('leal', who='Police_Male_07', hair='crop', hair_='#120e0d', skin='#c99574', streaks=('#a07a50', 0.22, 0.75, 1.15), shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05),
        top=0.1, front=0.06), locks=dict(curl=0.1, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=120, down=(2, 66), way=(0, 360), go=(14, 24), turn=(2, 18), wide=(0.117,
        0.198), lift=(0.054, 0.09), end=(-0.01, 0.027), wave=(1, 6)), dict(many=56, down=(52, 66), way=(-58, 58), go=(10, 16), turn=(1, 19), wide=(0.099, 0.171), lift=(0.054, 0.09),
        end=(0.02, 0.045), wave=(1, 6))]), level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25,
        'AU_25_LipsPart': 0.53, 'AK_34_MouthLowerDownLeft': 0.26, 'AK_35_MouthLowerDownRight': 0.26, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37,
        'AK_19_EyeSquintLeft': 0.35, 'AK_20_EyeSquintRight': 0.35}),
    'm-esbri': made('esbri', who='Male_Adult_20', hair='crop', hair_='#1b1411', skin='#dcac91', shut=0.012, sculpt=dict(top=0.08, front=0.08), locks=dict(curl=0.2, tones=((0.75, 0.71,
        0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=120, down=(2, 64), way=(0, 360), go=(13, 22), turn=(-14, 14), wide=(0.133, 0.228), lift=(0.0665, 0.114), end=(0, 0.038), wave=(3, 10)),
        dict(many=60, down=(54, 70), way=(-64, 64), go=(8, 14), turn=(-18, 6), wide=(0.114, 0.19), lift=(0.0665, 0.114), end=(0.01, 0.0475), wave=(3, 10))]), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.32,
        'AK_34_MouthLowerDownLeft': 0.14, 'AK_35_MouthLowerDownRight': 0.14, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.37,
        'AK_20_EyeSquintRight': 0.37}),
    'm-momo': made('momo', who='Police_Male_07', hair='crop', hair_='#2b1d17', skin='#d9a78a', shut=0.012, sculpt=dict(skull=(0.95, 0.86, 0.97, 0.05), top=0.1, front=0.05),
        locks=dict(curl=0.06, tones=((0.75, 0.71, 0.68), (3.5, 2.9, 2.4)), tufts=[dict(many=110, down=(3, 66), way=(0, 360), go=(8, 14), turn=(-10, 10), wide=(0.0855, 0.152), lift=(0.0285,
        0.057), end=(0, 0.019), wave=(0, 4)), dict(many=64, down=(66, 84), way=(-60, 60), go=(-26, -15), turn=(6, 26), wide=(0.095, 0.171), lift=(0.0285, 0.06175), end=(0, 0.0285), wave=(0,
        4), combed=True), dict(many=40, down=(44, 60), way=(-60, 60), go=(-26, -15), turn=(6, 26), wide=(0.095, 0.171), lift=(0.038, 0.0665), end=(0, 0.0285), wave=(0, 4), combed=True)]),
        level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.29,
        'AK_34_MouthLowerDownLeft': 0.12, 'AK_35_MouthLowerDownRight': 0.12, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.57,
        'AK_20_EyeSquintRight': 0.57}),
}

WOMEN = {
    'w-triay': made('triay', who='Female_Adult_02', hair='ponytail', hair_='#2b1d17', skin='#bf8768', whites='#b9aca3', shut=0.012, lashes=0.45, level=14, slim=0.06, corners=0,
        joy={'AU_12_LipCornerPuller': 0.65, 'HB_07_MouthSmile': 0.79, 'SR_34_Mouth_Smile_Left': 0.27, 'SR_35_Mouth_Smile_Right': 0.27, 'AU_25_LipsPart': 0.56,
        'AK_34_MouthLowerDownLeft': 0.28, 'AK_35_MouthLowerDownRight': 0.28, 'AK_07_CheekSquintLeft': 0.41, 'AK_08_CheekSquintRight': 0.41, 'AK_19_EyeSquintLeft': 0.5,
        'AK_20_EyeSquintRight': 0.5}, streaks=('#7a4f2f', 0.2, -0.5, 0.6), ends=0.8, sculpt={}),
    'w-brea': made('brea', who='Female_Adult_11', hair='ponytail', hair_='#16100f', skin='#cb9172', whites='#b9aca3', shut=0.012, lashes=0.45, level=14, joy={'AU_12_LipCornerPuller': 0.59,
        'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.27, 'AK_34_MouthLowerDownLeft': 0.11,
        'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.25, 'AK_20_EyeSquintRight': 0.25}, sculpt={}),
    'w-bea-gonzalez': made('bea-gonzalez', who='Sports_Female_01', hair='bun', hair_='#33241b', skin='#c2886d', eyes='#646861', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.27,
        'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.21,
        'AK_20_EyeSquintRight': 0.21}, streaks=('#8a6544', 0.25, -0.4, 0.6), ends=0.8, sculpt={}),
    'w-josemaria': made('josemaria', who='Medical_Female_02', hair='ponytail', hair_='#271b16', skin='#c88b6c', whites='#b9aca3', shut=0.012, lashes=0.45, sculpt=dict(top=-0.02),
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.25,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.31,
        'AK_20_EyeSquintRight': 0.31}, level=14),
    'w-ustero': made('ustero', who='Female_Adult_02', hair='ponytail', hair_='#1f1613', skin='#cf997b', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.54, 'HB_07_MouthSmile': 0.66, 'SR_34_Mouth_Smile_Left': 0.22, 'SR_35_Mouth_Smile_Right': 0.22, 'AU_25_LipsPart': 0.23,
        'AK_34_MouthLowerDownLeft': 0.09, 'AK_35_MouthLowerDownRight': 0.09, 'AK_07_CheekSquintLeft': 0.34, 'AK_08_CheekSquintRight': 0.34, 'AK_19_EyeSquintLeft': 0.27,
        'AK_20_EyeSquintRight': 0.27}, sculpt={}),
    'w-ari-sanchez': made('ari-sanchez', who='Sports_Female_01', hair='bun', hairline='w12', hair_='#37271b', skin='#d39277', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.26,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.32,
        'AK_20_EyeSquintRight': 0.32}, sculpt={}),
    'w-claudia-fernandez': made('claudia-fernandez', who='Female_Adult_01', hair='ponytail', hairline='w01', hair_='#1d1512', skin='#cd9376', whites='#b9aca3', shut=0.012, lashes=0.45,
        level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.51, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.6,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.11,
        'AK_20_EyeSquintRight': 0.11}, sculpt={}),
    'w-martina-calvo': made('martina-calvo', who='Female_Adult_02', hair='ponytail', hair_='#231813', skin='#d7a28a', whites='#b9aca3', shut=0.012, lashes=0.45, sculpt=dict(top=0.03),
        level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.25,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.34,
        'AK_20_EyeSquintRight': 0.34}, eyes='#5f6663'),
    'w-araujo': made('araujo', who='Female_Adult_02', hair='ponytail', hair_='#120d0d', skin='#bc8264', whites='#b9aca3', shut=0.012, lashes=0.45, sculpt=dict(top=0.03), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.29,
        'AK_34_MouthLowerDownLeft': 0.12, 'AK_35_MouthLowerDownRight': 0.12, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.35,
        'AK_20_EyeSquintRight': 0.35}),
    'w-jensen': made('jensen', who='Female_Adult_01', hair='ponytail', hairline='w01', hair_='#36261c', skin='#d39d80', streaks=('#b78f60', 0.16, -0.5, 0.6), ends=0.9, whites='#b9aca3',
        shut=0.012, lashes=0.45, level=14, joy={'AU_12_LipCornerPuller': 0.65, 'HB_07_MouthSmile': 0.67, 'SR_34_Mouth_Smile_Left': 0.27, 'SR_35_Mouth_Smile_Right': 0.27,
        'AU_25_LipsPart': 0.48, 'AK_34_MouthLowerDownLeft': 0.11, 'AK_35_MouthLowerDownRight': 0.11, 'AK_07_CheekSquintLeft': 0.41, 'AK_08_CheekSquintRight': 0.41,
        'AK_19_EyeSquintLeft': 0.34, 'AK_20_EyeSquintRight': 0.34}, sculpt={}),
    'w-icardo': made('icardo', who='Female_Adult_02', hair='ponytail', hair_='#2d1f18', skin='#d49c81', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.25,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.32,
        'AK_20_EyeSquintRight': 0.32}, streaks=('#6d4630', 0.2, -0.5, 0.6), ends=0.8, sculpt={}),
    'w-ortega': made('ortega', who='Female_Adult_02', hair='ponytail', hair_='#37291f', skin='#d39c81', eyes='#5d6a72', whites='#b9aca3', shut=0.012, lashes=0.45, sculpt=dict(top=0.02),
        level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.3,
        'AK_34_MouthLowerDownLeft': 0.13, 'AK_35_MouthLowerDownRight': 0.13, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.27,
        'AK_20_EyeSquintRight': 0.27}),
    'w-guinart': made('guinart', who='Female_Adult_17', hair='bun', hairline='w02', hair_='#17100f', skin='#cf9477', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.26,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.37,
        'AK_20_EyeSquintRight': 0.37}, sculpt={}),
    'w-alonso': made('alonso', who='Female_Adult_02', hair='ponytail', hair_='#2b1f18', skin='#d09778', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.32,
        'AK_34_MouthLowerDownLeft': 0.14, 'AK_35_MouthLowerDownRight': 0.14, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.37,
        'AK_20_EyeSquintRight': 0.37}, sculpt={}),
    'w-salazar': made('salazar', who='Female_Adult_07', hair='ponytail', hair_='#3a2a20', skin='#d1997c', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.25,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.35,
        'AK_20_EyeSquintRight': 0.35}, sculpt={}),
    'w-osoro': made('osoro', who='Female_Adult_01', hair='ponytail', hairline='w01', hair_='#4a3829', skin='#d5977b', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.51, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.61,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.36,
        'AK_20_EyeSquintRight': 0.36}, streaks=('#c9a873', 0.2, -0.5, 0.6), ends=0.9, sculpt={}),
    'w-virseda': made('virseda', who='Female_Adult_02', hair='ponytail', hair_='#201815', skin='#c48f6f', whites='#b9aca3', shut=0.012, lashes=0.45, level=14,
        joy={'AU_12_LipCornerPuller': 0.46, 'HB_07_MouthSmile': 0.62, 'SR_34_Mouth_Smile_Left': 0.19, 'SR_35_Mouth_Smile_Right': 0.19, 'AU_25_LipsPart': 0.18,
        'AK_34_MouthLowerDownLeft': 0.13, 'AK_35_MouthLowerDownRight': 0.13, 'AK_07_CheekSquintLeft': 0.29, 'AK_08_CheekSquintRight': 0.29, 'AK_19_EyeSquintLeft': 0.34,
        'AK_20_EyeSquintRight': 0.34}, eyes='#4f4c46', sculpt={}),
    'w-caldera': made('caldera', who='Female_Adult_02', hair='ponytail', hair_='#211915', skin='#ce9275', whites='#b9aca3', shut=0.012, lashes=0.45, sculpt=dict(top=0.02), level=14,
        joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25, 'AU_25_LipsPart': 0.32,
        'AK_34_MouthLowerDownLeft': 0.14, 'AK_35_MouthLowerDownRight': 0.14, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37, 'AK_19_EyeSquintLeft': 0.37,
        'AK_20_EyeSquintRight': 0.37}),
    'w-eugenio': made('eugenio', who='Security_Female_01', hair='ponytail', hairline='w12', hair_='#4b3222', skin='#d5a085', eyes='#62676a', whites='#b9aca3', shut=0.012, lashes=0.45,
        level=14, joy={'AU_12_LipCornerPuller': 0.48, 'HB_07_MouthSmile': 0.628, 'SR_34_Mouth_Smile_Left': 0.2, 'SR_35_Mouth_Smile_Right': 0.2, 'AU_25_LipsPart': 0.15,
        'AK_34_MouthLowerDownLeft': 0.1, 'AK_35_MouthLowerDownRight': 0.1, 'AK_07_CheekSquintLeft': 0.3, 'AK_08_CheekSquintRight': 0.3, 'AK_19_EyeSquintLeft': 0.29,
        'AK_20_EyeSquintRight': 0.29}, sculpt={}),
    'w-nuria-rodriguez': made('nuria-rodriguez', who='Female_Adult_17', hair='bun', hair_='#241914', skin='#c88d6f', streaks=('#74512f', 0.35, 0.85, 1.25), ends=1.2, whites='#b9aca3',
        shut=0.012, lashes=0.45, level=14, joy={'AU_12_LipCornerPuller': 0.59, 'HB_07_MouthSmile': 0.72, 'SR_34_Mouth_Smile_Left': 0.25, 'SR_35_Mouth_Smile_Right': 0.25,
        'AU_25_LipsPart': 0.31, 'AK_34_MouthLowerDownLeft': 0.13, 'AK_35_MouthLowerDownRight': 0.13, 'AK_07_CheekSquintLeft': 0.37, 'AK_08_CheekSquintRight': 0.37,
        'AK_19_EyeSquintLeft': 0.34, 'AK_20_EyeSquintRight': 0.34}, sculpt={}),
}

"""
Men with long hair, which the library doesn't have: the face of a man under the hair of a woman of the library. They are nobody in particular, so anybody can choose them
(`src/data/faces.ts`). `within` leaves her hairline alone.
"""
LONG_HAIR = {
    'm17': dict(who='Female_Adult_02', face='Sports_Male_04', hair='ponytail', within=(0.6, 0.44), brows=(0, 1.1), sculpt=dict(jaw=0.04, chin=0.03, brow=0.03)),
    'm18': dict(who='Medical_Female_02', face='Male_Adult_16', hair='ponytail', within=(0.6, 0.44), brows=(1, 1.1), sculpt=dict(jaw=0.04, chin=0.04, brow=0.03)),
    'm19': dict(who='Female_Adult_15', face='Male_Adult_20', hair='curls', trim=-1.5, within=(0.6, 0.44), brows=(0, 1.2), sculpt=dict(jaw=0.05, chin=0.04, brow=0.03)),
}
LIKENESSES = {**MEN, **WOMEN, **LONG_HAIR}
