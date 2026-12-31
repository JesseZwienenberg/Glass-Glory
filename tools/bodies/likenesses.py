"""
The faces of the forty professionals in `src/data/professionals.ts`, in words and numbers. Nobody's photo was used: every head is made from people of the Rocketbox library.

  who      whose head it is, with the hair                       hair     which kind of hair the game should call it
  face     whose face goes under that hair, on the picture       shape    whose faces the shape is made of, and how much of each (without it: `face`)
  sculpt   what is different from that shape, in decimetres, or as a share for the width of something: see `sculpt` in likeness.py
  hair_    the colour of the hair, `streaks` of another colour (which, how much, from and to which height above the eyes)
  skin, eyes                                                     colours
  brows    how much thicker, and how much darker                 beard    whose beard, how much of it, and perhaps only from this height down and this far to the side

Somebody who has to be recognised at once is shaped and drawn by hand instead (Galán is the first):

  points   where the points of the face have to be (`POINTS` in shape.py), in decimetres from the middle, from the height of the eyes and from there to the front; comes before `sculpt`
  drawn    what is drawn on the picture of the face, hair by hair: brows, beard, lashes, moles, shadow (draw.py), in dots of that picture from its middle and its top
  locks    hair made of loose locks (locks.py): `tufts` say how many, where on the head, which way they fall, how long, broad and high
  within   how much of the face `face` comes in the place of the one of `who`            keeps    what `KEEPS` in pictures.py is for this face alone
"""

from people import GRIM

"""Whoever is known for a big smile also has a bit of it when nothing happens."""
HAPPY = {'SR_34_Mouth_Smile_Left': 0.66, 'SR_35_Mouth_Smile_Right': 0.66, 'AK_07_CheekSquintLeft': 0.35, 'AK_08_CheekSquintRight': 0.35}

