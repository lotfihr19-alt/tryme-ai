/** All widget CSS lives inside a shadow root, so the merchant's theme can't break it and vice versa. */
export const css = (accent: string) => `
:host{all:initial}
*{box-sizing:border-box;font-family:inherit}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;border:0;cursor:pointer;
  font:600 15px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.01em}
.btn:focus-visible,.close:focus-visible,.card:focus-visible,.link:focus-visible{outline:3px solid ${accent};outline-offset:2px}
.btn svg{width:18px;height:18px}
.floating{position:fixed;right:20px;bottom:20px;z-index:2147483000;box-shadow:0 8px 24px rgba(0,0,0,.2)}
.overlay{position:fixed;inset:0;z-index:2147483646;background:rgba(10,10,12,.55);display:flex;align-items:center;justify-content:center;padding:16px;
  font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;animation:fade .15s ease-out}
@keyframes fade{from{opacity:0}to{opacity:1}}
.dialog{--bg:#fff;--fg:#141414;--muted:#6b6b6b;--line:#e7e7e7;--soft:#f5f5f4;background:var(--bg);color:var(--fg);width:min(480px,100%);
  max-height:min(760px,calc(100dvh - 32px));border-radius:18px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.35)}
.dark{--bg:#161616;--fg:#f3f3f3;--muted:#a3a3a3;--line:#2c2c2c;--soft:#202020}
@media (max-width:520px){.overlay{padding:0;align-items:flex-end}.dialog{border-radius:18px 18px 0 0;max-height:94dvh}}
header{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 12px 20px;border-bottom:1px solid var(--line)}
header h2{margin:0;font-size:16px;font-weight:650}
.close{width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:var(--fg);cursor:pointer;display:grid;place-items:center}
.close:hover{background:var(--soft)}
.product{display:flex;gap:12px;align-items:center;padding:12px 20px;background:var(--soft)}
.product img{width:52px;height:64px;object-fit:cover;border-radius:8px;background:#ddd}
.product b{display:block;font-size:14px;font-weight:600}
.product span{font-size:13px;color:var(--muted)}
.body{padding:20px;overflow:auto;flex:1}
.lead{margin:0 0 14px;font-weight:600}
.cards{display:grid;gap:10px}
.card{display:flex;gap:14px;align-items:flex-start;text-align:left;width:100%;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--bg);color:var(--fg);cursor:pointer}
.card:hover{border-color:var(--fg)}
.card .ic{flex:none;width:40px;height:40px;border-radius:10px;background:${accent}1a;color:${accent};display:grid;place-items:center}
.card .ic svg{width:20px;height:20px}
.card b{display:block;font-size:15px;color:var(--fg)}
.card span{display:block;font-size:13px;color:var(--muted);margin-top:2px}
.consent{display:flex;gap:10px;align-items:flex-start;margin-top:16px;font-size:12.5px;color:var(--muted)}
.consent input{margin-top:2px;accent-color:${accent};width:16px;height:16px;flex:none}
.err{margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#fde8e8;color:#9b1c1c;font-size:13px}
.primary{background:${accent};color:#fff;border-radius:12px;width:100%}
.secondary{background:var(--soft);color:var(--fg);border-radius:12px}
.row{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.row .btn{flex:1}
.center{text-align:center;padding:28px 0}
.spinner{width:44px;height:44px;margin:0 auto 16px;border-radius:50%;border:4px solid var(--line);border-top-color:${accent};animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spinner{animation-duration:3s}.overlay{animation:none}}
.muted{color:var(--muted);font-size:13px}
.compare{position:relative;width:100%;aspect-ratio:3/4;border-radius:14px;overflow:hidden;background:var(--soft);user-select:none;touch-action:none}
.compare img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.compare .before{clip-path:inset(0 calc(100% - var(--pos,50%)) 0 0)}
.compare .handle{position:absolute;top:0;bottom:0;left:var(--pos,50%);width:3px;margin-left:-1.5px;background:#fff;box-shadow:0 0 6px rgba(0,0,0,.4)}
.compare .knob{position:absolute;top:50%;left:50%;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;background:#fff;color:#111;display:grid;place-items:center;box-shadow:0 2px 8px rgba(0,0,0,.3)}
.compare .tag{position:absolute;bottom:10px;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:12px;font-weight:600}
.compare .tag.l{left:10px}.compare .tag.r{right:10px}
.compare input[type=range]{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0}
.cam{position:relative;width:100%;aspect-ratio:3/4;border-radius:14px;overflow:hidden;background:#000;touch-action:none}
.cam video{width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.cam .garment{position:absolute;left:50%;top:42%;width:55%;transform:translate(-50%,-50%);opacity:.92;cursor:grab;user-select:none;-webkit-user-drag:none}
.cam .label{position:absolute;left:10px;right:10px;top:10px;padding:6px 10px;border-radius:10px;background:rgba(0,0,0,.55);color:#fff;font-size:12px}
.scale{width:100%;margin-top:10px;accent-color:${accent}}
footer{padding:10px 20px;border-top:1px solid var(--line);text-align:center;font-size:11.5px;color:var(--muted)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

export const icons = {
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  arrows: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
};
