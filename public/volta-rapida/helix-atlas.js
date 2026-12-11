// Source rectangles in the original illustrated night-circuit sheets.
const helixSheets = {
  paddock: {
    serviceAwning: [12, 29, 829, 376],
    podium: [30, 456, 790, 404],
    studio: [940, 402, 757, 461],
  },
  rescue: {rescue: [0, 0, 840, 375]},
  architecture: {
    pitHall: [7, 5, 1522, 408],
    timing: [48, 445, 457, 554],
    club: [572, 543, 948, 429],
  },
  botany: {
    pine: [2, 2, 353, 292],
    blackPine: [360, 2, 323, 286],
    cedar: [688, 2, 263, 320],
    birch: [956, 2, 320, 314],
    copper: [1281, 2, 370, 292],
    maple: [2, 327, 283, 326],
    hornbeam: [290, 327, 229, 342],
    cypress: [524, 327, 116, 351],
    heather: [645, 327, 301, 140],
    grass: [951, 327, 297, 195],
    olive: [1253, 327, 325, 164],
    lavender: [2, 683, 252, 181],
    woodOak: [259, 683, 418, 294],
    woodCedar: [682, 683, 424, 289],
    woodDune: [1111, 683, 406, 298],
    woodMaple: [2, 986, 420, 309],
    woodHornbeam: [427, 986, 426, 277],
    woodSpruce: [858, 986, 429, 319],
    woodLime: [1292, 986, 420, 309],
    woodCopper: [2, 1310, 422, 301],
  },
};
const helixImages = {};
if (helix) for (const key of [...Object.keys(helixSheets),'facades']) {
  const image = new Image();
  image.src = "./helix-" + key + ".webp?v=1";
  helixImages[key] = image;
}
