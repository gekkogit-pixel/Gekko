function roundedShape(ctx,x,y,radiusX,radiusY,fill) {
  ctx.beginPath();
  ctx.ellipse(x,y,radiusX,radiusY,0,0,Math.PI*2);
  ctx.fillStyle=fill;
  ctx.fill();
}
