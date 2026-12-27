(() => {
  'use strict';
  const map = document.querySelector('.space-map .routes');
  const toggle = document.getElementById('travel-toggle');
  if (!map?.pauseAnimations || !toggle || !window.SVGAnimateMotionElement) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  let visible = !('IntersectionObserver' in window);
  map.pauseAnimations();

  function svg(tag, attrs) {
    const node = document.createElementNS(map.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }

  // Vary the gaps and easing, but share a period so the lights never bunch up over time.
  map.querySelectorAll('path[data-duration]').forEach((path, i) => {
    const seconds = Number(path.dataset.duration);
    const returning = path.hasAttribute('data-return');
    const farScale = path.parentNode.dataset.scale;
    for (let j = 0; j < 5; j++) {
      const seed = i * 3.9 + j * 2.4;
      const offset = (0.1 + i * 0.382 + j / 5 + 0.04 * Math.sin(seed)) % 1;
      const timing = {dur: seconds + 's', begin: -seconds * offset + 's', repeatCount: 'indefinite'};
      // Match the change in apparent size to the distance traveled along the curve.
      const pace = 0.53 + 0.04 * Math.cos(seed);
      const glide = {
        ...timing, calcMode: 'spline', keyTimes: '0;1',
        keySplines: returning ? '0.33 0.14 0.67 ' + (1 - pace) : '0.33 ' + pace + ' 0.67 0.86'
      };
      const light = svg('g', {opacity: 0});
      const dot = svg('g', {opacity: 0.9 + 0.1 * Math.sin(seed)});
      dot.append(
        svg('use', {href: '#traveler', transform: 'scale(' + (1 + 0.13 * Math.cos(seed)) + ')'}),
        svg('animateTransform', {...glide, attributeName: 'transform', type: 'scale',
          values: returning ? farScale + ';1' : '1;' + farScale})
      );
      light.append(
        dot,
        svg('animateMotion', {...glide, path: path.getAttribute('d'), keyPoints: '0;1'}),
        svg('animate', {...timing, attributeName: 'opacity', values: '0;1;1;0', keyTimes: '0;0.035;0.965;1'})
      );
      path.parentNode.append(light);
    }
  });

  function sync() {
    if (paused || !visible || document.hidden) map.pauseAnimations();
    else map.unpauseAnimations();
  }

  function setPaused(value) {
    paused = value;
    toggle.classList.toggle('paused', paused);
    toggle.setAttribute('aria-label', paused ? 'Play space travel' : 'Pause space travel');
    sync();
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(map);
  }
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', event => setPaused(event.matches));
  toggle.addEventListener('click', () => setPaused(!paused));
  setPaused(paused);
  toggle.hidden = false;
})();
