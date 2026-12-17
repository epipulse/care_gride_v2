/* Platform layer: one API for Android (Capacitor), laptop browsers and the web (Dawai Dost pattern).
   gps()        position with accuracy in metres (flag > 20 m)
   saveFile()   download in a browser; save + share sheet on Android
   persist()    ask the browser not to clear our storage */
(function (root) {
  'use strict';
  const Cap = root.Capacitor;
  const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plugin = (n) => (native && Cap.Plugins && Cap.Plugins[n]) || null;

  /** Best of several fixes: keeps reading for up to 12 s or until accuracy is 10 m or better. */
  async function gps(timeoutMs) {
    if (!plugin('Geolocation') && root.navigator.geolocation && root.navigator.geolocation.watchPosition) {
      return new Promise((ok, bad) => {
        let best = null;
        const done = () => { root.navigator.geolocation.clearWatch(id); clearTimeout(t); best ? ok(best) : bad(new Error('Could not get the location. Go outside and try again.')); };
        const id = root.navigator.geolocation.watchPosition((pos) => {
          const f = {lat: round(pos.coords.latitude), lon: round(pos.coords.longitude), acc: Math.round(pos.coords.accuracy), n: ((best && best.n) || 0) + 1};
          if (!best || f.acc <= best.acc) best = Object.assign(f, {n: f.n});
          if (best.acc <= 10) done();
        }, (e) => { if (e.code === 1) { root.navigator.geolocation.clearWatch(id); clearTimeout(t); bad(new Error('Location permission was refused.')); } }, {enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs || 12000});
        const t = setTimeout(done, timeoutMs || 12000);
      });
    }
    return gpsOnce(timeoutMs);
  }
  async function gpsOnce(timeoutMs) {
    const G = plugin('Geolocation');
    const opts = {enableHighAccuracy: true, timeout: timeoutMs || 20000, maximumAge: 10000};
    if (G) {
      const p = await G.getCurrentPosition(opts);
      return {lat: round(p.coords.latitude), lon: round(p.coords.longitude), acc: Math.round(p.coords.accuracy)};
    }
    if (!root.navigator.geolocation) throw new Error('This device has no GPS.');
    return new Promise((ok, bad) => root.navigator.geolocation.getCurrentPosition(
      (p) => ok({lat: round(p.coords.latitude), lon: round(p.coords.longitude), acc: Math.round(p.coords.accuracy)}),
      (e) => bad(new Error(e.code === 1 ? 'Location permission was refused.' : 'Could not get the location. Go outside and try again.')), opts));
  }
  const round = (x) => Math.round(x * 1e6) / 1e6;

  async function saveFile(name, text, mime) {
    const FS = plugin('Filesystem'), Share = plugin('Share');
    if (FS) {
      const r = await FS.writeFile({path: name, data: text, directory: 'CACHE', encoding: 'utf8'});
      if (Share) await Share.share({title: name, files: [r.uri], dialogTitle: 'Save or send ' + name});
      return 'shared';
    }
    const blob = new Blob([text], {type: mime || 'text/plain'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'downloaded';
  }
  async function persist() {
    try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { /* ignore */ }
    return false;
  }
  root.CG = root.CG || {};
  root.CG.platform = {native, gps, saveFile, persist};
})(window);
