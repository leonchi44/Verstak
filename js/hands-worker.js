// Распознавание рук в отдельном потоке: камера и рисунок его не ждут.
let lm = null, last = 0;
onmessage = async e => {
  const d = e.data;
  if (d.init) {
    try {
      const V = await import(d.base + 'vision_bundle.mjs'); let bin = URL.createObjectURL(new Blob([d.wasm], { type: 'application/wasm' }));
      try { await (await fetch(bin)).body.cancel(); } catch { bin = d.base + 'vision_wasm_internal.wasm'; }
      const files = { wasmLoaderPath: d.base + 'vision_wasm_internal.js', wasmBinaryPath: bin }, make = g => V.HandLandmarker.createFromOptions(files, { ...d.opt, baseOptions: { modelAssetBuffer: d.model, delegate: g } });
      try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
      const c = new OffscreenCanvas(64, 36); c.getContext('2d').fillRect(0, 0, 64, 36); lm.detectForVideo(c.transferToImageBitmap(), last = performance.now()); postMessage({ ready: true }); // первый запуск самый долгий
    } catch (x) { postMessage({ fail: String(x) }); } return;
  }
  const s = performance.now(); let r = null; try { r = lm.detectForVideo(d.bmp, last = Math.max(last + 1, s)); } catch (x) { postMessage({ err: String(x) }); } d.bmp.close();
  postMessage({ t: d.t, ms: performance.now() - s, r: r && { landmarks: r.landmarks, worldLandmarks: r.worldLandmarks, handedness: r.handedness } });
};
