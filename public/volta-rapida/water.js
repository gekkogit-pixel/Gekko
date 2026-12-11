function streamBounds(left,width) {
  let top = Infinity, bottom = -Infinity;
  for (let x = left; x <= left+width+6; x += 6) {
    top = Math.min(top, streamY(x)-streamHalf(x));
    bottom = Math.max(bottom, streamY(x)+streamHalf(x));
  }
  return {top:Math.floor(top)-3, bottom:Math.ceil(bottom)+3};
}

// The bed is painted only once. Shallow banks keep the original mint colour;
// deeper pockets pick up the cooler reflected colour of the woodland.
function paintWoodlandWater(ctx, left, width) {
  const step = 3, {top,bottom} = streamBounds(left,width);
  const strip = document.createElement('canvas');
  strip.width = Math.ceil(width/step);
  strip.height = Math.ceil((bottom-top)/step)+1;
  const brush = strip.getContext('2d'), bed = brush.createImageData(strip.width,strip.height);
  for (let col=0; col<strip.width; col++) {
    const x=left+(col+.5)*step, centre=streamY(x), half=streamHalf(x);
    const channel=.15*Math.sin(x/97)+.10*Math.cos(x/56);
    const light=(1+Math.sin(x/91+.8*Math.cos(x/61)))*.5;
    const first=Math.max(0,Math.floor((centre-half-top)/step)-1);
    const last=Math.min(strip.height,Math.ceil((centre+half-top)/step)+1);
    for(let row=first;row<last;row++){
      const v=(top+(row+.5)*step-centre)/half;
      const shallow=Math.min(1,Math.max(0,(Math.abs(v-channel)-.16)*1.22));
      const shelf=shallow*shallow*(3-2*shallow);
      const leafShade=(1-shelf)*(4+3*Math.sin(v*5+x/53))*(1-light);
      const i=(row*strip.width+col)*4;
      bed.data[i]=66+57*shelf+light*5-leafShade;
      bed.data[i+1]=151+45*shelf+light*5-leafShade;
      bed.data[i+2]=144+26*shelf+light*4-leafShade;
      bed.data[i+3]=255;
    }
  }
  brush.putImageData(bed,0,0);
  ctx.drawImage(strip,left,top,strip.width*step,strip.height*step);
}

