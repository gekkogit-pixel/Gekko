/* Shared by the race frame and the menus. All models use the same physics. */
var OverdriveCars = (() => {
  const carModels = [
    { id: 'agulha', name: 'Agulha', pixels: [762, 1237] },
    { id: 'lotus', name: 'Lotus', pixels: [603, 1195] },
    { id: 'sabia', name: 'Sabiá', pixels: [630, 1223] },
    { id: 'arraia', name: 'Arraia', pixels: [702, 1188] },
    { id: 'bigorna', name: 'Bigorna', pixels: [662, 1238] },
    { id: 'ferrao', name: 'Ferrão', pixels: [730, 1182] },
    { id: 'faisca', name: 'Faísca', pixels: [734, 1222] },
    { id: 'orca', name: 'Orca', pixels: [639, 1240] },
    { id: 'bisao', name: 'Bisão', pixels: [766, 1228] },
    { id: 'cupim', name: 'Cupim', pixels: [885, 1196] },
    { id: 'estalo', name: 'Estalo', pixels: [708, 1249] },
    { id: 'fenda', name: 'Fenda', pixels: [314, 623] },
    { id: 'coral', name: 'Coral', pixels: [298, 630] },
    { id: 'fresta', name: 'Fresta', pixels: [269, 656] },
    { id: 'navalha', name: 'Navalha', pixels: [292, 553] },
    { id: 'brasa', name: 'Brasa', pixels: [294, 584] },
    { id: 'pingo', name: 'Pingo', pixels: [271, 482] },
    { id: 'azimute', name: 'Azimute', pixels: [284, 621] },
  ];
  const defaultModel = carModels[0].id;
  const isCarModel = value => carModels.some(model => model.id === value);
  const imageForModel = (id, compact = false) =>
    '/volta-rapida/cars/' + id + (compact ? '-race' : '') + '.webp?v=79';

  const maxLength = 56.7, maxWidth = 36.45;
  // Share both the body dimensions and the rail-contact probes across the grid.
  const width=31.2,length=maxLength,halfWidth=width*.46,halfLength=length*.48;
  const bumper=halfLength-halfWidth;
  const collisionShape=Object.freeze({width,length,halfWidth,halfLength,
    bumpers:Object.freeze([-bumper,0,bumper]),radius:Math.hypot(halfLength,halfWidth)});
  const sizeForModel=()=>collisionShape;
  function drawingSize(id){
    const {pixels:[w,h]}=carModels.find(m=>m.id===id)??carModels[0];
    // Retain some of the native silhouette without enlarging the collision envelope.
    return {width:Math.min(width*1.08,Math.max(width*.92,length*w/h)),length};
  }

  function sampleCarModels(count, excluded = []) {
    const available = carModels.map(model => model.id).filter(id => !excluded.includes(id));
    return Array.from({ length: Math.min(count, available.length) }, () =>
      available.splice(Math.floor(Math.random() * available.length), 1)[0]);
  }

  return { drawingSize, maxLength, maxWidth, sizeForModel, carModels, defaultModel, isCarModel, imageForModel, sampleCarModels };
})();
if (typeof module !== 'undefined') module.exports = OverdriveCars;
