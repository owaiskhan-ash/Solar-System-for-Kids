import { memo, useEffect, useRef } from "react";

// Draw once, independent of WebGL and asset progress. The corona rotates
// under the foreground disc, so loading never needs a second render loop.
export const Eclipse = memo(function Eclipse() {
  const stars = useRef<HTMLCanvasElement>(null);
  const corona = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const sky = stars.current!;
    const rays = corona.current!;
    const ctx = rays.getContext("2d");
    if (!ctx) return;
    let seed = 814;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const paintSky = () => {
      const w = sky.clientWidth, h = sky.clientHeight;
      const density = Math.min(2, devicePixelRatio, 1920 / Math.max(w, h));
      sky.width = w * density;
      sky.height = h * density;
      const c = sky.getContext("2d");
      if (!c) return;
      c.scale(density, density);
      seed = 123;
      for (let i = 0; i < Math.min(2600, w * h / 680); i++) {
        const x = random() * w, y = random() * h;
        const dim = w > h && h <= 500 ? x > w * .5 : y > h * .58;
        const power = random() ** 5 * (dim ? .18 : 1);
        c.fillStyle = i % 3 ? "#d1e4ff" : "#ffe2bc";
        c.globalAlpha = .2 + .7 * power;
        c.beginPath();
        c.arc(x, y, .32 + power * .64, 0, 2 * Math.PI);
        c.fill();
        if (power > .88) {
          c.globalAlpha = .15;
          c.fillRect(x - 3, y, 6, .5);
          c.fillRect(x, y - 3, .5, 6);
        }
      }
    };
    // Work in units of one eclipse radius.
    const r = rays.width / 6;
    ctx.setTransform(r, 0, 0, r, r * 3, r * 3);
    ctx.clearRect(-3, -3, 6, 6);
    ctx.globalCompositeOperation = "lighter";
    const light = ctx.createLinearGradient(1, 0, 2, 0);
    light.addColorStop(0, "#ffe1ab");
    light.addColorStop(.12, "#ffa75e99");
    light.addColorStop(.46, "#ff752633");
    light.addColorStop(1, "#ff793300");
    ctx.strokeStyle = light;
    for (let i = 0; i < 3200; i++) {
      const a = random() * Math.PI * 2;
      const peak = Math.abs(Math.cos(a + .35)) ** 7;
      const length = (.12 + .78 * peak + .22 * Math.sin(9*a)**2 + .1 * Math.sin(23*a)) * (.18 + random()**2);
      ctx.save();
      ctx.rotate(a);
      ctx.translate(1, 0);
      ctx.scale(length, 1);
      ctx.translate(-1, 0);
      ctx.globalAlpha = .016 + random() * .08;
      ctx.lineWidth = .002 + random() ** 4 * .025;
      ctx.beginPath();
      ctx.moveTo(.98, 0);
      ctx.quadraticCurveTo(1.4, .008 * Math.cos(21*a), 2, length * .14 * Math.sin(6*a));
      ctx.stroke();
      ctx.restore();
    }
    paintSky();
    const observer = new ResizeObserver(paintSky);
    observer.observe(sky);
    return () => observer.disconnect();
  }, []);
  return <>
    <canvas className="boot-sky" ref={stars} aria-hidden="true" />
    <div className="eclipse-frame"><div className="eclipse">
      <canvas ref={corona} width="1200" height="1200" aria-hidden="true" />
      <div className="eclipse-disc">
        <h1>SOL</h1>
        <p>Solar System</p>
      </div>
      <div className="eclipse-flare" aria-hidden="true" />
    </div></div>
  </>;
});
