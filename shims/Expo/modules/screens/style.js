import { css } from '../../kit/style'
import { glass } from '../../made-for'

/** The system's font has a name of its own in React Native. */
export const font = name => (name === 'System' ? undefined : name)

css(`
/* What is blurred is only what the stack itself has, and not the round corners of a phone drawn around the page. */
[data-stack]{position:relative;overflow:hidden;isolation:isolate;will-change:opacity}
.rns-screen,.rns-window{position:absolute;inset:0;display:flex;flex-direction:column}
.rns-content{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden}
.rns-window{z-index:1000;overflow:hidden;touch-action:none}
.rns-window>.rns-screen{touch-action:auto}
.rns-dim{position:absolute;inset:0;background:rgba(0,0,0,.1);pointer-events:none;display:none}
/* A stack in a sheet leaves that to it, because Chrome doesn't cut off its corners otherwise. */
.rns-window [data-stack]{will-change:auto}
.rns-sheet{will-change:opacity;top:auto;overflow:hidden;background:var(--under,transparent)}
.rns-sheet.glassy{-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);background:rgba(250,250,252,.82);box-shadow:0 12px 48px rgba(0,0,0,.18)}
.rns-dark>.rns-sheet.glassy{background:rgba(32,32,34,.82)}
.rns-sheet.glassy{transition:background-color .2s}
.rns-sheet.glassy.whole{background-color:#fff}
.rns-dark>.rns-sheet.glassy.whole{background-color:#1c1c1e}
.rns-grabber{position:absolute;top:5px;left:50%;width:36px;height:5px;margin-left:-18px;border-radius:3px;background:rgba(60,60,67,.3);z-index:10;pointer-events:none}
.rns-dark .rns-grabber{background:rgba(235,235,245,.3)}
.rns-bar{position:absolute;top:0;left:0;right:0;pointer-events:none}
.rns-bar [data-part]{will-change:transform}
.rns-backdrop{position:absolute;inset:0;overflow:hidden}
.rns-hairline{position:absolute;left:0;right:0;bottom:0;height:.33px;background:rgba(0,0,0,.3)}
.dark .rns-hairline{background:rgba(255,255,255,.18)}
.rns-edge{position:absolute;inset:0 0 -24px;opacity:0;transition:opacity .25s;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);-webkit-mask-image:linear-gradient(#000 45%,transparent);mask-image:linear-gradient(#000 45%,transparent);background:linear-gradient(rgba(255,255,255,.72),rgba(255,255,255,.3))}
.dark .rns-edge{background:linear-gradient(rgba(0,0,0,.66),rgba(0,0,0,.25))}
.rns-row{position:absolute;left:0;right:0;display:flex;align-items:center;gap:8px;padding:0 ${glass ? 16 : 8}px}
.rns-side{display:flex;align-items:center;flex:1 0 0%;min-width:max-content;gap:${glass ? 8 : 0}px;position:relative}
.rns-side.right{justify-content:flex-end}
.rns-side>*,.rns-title>*,.rns-search{pointer-events:auto}
.rns-title{flex:0 1 auto;min-width:0;display:flex;justify-content:center;align-items:center;text-align:center}
.rns-text{font-size:17px;font-weight:600;letter-spacing:-.43px;line-height:22px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rns-back{display:flex;align-items:center;height:44px;color:var(--tintColor);transition:opacity .15s}
.rns-back:active,.rns-item:active{opacity:.3;transition:none}
.rns-back .rns-text{font-weight:400;margin-inline-start:5px;max-width:calc(100vw / 3)}
.rns-item{display:flex;align-items:center;justify-content:center;min-height:44px;padding:0 8px;font-size:17px;letter-spacing:-.43px;white-space:nowrap;position:relative;transition:opacity .15s}
.rns-group{display:flex;align-items:center;min-width:44px;height:44px;border-radius:22px;justify-content:center}
.rns-group:has(>:not(.rns-item)){padding:0 4px}
.rns-group.round{width:44px;padding:0}
.rns-group .rns-item{padding:0 10px;min-width:36px;height:44px}
.rns-group .rns-item.text{padding:0 16px}
.rns-group:active:has(.rns-item:active,.rns-back:active){transform:scale(1.08);transition:transform .15s}
.rns-group .rns-item:active,.rns-group .rns-back:active{opacity:.6}
.rns-group{transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.rns-group.tinted{background-color:var(--tintColor);color:#fff}
.rns-badge{position:absolute;top:3px;right:0;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ff3b30;color:#fff;font-size:12px;line-height:18px;text-align:center;letter-spacing:0}
.rns-large{position:absolute;left:0;right:0;height:52px;overflow:hidden}
.rns-large>div{height:52px;padding:3px ${glass ? 20 : 16}px 8px;font-size:34px;line-height:41px;font-weight:700;letter-spacing:.4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;transform-origin:left bottom}
.rns-fades{transition:opacity .2s}
.rns-search{position:absolute;left:0;right:0;display:flex;align-items:center;padding:0 16px;gap:${glass ? 10 : 0}px;overflow:hidden;box-sizing:border-box}
.rns-field{flex:1;min-width:0;display:flex;align-items:center;height:${glass ? 44 : 36}px;border-radius:${glass ? 22 : 10}px;padding:0 ${glass ? 12 : 6}px;gap:6px;color:var(--label2)}
.rns-field:not(.mw-glass){background:var(--fill3)}
.rns-field input{flex:1;min-width:0;width:0;height:100%;font-size:17px;letter-spacing:-.43px;color:var(--label);cursor:text;-webkit-user-select:text;user-select:text}
.rns-field input::placeholder{color:var(--label2);opacity:1}
.rns-field input::-webkit-search-cancel-button{display:none}
.rns-cancel{overflow:hidden;white-space:nowrap;font-size:17px;letter-spacing:-.43px;color:var(--tintColor);width:0;opacity:0;transition:width .3s,opacity .3s}
.rns-cancel.on{opacity:1}
.rns-foot{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;pointer-events:none}
.rns-foot>*{pointer-events:auto}
.rns-toolbar{display:flex;align-items:center;gap:10px;flex:1;min-width:0;padding:0 28px;box-sizing:border-box}
${glass ? '' : '.rns-toolbar{padding:0 8px;gap:0;position:relative}'}
.rns-slot{display:flex;flex:1;min-width:0}
.rns-slot:empty{display:none}
.rns-toolbar.tabbed{padding:0 21px 0 77px}
@keyframes rns-out{to{transform:translateY(-100%)}}
@keyframes rns-in{from{transform:translateY(-100%)}}
.rns-out{animation:rns-out .3s ease-out both}
.rns-in{animation:rns-in .3s ease-out}
`)