GALAN = {
    'forehead': (0, 0.43, 0.3), 'glabella': (0, 0.15, 0.39), 'nasion': (0, 0.0, 0.35), 'bridge': (0, -0.19, 0.485), 'tip': (0, -0.415, 0.61), 'under': (0, -0.53, 0.45), 'nostril': (0.1, -0.525, 0.36),
    'wing': (0.185, -0.45, 0.27), 'lipTop': (0, -0.675, 0.45), 'peak': (0.05, -0.665, 0.45), 'lips': (0, -0.73, 0.385), 'lipLow': (0, -0.835, 0.41), 'mouth': (0.3, -0.712, 0.24), 'fold': (0, -0.905, 0.35),
    'chin': (0, -1.09, 0.36), 'menton': (0, -1.23, 0.17), 'throat': (0, -1.36, -0.13), 'chinSide': (0.22, -1.19, 0.1), 'jaw': (0.5, -1.05, -0.22), 'corner': (0.7, -0.8, -0.48), 'cheekbone': (0.655, -0.24, 0.0),
    'cheek': (0.55, -0.62, 0.03), 'laugh': (0.31, -0.59, 0.26), 'browIn': (0.14, 0.1, 0.345), 'browTop': (0.44, 0.17, 0.24), 'browOut': (0.6, 0.07, 0), 'eyeIn': (0.165, -0.028, 0.16),
    'eyeOut': (0.535, 0.012, 0.1), 'lidTop': (0.33, 0.038, 0.215), 'lidLow': (0.35, -0.062, 0.19), 'side': (0.48, 0.61, -0.02), 'temple': (0.685, 0.35, -0.2), 'earFront': (0.745, -0.3, -0.36),
}
GALAN_DRAWN = [
    # Deep eyes, the colour of somebody who is outside a lot, and hollow cheeks.
    ('glow', '#5a2c1c', dict(spots=[(40, 270, 15, 11, 0.32), (72, 272, 34, 6, 0.2), (72, 311, 26, 8, 0.2), (46, 330, 9, 22, 0.14), (118, 398, 30, 26, 0.12)])),
    ('glow', '#b04a35', dict(spots=[(0, 350, 24, 16, 0.2), (108, 345, 40, 24, 0.17), (0, 432, 40, 6, 0.0)])),
    ('moles', '#3a2016', dict(spots=[(122, 352, 1.5, 0.5), (-96, 366, 1.4, 0.42), (-54, 330, 1.1, 0.25), (88, 226, 1.3, 0.3)])),
    ('lashes', '#20140f', dict(much=0.7)),
    ('brows', '#21160f', dict(low=[(27, 270), (50, 270), (72, 265), (92, 263), (112, 267), (128, 275)], high=[(27, 254), (50, 247), (72, 243), (92, 243), (112, 250), (128, 268)])),
    ('beard', '#1d130d', dict(lip=1.25, edge=[(0, 446), (40, 440), (62, 424), (80, 418), (110, 412), (150, 392), (176, 350), (190, 300), (214, 280)], bare=[(27, 441, 15, 12, 0.85)])),
]
GALAN_LOCKS = dict(tones=((0.9, 0.82, 0.72), (5, 4, 3.2)), tufts=[
    # The crown, the top, the fringe that falls over the forehead, and the sides.
    dict(many=18, down=(0, 16), way=(-180, 180), go=(30, 42), turn=(-10, 10), wide=(0.3, 0.42), lift=(0.16, 0.26), end=(0.03, 0.08), wave=(3, 7)),
    dict(many=34, down=(18, 44), way=(-95, 95), go=(28, 42), turn=(2, 16), wide=(0.26, 0.4), lift=(0.16, 0.3), end=(0.03, 0.1), wave=(4, 10)),
    dict(many=26, down=(50, 64), way=(-56, 56), go=(20, 36), turn=(2, 20), wide=(0.22, 0.34), lift=(0.12, 0.2), end=(0.01, 0.05), wave=(4, 10)),
    dict(many=34, down=(44, 72), way=(60, 300), go=(18, 28), turn=(-6, 6), wide=(0.26, 0.36), lift=(0.02, 0.05), end=(-0.01, 0.02), wave=(2, 5)),
])
MEN = {
    'm-coello': dict(who='Male_Adult_06', hair='curls', trim=0.15, face='Sports_Male_04', shape={'Business_Male_01': 0.6, 'Male_Adult_06': 0.4}, hair_='#1b1310', skin='#ca9678', brows=(3, 1.3),
                     beard=[('Male_Adult_20', 0.25)], sculpt=dict(long=0.1, wide=-0.03, lips=0.35, top=0.2, front=0.16, low=0.14, sides=-0.03, curl=(0.09, 0.28))),
    'm-tapia': dict(who='Male_Adult_01', hair='crop', trim=-0.1, face='Male_Adult_07', hair_='#17100e', skin='#d19d7f', brows=(3, 1.4), beard=[('Male_Adult_21', 0.4)],
                    sculpt=dict(top=0.15, front=0.12, sides=-0.05, curl=(0.09, 0.3), nose=0.02, lips=0.2)),
    'm-galan': dict(who='Business_Male_06', hair='crop', face='Male_Adult_08', hair_='#241913', skin='#c28a68', eyes='#4a3220', brows=(0, 0), within=(0.62, 0.62), keeps=dict(near=0.7, fine=0.9, red=0.45), points=GALAN, drawn=GALAN_DRAWN, locks=GALAN_LOCKS,
                    sculpt=dict(top=0.06, front=0.0, sides=-0.03)),
    'm-chingotto': dict(who='Police_Male_06', hair='crop', face='Military_Male_02', shape={'Military_Male_02': 0.6, 'Male_Adult_10': 0.4}, hair_='#120e0d', skin='#9d6a4c', brows=(2, 1.2),
                        rest=HAPPY, sculpt=dict(cheekbone=0.05, top=0.14, front=0.08, long=-0.02, nose=0.03, curl=(0.05, 0.18))),
    'm-lebron': dict(who='Sports_Male_04', hair='crop', face='Sports_Male_04', hair_='#211713', skin='#c28d6c', brows=(2, 1.2), beard=[('Male_Adult_21', 0.55)], sculpt=dict(jaw=0.05, chin=0.03, chinOut=0.03)),
    'm-augsburger': dict(who='Police_Male_07', hair='curls', face='Military_Male_05', hair_='#130e0d', skin='#cc9471', brows=(2, 1.2), rest=HAPPY,
                         sculpt=dict(top=0.26, front=0.16, sides=-0.02, low=0.04, lips=0.3, nose=0.02, curl=(0.1, 0.17))),
    'm-stupaczuk': dict(who='Male_Adult_01', hair='crop', trim=-0.12, face='Business_Male_03', shape={'Business_Male_01': 1}, hair_='#2c1e18', skin='#d9a98c', brows=(1, 1.2), beard=[('Male_Adult_21', 0.35)],
                        sculpt=dict(long=0.12, wide=-0.08, noseLong=0.03, noseOut=0.03, sides=-0.07, front=0.04, ears=0.03)),
    'm-yanguas': dict(who='Male_Adult_06', hair='curls', face='Male_Adult_06', hair_='#291a13', skin='#d7a689', brows=(2, 1.2), beard=[('Male_Adult_21', 1.5)],
                      sculpt=dict(long=0.08, top=0.15, front=0.12, low=0.08, curl=(0.09, 0.33), noseLong=0.03)),
    'm-sanz': dict(who='Male_Adult_02', hair='crop', trim=0, face='Police_Male_07', hair_='#16100f', skin='#dbaa8c', brows=(3, 1.2), beard=[('Male_Adult_21', 0.35)], sculpt=dict(ears=0.07, jaw=0.05, front=-0.02, top=0.04)),
    'm-paquito': dict(who='Business_Male_06', hair='crop', face='Pilot_Male_03', hair_='#33241b', skin='#d4987b', sculpt=dict(wide=0.06, jaw=0.05, cheek=0.03, top=0.08, front=0.08, curl=(0.04, 0.3))),
    'm-di-nenno': dict(who='Business_Male_03', hair='crop', face='Police_Male_06', hair_='#281b15', skin='#d9a78a', brows=(2, 1.3), eyes='#4c5747', beard=[('Male_Adult_20', 0.3)],
                       rest=HAPPY, sculpt=dict(wide=-0.06, long=0.03, cheekbone=0.02, cheek=-0.03, top=0.03, front=0.04)),
    'm-guerrero': dict(who='Male_Adult_06', hair='curls', trim=0.1, face='Male_Adult_08', shape={'Male_Adult_01': 1}, hair_='#181110', skin='#d6a486', brows=(2, 1.3),
                       sculpt=dict(wide=0.05, long=-0.03, top=0.1, front=0.14, low=0.2, sides=-0.05, curl=(0.11, 0.26), lips=0.15)),
    'm-alfonso': dict(who='Male_Adult_08', hair='crop', face='Male_Adult_11', hair_='#4b3424', skin='#deb095', eyes='#3f4a52', brows=(2, 1.2), beard=[('Male_Adult_21', 0.95)], sculpt=dict(jaw=0.05, wide=0.03)),
    'm-libaak': dict(who='Business_Male_06', hair='crop', face='Male_Adult_08', hair_='#21160f', skin='#ca9676', brows=(3, 1.2), sculpt=dict(jaw=0.07, chin=0.03, top=0.12, front=0.14, low=0.06)),
    'm-tello': dict(who='Police_Male_07', hair='crop', face='Military_Male_03', shape={'Military_Male_03': 0.5, 'Male_Adult_13': 0.5}, hair_='#17100e', skin='#c5906f', brows=(2, 1.3), rest=HAPPY, sculpt=dict(wide=0.09, jaw=0.06, cheek=0.04, top=0.08, curl=(0.05, 0.13))),
    'm-arce': dict(who='Sports_Male_01', hair='crop', face='Military_Male_04', hair_='#130e0c', skin='#c99676', brows=(4, 1.5), beard=[('Male_Adult_20', 0.3)], sculpt=dict(long=0.03, lips=0.2)),
    'm-bergamini': dict(who='Male_Adult_20', hair='crop', face='Police_Male_07', hair_='#2d1e16', skin='#dbac90', brows=(2, 1.1), beard=[('Male_Adult_21', 0.8)], sculpt=dict(top=0.07, low=-0.04, curl=(0.05, 0.3))),
    'm-leal': dict(who='Male_Adult_01', hair='crop', face='Sports_Male_02', hair_='#412c1f', streaks=('#a07a50', 0.22, 0.75, 1.15), skin='#c99574', brows=(2, 1.2), sculpt=dict(sides=-0.12, top=0.05, front=0.03, jaw=0.03, wide=-0.02)),
    'm-esbri': dict(who='Male_Adult_20', hair='crop', face='Male_Adult_06', hair_='#2c1d15', skin='#dcac91', brows=(2, 1.1), beard=[('Male_Adult_21', 0.3)], sculpt=dict(long=0.1, wide=-0.04, front=0.15, low=0.2, top=0.08, curl=(0.05, 0.22))),
    'm-momo': dict(who='Sports_Male_04', hair='crop', face='Business_Male_03', hair_='#33231a', skin='#d9a78a', brows=(1, 1.1), beard=[('Male_Adult_21', 0.4)], sculpt=dict(long=0.08, top=0.1, front=0.08, noseLong=0.02, curl=(0.03, 0.35))),
}