// Record the bare water and compare it with the finished scenery at loading
// time. This keeps reflections underneath bridges, rocks, foliage and shadows,
// including hand-painted details whose silhouettes are not collision shapes.
function createStreamMotion(canyon) {
  const sampleStep = 2;
  const {top,bottom} = streamBounds(0,W);
  const cols = Math.ceil(W / sampleStep), rows = Math.ceil((bottom - top) / sampleStep);
  const marks = [];
  let bareWater;

  function sample(ground) {
    const image = document.createElement('canvas');
    image.width = cols;
    image.height = rows;
    const brush = image.getContext('2d', {willReadFrequently:true});
    brush.drawImage(ground.canvas, 0, top, W, rows * sampleStep,
      0, 0, W / sampleStep, rows);
    return brush.getImageData(0, 0, cols, rows).data;
  }

  function prepare(ground) {
    const scene = sample(ground);
    const exposed = new Uint8Array(cols * rows);
    for (let col = 0; col < cols; col++) {
      const x = (col + .5) * sampleStep, centre = streamY(x), half = streamHalf(x) - 2;
      const first = Math.max(0, Math.ceil((centre - half - top) / sampleStep));
      const last = Math.min(rows, Math.floor((centre + half - top) / sampleStep));
      for (let row = first; row < last; row++) {
        const cell = row * cols + col, i = 4 * cell;
        const change = Math.max(Math.abs(scene[i] - bareWater[i]), Math.abs(scene[i+1] - bareWater[i+1]),
          Math.abs(scene[i+2] - bareWater[i+2]));
        exposed[cell] = change < 3;
      }
    }
    bareWater = null;
    // Reflections belong to the river, so camera movement never reseeds them.
    const random = meadowRandom(11, 29, canyon ? 8473 : 2791);
    for (let x = 9; x < W; x += 16 + random() * 26) {
      const lane=(random()*2-1)*.83;
      const y = streamY(x) + lane*streamHalf(x);
      const ring = !canyon && random() < .17;
      const length = ring ? 8 + random()*7 : 13 + random()*(canyon ? 21 : 16);
      // The middle of the channel runs faster than its sheltered banks.
      const travel=(ring?26:(canyon?105:83)+random()*34)*(1-.42*Math.abs(lane));
      const period=(canyon?3500:4100)+random()*1200;
      const layers = createWaterBrush(canyon, ring, random);
      // Bound the full curved journey for the shore/bridge mask. Precompute
      // the flow once. The render loop interpolates it in world coordinates.
      const route=[];
      let radiusY=0;
      const radiusX=Math.ceil(length*1.55+travel*.5+5);
      for(let i=0;i<=8;i++){
        const px=x+(i/8-.5)*travel;
        const flowY=at=>streamY(at)+lane*streamHalf(at);
        const py=flowY(px);
        const angle=Math.atan2(flowY(px+3)-flowY(px-3),6);
        route.push({x:px,y:py,angle});
        radiusY=Math.max(radiusY,Math.ceil(Math.abs(py-y)+length*1.55*Math.abs(Math.sin(angle))+14));
      }
      const left = Math.max(0, Math.floor((x-radiusX)/sampleStep));
      const right = Math.min(cols, Math.ceil((x+radiusX)/sampleStep));
      const first = Math.max(0, Math.floor((y-radiusY-top)/sampleStep));
      const last = Math.min(rows, Math.ceil((y+radiusY-top)/sampleStep));
      let count = 0;
      const clip = new Path2D();
      for (let row = first; row < last; row++) {
        let start = left;
        for (let col = left; col <= right; col++) {
          if (col < right && exposed[row*cols + col]) { count++; continue; }
          if (col > start) clip.rect(start*sampleStep, top+row*sampleStep, (col-start)*sampleStep, sampleStep);
          start = col+1;
        }
      }
      if (!count) continue;
      marks.push({x,y,ring,length,route,layers,radiusX,radiusY,
        clip:count === (right-left)*(last-first) ? null : clip,
        phase:random(),period});
    }
  }

  function paint(ctx, now, left, viewTop, width, height, reduced) {
    if (viewTop > bottom || viewTop + height < top) return;
    const time = reduced ? 0 : now;
    for (const mark of marks) {
      if (mark.x + mark.radiusX < left || mark.x - mark.radiusX > left + width ||
          mark.y + mark.radiusY < viewTop || mark.y - mark.radiusY > viewTop + height) continue;
      const p = (time / mark.period + mark.phase) % 1;
      // Zero opacity and zero opacity derivative where a new crest is born.
      const swell = Math.sin(Math.PI*p)**1.55;
      if (swell < .003) continue;
      ctx.save();
      if (mark.clip) ctx.clip(mark.clip);
      const step=p*(mark.route.length-1),index=Math.floor(step),t=step-index;
      const a=mark.route[index],b=mark.route[index+1];
      ctx.translate(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
      ctx.rotate(a.angle+(b.angle-a.angle)*t);
      ctx.translate(0,1.1*Math.sin(2*Math.PI*p));
      const growth = mark.ring ? .23 + .77*p : .70 + .30*swell;
      ctx.scale(mark.length*growth, mark.ring ? growth : .82+.20*swell);
      for (const layer of mark.layers) {
        ctx.globalAlpha = swell*layer.alpha;
        ctx.fillStyle = layer.color;
        ctx.fill(layer.path);
      }
      ctx.restore();
    }
  }
  return {captureBed(ground){ bareWater = sample(ground); }, prepare, paint};
}

// Brush widths are fractions of the local crest length; heights are world units.
// Tapered ends and gaps in the catchlight keep the surface readable at race zoom.
function createWaterBrush(canyon, ring, random) {
  const layers = [];
  function ribbon(x, y, span, bend, thickness, color, alpha) {
    const path = new Path2D();
    path.moveTo(x, y);
    path.bezierCurveTo(x+span*.25, y+bend, x+span*.68, y+bend*.70, x+span, y-1);
    path.bezierCurveTo(x+span*.66, y+bend*.70+thickness, x+span*.25, y+bend+thickness, x, y);
    path.closePath();
    layers.push({path,color,alpha});
  }
  if (ring) {
    ribbon(-1,.5,1.93,7,1.9,'#b4ddbd',.54);
    ribbon(-.74,-.4,1.44,-5.3,-1.1,'#d8ebc9',.30);
    ribbon(-.64,1.4,1.20,2.8,1.2,'#438e83',.31);
  } else {
    const bow = (random()-.35)*4;
    // A travelling dark flank and a broken highlight give the crest direction
    // over the static painted bed, without a scrolling texture on the banks.
    ribbon(-1.10,.9,1.70,bow+2,3.4,canyon?'#267e81':'#397f76',.42);
    ribbon(-1.05,.5,2.1,bow,4.6,canyon?'#a4d5be':'#72bdaa',canyon?.32:.43);
    ribbon(-.84,-.4,1.27,bow,2.0,canyon?'#f2e6bd':'#d0e8ca',canyon?.66:.60);
    if (random()<.72) {
      ribbon(-.24,4.7,.60+random()*.42,bow*.60,1.3,canyon?'#c7e2c9':'#b4ddc2',.40);
    }
    if (canyon && random()<.40) {
      // Two diverging sun lines briefly join on the shallow, pebbled bed.
      ribbon(-.35,.2,.70,-4.6,1.3,'#c8dfb9',.33);
    }
  }
  return layers;
}
