/** Styles for the learning pathway — a plain module so the server page can include them. */
export const LEARNING_PATH_CSS = `
.ke-lp-progress{height:8px;border-radius:999px;background:rgb(var(--ke-fg-rgb) / .07);overflow:hidden}
.ke-lp-progress i{display:block;height:100%;background:var(--ke-green-500);border-radius:999px}
.ke-lp-count{margin:6px 0 14px;font-size:13px;color:var(--ke-dark-text-muted)}
.ke-lp-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.ke-lp-list>li{border-radius:16px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-lp-list>li[data-done=true]{border-color:rgba(147,201,63,.4)}
.ke-lp-head{display:flex;gap:12px;align-items:center;width:100%;padding:14px 16px;background:none;border:0;color:var(--ke-ink-strong);font:inherit;font-family:var(--font-display);font-weight:700;font-size:16.5px;text-align:left;cursor:pointer}
.ke-lp-num{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:999px;border:1px solid rgba(147,201,63,.45);color:var(--ke-accent-text);font-size:13px;font-family:var(--font-mono)}
.ke-lp-body{padding:0 16px 16px;display:grid;gap:12px}
.ke-lp-body>p{margin:0;color:rgb(var(--ke-text-rgb) / .8);font-size:15px;line-height:1.65}
.ke-lp-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px}
.ke-lp-example{padding:12px 14px;border-radius:12px;background:rgba(147,201,63,.07);border:1px solid rgba(147,201,63,.22);color:var(--ke-ink-strong);font-size:14.5px}
.ke-lp-example ul{margin:6px 0 0;padding-left:18px;color:rgb(var(--ke-text-rgb) / .82);display:grid;gap:3px}
.ke-lp-diagram{padding:12px 14px;border-radius:12px;background:rgb(var(--ke-fg-rgb) / .03);border:1px solid rgb(var(--ke-fg-rgb) / .08)}
.ke-lp-flow{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ke-lp-flow li{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:10px;background:rgb(var(--ke-fg-rgb) / .06);color:var(--ke-ink-strong);font-size:13px}
.ke-lp-flow li+li:before{content:"→";color:var(--ke-accent-text);margin-right:4px}
.ke-lp-flow--time li+li:before{content:"›"}
.ke-lp-n{font-family:var(--font-mono);font-size:11px;color:var(--ke-accent-text)}
.ke-lp-flows{display:grid;gap:8px}
.ke-lp-flows strong{display:block;font-size:12.5px;color:var(--ke-dark-text-muted);margin-bottom:4px}
.ke-lp-bars{display:grid;gap:8px}
.ke-lp-bars div{display:grid;grid-template-columns:minmax(90px,38%) 1fr auto;gap:8px;align-items:center;font-size:13px;color:rgb(var(--ke-text-rgb) / .82)}
.ke-lp-bars i{display:block;height:12px;border-radius:0 6px 6px 0;background:var(--ke-green-500)}
.ke-lp-bars b{color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-lp-label{margin:0;display:grid;gap:6px;font-size:13px}
.ke-lp-label div{display:grid;grid-template-columns:minmax(100px,38%) 1fr;gap:8px;padding-bottom:6px;border-bottom:1px dashed rgb(var(--ke-fg-rgb) / .12)}
.ke-lp-label dt{color:var(--ke-dark-text-muted)}
.ke-lp-label dd{margin:0;color:var(--ke-ink-strong)}
.ke-lp-label small{display:block;color:var(--ke-dark-text-muted)}
.ke-lp-quiz{border:1px solid rgb(var(--ke-fg-rgb) / .1);border-radius:12px;padding:10px 14px 12px;margin:0;display:grid;gap:6px}
.ke-lp-quiz legend{padding:0 6px;color:var(--ke-ink-strong);font-weight:600;font-size:14.5px}
.ke-lp-quiz label{display:flex;gap:8px;align-items:center;font-size:14.5px;color:rgb(var(--ke-text-rgb) / .85);cursor:pointer;padding:4px 6px;border-radius:8px}
.ke-lp-quiz label[data-state=right]{background:rgba(147,201,63,.14)}
.ke-lp-quiz label[data-state=wrong]{background:rgba(246,165,165,.12)}
.ke-lp-right,.ke-lp-wrong{margin:4px 0 0;font-size:14px;line-height:1.55}
.ke-lp-right{color:var(--ke-accent-text)}
.ke-lp-wrong{color:var(--ke-amber-text)}
.ke-lp-action{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.ke-lp-action p{flex-basis:100%;margin:0;font-size:14px;color:var(--ke-ink-strong)}
.ke-lp-action a{display:inline-flex;gap:6px;align-items:center;font-weight:700}
.ke-lp-next{background:none;border:1px solid rgb(var(--ke-fg-rgb) / .2);border-radius:999px;padding:6px 14px;color:var(--ke-ink-strong);font:inherit;font-size:13.5px;cursor:pointer}
`
