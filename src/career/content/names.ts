/** Building blocks for invented people. Any likeness to a real player is a coincidence. */
export const FIRST_NAMES = [
  'Milan', 'Ruben', 'Sanne', 'Joost', 'Fleur', 'Bram', 'Lotte', 'Daan', 'Noor', 'Sem', 'Iris', 'Thijs', 'Eva', 'Koen',
  'Femke', 'Lars', 'Anouk', 'Gijs', 'Roos', 'Teun', 'Maud', 'Stijn', 'Esra', 'Yusuf', 'Naima', 'Bilal', 'Samira', 'Karim',
  'Wouter', 'Marieke', 'Jeroen', 'Ilse', 'Pim', 'Saskia', 'Hugo', 'Tess', 'Floor', 'Jasper', 'Nadia', 'Olaf', 'Birgit',
  'Ravi', 'Priya', 'Dewi', 'Rens', 'Mirthe', 'Casper', 'Hanna', 'Timo', 'Jolien', 'Niels', 'Carlijn', 'Mats', 'Elif',
  'Sjoerd', 'Hilde', 'Ferry', 'Wendy', 'Arjen', 'Petra', 'Quinten', 'Vera', 'Tycho', 'Linde', 'Dirk', 'Marloes',
] as const;

/** Which of them are women. The others are men. */
export const HER_NAMES: ReadonlySet<string> = new Set([
  'Sanne', 'Fleur', 'Lotte', 'Noor', 'Iris', 'Eva', 'Femke', 'Anouk', 'Roos', 'Maud', 'Esra', 'Naima', 'Samira', 'Marieke', 'Ilse', 'Saskia', 'Tess',
  'Floor', 'Nadia', 'Birgit', 'Priya', 'Dewi', 'Mirthe', 'Hanna', 'Jolien', 'Carlijn', 'Elif', 'Hilde', 'Wendy', 'Petra', 'Vera', 'Linde', 'Marloes',
]);

export const LAST_NAMES = [
  'van der Lob', 'Glasbeek', 'Hoekstra', 'Netelenbos', 'Kruispas', 'Boterdijk', 'Zandbergen', 'Waterland', 'Kooiman',
  'de Rappe', 'Stuiver', 'Windhorst', 'Ballast', 'Vangers', 'Muurling', 'van Achteren', 'Langstraat', 'Kortebaan',
  'Zijlstra', 'Hekking', 'Draaijer', 'Slagboom', 'van Effen', 'Polderman', 'Nagelhout', 'Sprong', 'Lichtvoet', 'Stilstand',
  'Bovenkamp', 'Vloet', 'Haasnoot', 'de Kalme', 'Donkersloot', 'Vroegop', 'Laatbloem', 'Tegenwind', 'Regenboog',
  'Koudijs', 'Zomerdijk', 'Winterink', 'Punter', 'Setteland', 'Gamelkoorn', 'Dubbelman', 'Rakker', 'Overwater',
  'Onderwater', 'Middelkoop', 'Rechtsma', 'Linkse', 'Schuivens', 'Trapman', 'Bakvis', 'Nettenmaker', 'Vuurboom',
] as const;
