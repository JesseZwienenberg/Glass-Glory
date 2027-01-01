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

"""Nobody smiles on a card of a player who is known for a stern look: takes away what REST in people.py gives everybody."""
STERN = {'AU_25_LipsPart': -0.12, 'AK_34_MouthLowerDownLeft': -0.04, 'AK_35_MouthLowerDownRight': -0.04, 'SR_34_Mouth_Smile_Left': 0.04, 'SR_35_Mouth_Smile_Right': 0.04, 'AU_12_LipCornerPuller': 0.05, 'AK_07_CheekSquintLeft': 0.1, 'AK_08_CheekSquintRight': 0.1,
         'AK_03_BrowInnerUp': 0, 'AK_01_BrowDownLeft': 0.05, 'AK_02_BrowDownRight': 0.05, 'AK_19_EyeSquintLeft': 0.65, 'AK_20_EyeSquintRight': 0.65}
"""How thick his beard is: full on the jaw and under the chin, thin on the cheeks, a narrow moustache, and bare around the lips."""
GALAN_BEARD = [
    (0, 366, 0), (30, 366, 0.05), (45, 366, 0), (100, 340, 0), (150, 340, 0.02), (172, 340, 0.55), (186, 340, 1), (225, 340, 0.9), (150, 300, 0), (166, 300, 0.25), (180, 300, 0.95), (225, 300, 0.9),
    (146, 250, 0), (158, 250, 0.2), (172, 250, 0.95), (225, 250, 0.9), (150, 200, 0), (165, 200, 0.95), (225, 200, 0.9),
    (0, 380, 0.25), (10, 382, 0.5), (24, 380, 0.75), (42, 384, 0.7), (58, 390, 0.3), (72, 386, 0), (110, 380, 0), (145, 380, 0.12), (172, 380, 0.5), (195, 380, 0.85), (222, 380, 0.7),
    (30, 394, 0.6), (52, 400, 0.65), (64, 404, 0.5), (75, 400, 0.05), (95, 404, 0.02), (130, 404, 0.15), (165, 404, 0.5), (195, 404, 0.8),
    (60, 418, 0.4), (72, 418, 0.35), (90, 424, 0.1), (130, 424, 0.3), (165, 424, 0.6), (195, 424, 0.8), (220, 424, 0.6),
    (0, 438, 0.2), (12, 440, 0.15), (35, 440, 0.02), (56, 440, 0.1), (76, 440, 0.3), (100, 444, 0.35), (130, 444, 0.5), (165, 444, 0.7), (195, 444, 0.75), (222, 444, 0.3),
    (0, 460, 0.1), (25, 460, 0.1), (48, 460, 0.3), (70, 460, 0.6), (100, 462, 0.7), (140, 464, 0.8), (180, 464, 0.75), (210, 464, 0.4),
    (0, 474, 0.45), (30, 474, 0.5), (60, 478, 0.8), (100, 482, 0.9), (150, 484, 0.8), (190, 484, 0.45), (0, 500, 0.62), (50, 500, 0.66), (100, 505, 0.66), (150, 505, 0.55), (190, 500, 0.15),
    (0, 528, 0.3), (60, 528, 0.28), (110, 528, 0.18), (150, 525, 0.2), (0, 552, 0.15), (60, 550, 0.12), (110, 545, 0.1), (0, 580, 0), (70, 575, 0), (130, 560, 0), (190, 525, 0), (230, 480, 0), (232, 200, 0.9), (0, 350, 0)]
GALAN_DRAWN = [
    # Everything else is on the photos; the lashes are sharper than those.
    ('lashes', '#120a07', dict(much=0.8)),
]
GALAN_LOCKS = dict(tones=((0.75, 0.74, 0.72), (5.5, 5.1, 4.7)), tufts=[
    # The hairline and the fringe are those of the photo. From there everything goes up, back and to his left, over the hair of the head itself.
    dict(many=34, down=(70, 80), way=(-38, 2), go=(-34, -24), turn=(8, 22), wide=(0.1, 0.18), lift=(0.06, 0.12), end=(-0.02, 0.0), wave=(2, 7), combed=True),
    dict(many=34, down=(63, 71), way=(2, 40), go=(-32, -22), turn=(6, 18), wide=(0.1, 0.18), lift=(0.06, 0.12), end=(-0.02, 0.0), wave=(2, 7), combed=True),
    dict(many=50, down=(48, 62), way=(-58, 58), go=(-28, -18), turn=(8, 20), wide=(0.12, 0.2), lift=(0.06, 0.1), end=(-0.02, 0.0), wave=(2, 6), combed=True),
    dict(many=40, down=(28, 44), way=(-80, 80), go=(-26, -16), turn=(6, 16), wide=(0.14, 0.22), lift=(0.04, 0.07), end=(-0.03, -0.01), wave=(2, 6), combed=True),
    dict(many=26, down=(4, 24), way=(90, 270), go=(16, 26), turn=(-6, 6), wide=(0.16, 0.24), lift=(0.02, 0.03), end=(-0.03, -0.01), wave=(1, 4)),
])
MEN = {
    'm-coello': dict(who='Male_Adult_06', hair='curls', trim=0.15, face='Sports_Male_04', shape={'Business_Male_01': 0.6, 'Male_Adult_06': 0.4}, hair_='#1b1310', skin='#ca9678', brows=(3, 1.3),
                     beard=[('Male_Adult_20', 0.25)], sculpt=dict(long=0.1, wide=-0.03, lips=0.35, top=0.2, front=0.16, low=0.14, sides=-0.03, curl=(0.09, 0.28))),
    'm-tapia': dict(who='Male_Adult_01', hair='crop', trim=-0.1, face='Male_Adult_07', hair_='#17100e', skin='#d19d7f', brows=(3, 1.4), beard=[('Male_Adult_21', 0.4)],
                    sculpt=dict(top=0.15, front=0.12, sides=-0.05, curl=(0.09, 0.3), nose=0.02, lips=0.2)),
    'm-galan': dict(who='Police_Male_07', hair='crop', measured='galan', hair_='#1e1815', skin='#c88a69', eyes='#33190d', whites='#8a7a72', slit=0.26, brows=(0, 0), rest=STERN, joy={'AU_25_LipsPart': 0.45, 'AK_34_MouthLowerDownLeft': 0.3, 'AK_35_MouthLowerDownRight': 0.3, 'SR_34_Mouth_Smile_Left': 1.0, 'SR_35_Mouth_Smile_Right': 1.0, 'AK_50_NoseSneerLeft': 0.15, 'AK_51_NoseSneerRight': 0.15}, stubble=0, shut=0.006, teeth=0.16,
                    sculpt=dict(skull=(0.91, 0.8, 0.88, 0.06), ear=(0.12, 0.16), nose=-0.03, noseLong=0.025, long=0.025, jaw=0.02, chin=0.02, cheek=-0.035, cheekbone=0.015, low=-0.05, sides=0.09, top=0.2, front=0.1), keeps=dict(far=0.3, near=0.85, fine=1.0, red=0.5), drawn=GALAN_DRAWN, skinned='galan', locks=GALAN_LOCKS),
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
