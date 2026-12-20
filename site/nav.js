/* Shared top bar, footer and scroll reveal. */
(function () {
  const here = location.pathname.split('/').pop() || 'index.html';
  const links = [['index.html', 'One Health idea'], ['index.html#map', 'System map'], ['deploy.html', 'Devices and network'], ['install.html', 'Install'], ['drone.html', 'Drone capture'], ['about.html', 'About'], ['https://github.com/epipulse/care_gride_v2', 'GitHub']];
  const nav = document.createElement('nav');
  nav.className = 'top';
  nav.innerHTML = '<a class="brand" href="index.html">🌐 CareGrid</a>' + links.map(([h, t]) => `<a href="${h}" class="${h === here ? 'on' : ''}">${t}</a>`).join('');
  document.body.prepend(nav);
  const f = document.createElement('footer');
  f.innerHTML = 'CareGrid · open source (MIT) · <a href="https://github.com/epipulse/care_gride_v2">source code</a> · all names on these pages are made up';
  document.body.append(f);
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold: 0.12});
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
})();