WOMEN = {
    'w-triay': dict(who='Female_Adult_02', hair='ponytail', face='Business_Female_04', hair_='#33211a', skin='#c69373', brows=(1, 1.2), sculpt=dict(long=0.1, wide=-0.05, cheek=-0.03, noseLong=0.02)),
    'w-brea': dict(who='Female_Adult_11', hair='ponytail', face='Female_Adult_09', hair_='#16100f', skin='#d29e7e', brows=(3, 1.4), rest=HAPPY, sculpt=dict(jaw=0.02, mouth=0.06)),
    'w-bea-gonzalez': dict(who='Female_Adult_04', hair='bun', hairline='w01', trim=-0.1, face='Female_Adult_04', hair_='#74543a', streaks=('#a27d55', 0.25, 0.7, 1.1), skin='#c99578', eyes='#6f8391', brows=(1, 1.2), rest=HAPPY, sculpt=dict(long=0.05, jaw=0.02)),
    'w-josemaria': dict(who='Medical_Female_02', hair='ponytail', face='Security_Female_01', within=(0.56, 0.36), shape={'Female_Adult_09': 1}, hair_='#33221a', skin='#dba98c', brows=(1, 1.2), sculpt=dict(wide=0.05, cheek=0.05, long=-0.03, top=0.04)),
    'w-ustero': dict(who='Business_Female_04', hair='ponytail', face='Female_Adult_05', within=(0.5, 0.28), shape={'Female_Adult_01': 1}, hair_='#1f1613', skin='#d9a789', brows=(2, 1.2), rest=HAPPY, sculpt=dict(wide=0.05, cheek=0.04, long=-0.02, chin=0.02)),
    'w-ari-sanchez': dict(who='Sports_Female_01', hair='bun', hairline='w12', face='Sports_Female_01', hair_='#80613f', skin='#dcaa8c', brows=(2, 1.2), rest=HAPPY, sculpt=dict(jaw=0.05, long=0.03, mouth=0.1)),
    'w-claudia-fernandez': dict(who='Female_Adult_01', hair='ponytail', hairline='w01', face='Medical_Female_03', within=(0.56, 0.4), hair_='#1d1512', skin='#d4a182', brows=(3, 1.6), sculpt=dict(cheek=-0.02, lips=0.2)),
    'w-martina-calvo': dict(who='Female_Adult_11', hair='ponytail', face='Female_Adult_07', hair_='#432b20', skin='#dfb198', brows=(1, 1.1), sculpt=dict(wide=0.04, cheek=0.04, top=0.03)),
    'w-araujo': dict(who='Female_Adult_02', hair='ponytail', face='Female_Adult_15', within=(0.55, 0.4), shape={'Female_Adult_01': 1}, hair_='#120d0d', skin='#c38e6e', brows=(2, 1.5), sculpt=dict(jaw=0.05, long=0.04, lips=0.2, top=0.03)),
    'w-jensen': dict(who='Female_Adult_01', hair='ponytail', hairline='w01', face='Business_Female_01', within=(0.55, 0.36), shape={'Female_Adult_11': 0.5, 'Female_Adult_01': 0.5}, hair_='#54392a', streaks=('#b78f60', 0.16, -0.5, 0.6), ends=0.9, skin='#c58f70', brows=(3, 1.5), rest=HAPPY, sculpt=dict(cheekbone=0.02, lips=0.3)),
    'w-icardo': dict(who='Pilot_Female_01', hair='bun', face='Female_Adult_17', hair_='#1c1413', skin='#dcab8e', brows=(2, 1.7), rest=HAPPY, sculpt=dict(long=0.06, wide=-0.04, cheekbone=0.03, mouth=0.1)),
    'w-ortega': dict(who='Female_Adult_02', hair='ponytail', face='Medical_Female_02', hair_='#38251c', skin='#dbaa8f', eyes='#66788a', brows=(3, 1.4), sculpt=dict(long=0.08, wide=-0.02, jaw=0.02, top=0.02)),
    'w-guinart': dict(who='Female_Adult_17', hair='bun', hairline='w02', face='Female_Adult_11', within=(0.56, 0.4), shape={'Female_Adult_02': 0.6, 'Female_Adult_09': 0.4}, hair_='#17100f', skin='#d6a283', brows=(2, 1.3), sculpt=dict(wide=0.04, jaw=0.02, cheek=0.02, lips=0.2)),
    'w-alonso': dict(who='Security_Female_01', hair='ponytail', hairline='w12', face='Female_Adult_13', within=(0.5, 0.34), shape={'Business_Female_04': 1}, hair_='#80603f', skin='#ddad90', brows=(1, 1.2), sculpt=dict(long=0.08, jaw=0.02)),
    'w-salazar': dict(who='Female_Adult_07', hair='ponytail', face='Female_Adult_02', hair_='#523827', skin='#d9a789', rest=GRIM, brows=(1, 1.1), sculpt=dict(cheek=-0.04, long=0.03, cheekbone=0.03)),
    'w-osoro': dict(who='Female_Adult_01', hair='ponytail', hairline='w01', face='Female_Adult_01', hair_='#97733f', skin='#dda88a', brows=(1, 1.1), sculpt=dict(wide=0.06, jaw=0.04, cheek=0.05, chin=0.02)),
    'w-virseda': dict(who='Business_Female_04', hair='ponytail', face='Military_Female_02', within=(0.55, 0.36), shape={'Business_Female_04': 1}, hair_='#120d0c', skin='#bb8563', brows=(2, 1.3), sculpt=dict(long=0.08, wide=-0.04, cheekbone=0.05, cheek=-0.05, noseLong=0.02)),
    'w-caldera': dict(who='Pilot_Female_01', hair='bun', face='Female_Adult_09', hair_='#15100f', skin='#d5a081', brows=(3, 1.8), rest=HAPPY, sculpt=dict(long=0.02, top=0.02)),
    'w-eugenio': dict(who='Security_Female_01', hair='ponytail', hairline='w12', face='Female_Adult_17', hair_='#8b6440', skin='#e4bba3', eyes='#6b8799', brows=(0, 0.9), sculpt=dict(wide=0.05, cheek=0.04, long=-0.02)),
    'w-nuria-rodriguez': dict(who='Female_Adult_04', hair='bun', hairline='w01', trim=-0.1, face='Female_Adult_15', within=(0.55, 0.4), shape={'Female_Adult_07': 1}, hair_='#35221a', streaks=('#74512f', 0.35, 0.85, 1.25), ends=1.2, skin='#cf9a7b', brows=(2, 1.3), rest=HAPPY, sculpt=dict(cheekbone=0.02, mouth=0.05)),
}

LIKENESSES = {**MEN, **WOMEN}
