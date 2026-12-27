// An illustrative surface and trajectory in arbitrary units.
(() => {
  const canvas = document.getElementById('trajectory');
  const ctx = canvas?.getContext('2d');
  if (!ctx || !window.ResizeObserver || !window.IntersectionObserver) return;

  const terrain = document.createElement('canvas');
  const grid = terrain.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const figure = canvas.closest('figure');
  const buttons = Array.from(figure.querySelectorAll('[data-mode]'));
  const captions = figure.querySelectorAll('[data-caption]');
  const toggle = document.getElementById('motion-toggle');
  // The drawing and its controls share one clock, measured in visible seconds.
  const duration = { map: 4, plan: 4, guide: 6.5 };
  const hold = 0.55;
  const preview = { map: 0.5, plan: 1, guide: 0.61 };
  const tau = Math.PI * 2;
  const segments = 240;
  const rows = 88;
  const cols = 112;
  let route, trace, line;
  let width = 0, height = 0, unit = 1;
  let time = 0, frame, last;
  let visible = false, paused = reduced.matches;
  let stageIndex = 0, showPreview = paused;

  function selectStage(index) {
    stageIndex = index;
    time = 0;
    showPreview = paused;
    const stage = buttons[index].dataset.mode;
    canvas.dataset.stage = stage;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    captions.forEach(caption => caption.hidden = caption.dataset.caption !== stage);
  }

  function setPaused(value) {
    paused = value;
    if (!paused) showPreview = false;
    canvas.dataset.paused = String(paused);
    toggle.classList.toggle('paused', paused);
    toggle.setAttribute('aria-label', paused ? 'Play simulation' : 'Pause simulation');
    refresh();
  }

  // Layer ridgelines on a plane, rotate it and project from above its near edge.
  function project(u, v) {
    const x = 0.94 * u - 0.34 * v;
    const z = 0.34 * u + 0.94 * v;
    const hill = (a, b, rx, rz) => Math.exp(-((x - a) ** 2 / rx + (z - b) ** 2 / rz));
    const h = 0.49 * hill(-0.47, -0.34, 0.12, 0.23)
            + 0.43 * hill(0.53, -0.30, 0.14, 0.19)
            + 0.29 * hill(0.42, 0.58, 0.35, 0.13)
            + 0.16 * hill(-0.83, 0.62, 0.17, 0.20)
            - 0.12 * hill(-0.09, 0.09, 0.16, 0.11)
            + 0.032 * Math.sin(x * 9 - z * 5) * Math.cos(6 * z + x);
    const scale = 1 / (1 - (0.86 * z + 0.51 * h) / 4.5);
    return {
      x: width * (0.5 + x * 0.49 * scale),
      y: height * (0.56 + (0.51 * z - 0.86 * h) * 0.63 * scale),
      h
    };
  }

  function path(points) {
    const line = new Path2D();
    for (const p of points) line.lineTo(p.x, p.y);
    return line;
  }

  function scan(v) {
    return Array.from({ length: cols + 1 }, (_, i) => project((i / cols - 0.5) * 3.12, v));
  }

  function glow(c, x, y, radius, color) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    c.fillStyle = gradient;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function disc(c, x, y, radius, color) {
    c.beginPath();
    c.arc(x, y, radius, 0, tau);
    c.fillStyle = color;
    c.fill();
  }

  // Cache the surface and the complete planned path until the canvas resizes.
  function buildTerrain() {
    const sample = deviation => Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments;
      const curve = 0.55 - t * 1.14 + 0.16 * Math.sin(tau * t * 1.5 + 2.96);
      const offset = deviation * Math.sin(t * Math.PI) * Math.sin(t * tau * 2.2 - 0.75);
      return project(-0.55 + t * 1.18 + offset * 0.32, curve + offset);
    });
    route = sample(0);
    trace = sample(0.062); // Synthetic tracking drift, with shared endpoints.
    line = path(route);

    grid.lineJoin = 'round';
    let previous;
    for (let j = 0; j <= rows; j++) {
      const row = scan((j / rows - 0.5) * 2.52);
      const front = Math.sin(Math.PI * j / rows);
      if (previous) {
        // Successive translucent strips soften the mesh behind each crest.
        const strip = path(row);
        for (let i = cols; i >= 0; i--) strip.lineTo(previous[i].x, previous[i].y);
        grid.fillStyle = 'rgba(4, 23, 28, .61)';
        grid.fill(strip);
        const ribs = new Path2D();
        const majors = new Path2D();
        for (let i = 0; i <= cols; i++) {
          const rib = i % 5 ? ribs : majors;
          rib.moveTo(previous[i].x, previous[i].y);
          rib.lineTo(row[i].x, row[i].y);
        }
        grid.lineWidth = 0.66 * unit;
        grid.strokeStyle = 'rgba(74, 204, 206, .17)';
        grid.stroke(ribs);
        grid.strokeStyle = 'rgba(110, 235, 231, .46)';
        grid.stroke(majors);
      }
      previous = row;
      const light = grid.createLinearGradient(row[0].x, 0, row[cols].x, 0);
      for (let i = 0; i <= cols; i += 4) {
        const brightness = Math.max(0, Math.min(1, 0.22 + row[i].h * 1.95));
        const alpha = (0.32 + 0.64 * brightness) * (j % 5 ? 0.77 : 1.25) * front;
        light.addColorStop(i / cols, `rgba(${43 + 126 * brightness}, 233, 230, ${alpha})`);
      }
      grid.strokeStyle = light;
      grid.lineWidth = (j % 5 ? 0.75 : 1.08) * unit;
      grid.stroke(path(row));

      // Stable scatter makes the sampled vertices persist across display changes.
      row.forEach((p, i) => {
        if (p.x < 0 || p.x > width || p.y > height * 1.2) return;
        const spark = Math.sin(i * 47.87 + j * 123.6) * 4783;
        const seed = spark - Math.floor(spark);
        if (seed < 0.08 || (i % 5 === 0 && j % 5 === 0)) {
          const size = (1.33 + seed * 0.75) * unit;
          grid.fillStyle = 'rgba(146,251,249,.76)';
          grid.fillRect(p.x - size / 2, p.y - size / 2, size, size);
        }
        if (seed < 0.05) {
          const offset = (seed * 20) ** 2 * height * 0.18;
          grid.fillStyle = 'rgba(98,235,244,.55)';
          grid.fillRect(p.x, p.y - offset, unit * 1.27, unit * 1.27);
        }
      });
    }

    grid.save();
    grid.globalCompositeOperation = 'screen';
    for (const [x, y] of [[0.3, 0.28], [0.76, 0.36], [0.59, 0.65]]) {
      glow(grid, x * width, y * height, height * 0.34, 'rgba(0,202,199,.23)');
    }
    grid.globalCompositeOperation = 'destination-in';
    grid.scale(width, height);
    const mask = grid.createRadialGradient(0.5, 0.5, 0.25, 0.5, 0.5, 0.54);
    mask.addColorStop(0, '#000');
    mask.addColorStop(0.54, 'rgba(0,0,0,.77)');
    mask.addColorStop(1, 'transparent');
    grid.fillStyle = mask;
    grid.fillRect(0, 0, 1, 1);
    grid.restore();
  }

  function drawRoute(guide, progress) {
    // Keep the final segment valid when the tip reaches the endpoint.
    const index = Math.min(segments - 1, Math.floor(progress * segments));
    const mix = progress * segments - index;
    const position = points => ({
      x: points[index].x * (1 - mix) + points[index + 1].x * mix,
      y: points[index].y * (1 - mix) + points[index + 1].y * mix
    });
    const target = position(route);
    const planned = guide ? line : path(route.slice(0, index + 1));
    if (!guide) planned.lineTo(target.x, target.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(34,239,242,.18)';
    ctx.lineWidth = 8 * unit;
    ctx.stroke(planned);
    ctx.strokeStyle = '#abfffa';
    ctx.lineWidth = 1.9 * unit;
    ctx.stroke(planned);
    if (!guide) {
      ctx.setLineDash([2 * unit, 12 * unit]);
      ctx.lineDashOffset = -time * 22 * unit;
      ctx.lineWidth = 3.6 * unit;
      ctx.strokeStyle = '#fff';
      ctx.stroke(planned);
      ctx.setLineDash([]);
      glow(ctx, target.x, target.y, 21 * unit, '#5cfcff');
      disc(ctx, target.x, target.y, 3.6 * unit, '#fff');
    }
    for (const { x, y } of [route[0], route[segments]]) {
      glow(ctx, x, y, 23 * unit, 'rgba(44,235,239,.65)');
      disc(ctx, x, y, 6 * unit, '#042b32');
      ctx.lineWidth = 1.4 * unit;
      ctx.strokeStyle = '#7ff8f4';
      ctx.stroke();
      disc(ctx, x, y, 2.3 * unit, '#fff');
    }
    if (!guide) return;

    const {x, y} = position(trace);
    const start = Math.max(0, index - 78);
    const trail = path(trace.slice(start, index + 1));
    trail.lineTo(x, y);
    ctx.globalAlpha = Math.min(1, 24 * progress);
    ctx.lineWidth = 2.6 * unit;
    const gradient = ctx.createLinearGradient(trace[start].x, trace[start].y, x, y);
    gradient.addColorStop(0, 'rgba(255,173,96,0)');
    gradient.addColorStop(0.55, '#ffad60');
    gradient.addColorStop(1, '#ffc078');
    ctx.strokeStyle = gradient;
    ctx.stroke(trail);
    disc(ctx, target.x, target.y, 2.4 * unit, '#fff');
    ctx.beginPath();
    ctx.moveTo(target.x, target.y);
    ctx.lineTo(x, y);
    ctx.lineWidth = unit;
    ctx.strokeStyle = '#ffe2ae';
    ctx.stroke();
    glow(ctx, x, y, 29 * unit, '#ff872bb0');
    glow(ctx, x, y, 12 * unit, '#ffc078');
    disc(ctx, x, y, 4.5 * unit, '#fffce6');
    const pulse = (time * 0.68 + 0.4) % 1;
    ctx.beginPath();
    ctx.arc(x, y, (9 + 14 * pulse) * unit, 0, tau);
    ctx.strokeStyle = `rgba(255,196,120,${1 - pulse})`;
    ctx.lineWidth = 1.3 * unit;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(terrain, 0, 0, width, height);
    const stage = canvas.dataset.stage;
    const progress = showPreview ? preview[stage] : Math.min(1, time / duration[stage]);
    if (stage !== 'map') {
      drawRoute(stage === 'guide', progress);
      return;
    }
    const sweep = path(scan(-0.82 * Math.cos(progress * Math.PI)));
    ctx.save();
    ctx.globalAlpha = Math.min(1, (duration.map + hold - time) / hold);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = 'rgba(51,246,244,.23)';
    ctx.lineWidth = 12 * unit;
    ctx.stroke(sweep);
    ctx.strokeStyle = '#bcfffd';
    ctx.lineWidth = 1.7 * unit;
    ctx.stroke(sweep);
    ctx.restore();
  }

  function animate(now) {
    if (now - last >= 1000 / 30 - 1) {
      time += Math.min(100, now - last) / 1000;
      last = now;
      if (time >= duration[canvas.dataset.stage] + hold) {
        selectStage((stageIndex + 1) % buttons.length);
      }
      draw();
    }
    frame = requestAnimationFrame(animate);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== width || h !== height || canvas.width !== Math.round(w * dpr)) {
      width = w;
      height = h;
      unit = Math.max(0.72, Math.min(width / 650, height / 470));
      canvas.width = terrain.width = Math.round(w * dpr);
      canvas.height = terrain.height = Math.round(h * dpr);
      ctx.scale(dpr, dpr);
      grid.scale(dpr, dpr);
      buildTerrain();
    }
    draw();
    if (!visible || paused) return;
    last = performance.now();
    frame = requestAnimationFrame(animate);
  }

  document.documentElement.classList.add('has-canvas');
  buttons.forEach((button, index) => button.addEventListener('click', () => {
    selectStage(index);
    refresh();
  }));
  toggle.addEventListener('click', () => setPaused(!paused));
  reduced.addEventListener('change', event => setPaused(event.matches));
  selectStage(0);
  setPaused(reduced.matches);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
    refresh();
  }, { threshold: 0.25 }).observe(canvas);
  new ResizeObserver(refresh).observe(canvas);
  document.addEventListener('visibilitychange', refresh);
})();
