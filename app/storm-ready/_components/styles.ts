export const STORM_READY_CSS = `
.ke-sr-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:20px;align-items:start}
.ke-sr-h3{font-family:var(--font-display);font-weight:700;font-size:14px;letter-spacing:.02em;color:var(--ke-dark-text);margin:0 0 6px;padding:0}
.ke-sr-car{display:grid;gap:6px;padding:12px 14px;border-radius:14px;background:rgba(62,207,142,.06);border:1px solid rgba(62,207,142,.22)}
.ke-sr-mini{width:46px;height:26px;padding:0 6px;border-radius:7px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:rgb(var(--ke-fg-rgb) / .05);color:var(--ke-ink-strong);text-align:center}
.ke-sr-link{display:inline-flex;align-items:center;gap:5px;background:none;border:0;padding:0;color:var(--ke-accent-text);font:inherit;font-size:13.5px;font-weight:600;text-decoration:none;cursor:pointer}
.ke-sr-link:hover{text-decoration:underline}
.ke-sr-reminder{display:flex;gap:14px;align-items:flex-start;padding:20px 22px;border-radius:20px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-sr-reminder h2{font-family:var(--font-display);font-weight:700;font-size:18px;color:var(--ke-ink-strong);margin:0}
.ke-sr-reminder p{margin:0;color:var(--ke-dark-text-muted);font-size:14px;line-height:1.55}
.ke-sr-remind-btn{min-height:40px;padding:8px 18px;border-radius:999px;border:1px solid var(--ke-accent-text);background:transparent;color:var(--ke-accent-text);font-weight:700;font-size:14px;cursor:pointer}
.ke-sr-remind-btn[aria-pressed=true]{background:color-mix(in srgb,var(--ke-accent-text) 14%,transparent);color:var(--ke-ink-strong)}
.ke-sr-remind-btn:focus-visible{outline:2px solid var(--ke-accent-text);outline-offset:2px}
.ke-sr-note{margin:0;padding:12px 14px;border-radius:12px;background:rgba(255,200,87,.08);border:1px solid rgba(255,200,87,.28);color:var(--ke-dark-text);font-size:14px;line-height:1.55}
.ke-sr-storms{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.ke-sr-storm{display:grid;gap:12px;padding:16px;border-radius:14px;background:rgb(var(--ke-fg-rgb) / .03);border:1px solid rgb(var(--ke-fg-rgb) / .08)}
.ke-sr-storm__head{display:flex;gap:12px;align-items:flex-start;color:var(--ke-ink-strong);font-size:17px}
.ke-sr-storm__head svg{color:var(--ke-warn-text);margin-top:3px;flex:none}
.ke-sr-badge{display:inline-block;margin-left:10px;padding:2px 9px;border-radius:999px;border:1px solid #f6a5a5;color:var(--ke-danger-text);font-size:12px;font-weight:700;vertical-align:2px}
.ke-sr-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0}
.ke-sr-facts dt{font-size:12px;color:var(--ke-dark-text-muted)}
.ke-sr-facts dd{margin:2px 0 0;color:var(--ke-ink-strong);font-weight:700;font-variant-numeric:tabular-nums}
.ke-sr-facts small{font-weight:500;color:var(--ke-dark-text-muted)}
.ke-sr-rows{display:grid;gap:6px}
.ke-sr-row>[role=cell]{display:block;min-width:0}
.ke-sr-row>[role=cell]>input{width:100%}
.ke-sr-row{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) 54px 32px;gap:6px;align-items:center}
.ke-sr-row--head span{font-size:12px;color:var(--ke-dark-text-muted)}
.ke-sr-icon{display:grid;place-items:center;width:32px;height:38px;border-radius:8px;background:none;border:1px solid rgb(var(--ke-fg-rgb) / .12);color:var(--ke-dark-text-muted);cursor:pointer}
.ke-sr-icon:hover{color:var(--ke-danger-text);border-color:rgba(246,165,165,.4)}
.ke-sr-pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ke-sr-result{display:grid;gap:12px;padding:18px;border-radius:16px;background:rgba(63,157,42,.07);border:1px solid rgba(110,200,90,.22)}
.ke-sr-check-label{font-size:13px;color:var(--ke-dark-text)}
.ke-sr-progress{height:8px;border-radius:999px;background:rgb(var(--ke-fg-rgb) / .06);overflow:hidden}
.ke-sr-progress i{display:block;height:100%;background:var(--ke-green-400);border-radius:999px;transition:width .3s}
.ke-sr-group{border:0;margin:0;padding:0;display:grid;gap:8px}
.ke-sr-item{display:flex;gap:10px;align-items:flex-start;font-size:14.5px;line-height:1.5;color:var(--ke-dark-text);cursor:pointer}
.ke-sr-item input{margin-top:4px;width:17px;height:17px;accent-color:var(--ke-green-500);flex:none}
.ke-sr-item input:checked+span{color:var(--ke-dark-text-muted);text-decoration:line-through}
.ke-sr-safety{display:grid;gap:14px;padding:24px;border-radius:20px;background:rgba(217,83,79,.06);border:1px solid rgba(246,165,165,.22)}
.ke-sr-safety ul{margin:0;padding-left:18px;display:grid;gap:6px;font-size:14px;line-height:1.55;color:var(--ke-dark-text)}
.ke-sr-map{height:clamp(280px,42vh,420px);border-radius:16px;overflow:hidden;background:#a7d3ee}
.ke-sr-shelters{list-style:none;margin:0;padding:0;display:grid;gap:8px;max-height:420px;overflow:auto}
.ke-sr-shelters li{display:grid;grid-template-columns:20px 1fr auto;gap:10px;align-items:center;padding:10px 12px;border-radius:12px;background:rgb(var(--ke-fg-rgb) / .03);color:var(--ke-ink-strong)}
.ke-sr-shelters li svg{color:var(--ke-info-text)}
.ke-sr-chips{display:flex;flex-wrap:wrap;gap:6px}
.ke-sr-chips button{border:1px solid rgb(var(--ke-fg-rgb) / .16);background:rgb(var(--ke-fg-rgb) / .03);color:var(--ke-dark-text);border-radius:999px;padding:8px 14px;font:inherit;font-size:14px;cursor:pointer;min-height:40px}
.ke-sr-chips button[aria-checked=true]{background:var(--ke-green-400);border-color:var(--ke-green-400);color:#0d1714;font-weight:700}
.ke-sr-chips small{font-size:12px;opacity:.8}
.ke-sr-five{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px}
.ke-sr-five li{display:grid;gap:4px;align-content:start;padding:10px 12px;border-radius:12px;background:rgb(var(--ke-fg-rgb) / .03);border:1px solid rgb(var(--ke-fg-rgb) / .08)}
.ke-sr-five li[data-status=fail]{border-color:rgba(246,165,165,.45)}
.ke-sr-five li[data-status=marginal]{border-color:rgba(255,200,87,.4)}
.ke-sr-alert{margin:0;padding:12px 14px;border-radius:12px;background:rgba(217,83,79,.1);border:1px solid rgba(246,165,165,.4);color:var(--ke-dark-text);font-size:14px;line-height:1.55}
.ke-sr-alert ul{margin:6px 0 0;padding-left:18px;display:grid;gap:4px}
.ke-sr-plan{display:grid;gap:10px;padding:16px;border-radius:16px;background:rgb(var(--ke-fg-rgb) / .02);border:1px solid rgb(var(--ke-fg-rgb) / .08)}
.ke-sr-prios{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px}
.ke-sr-prios label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:14px;color:var(--ke-dark-text)}
.ke-sr-prios select{background:rgb(var(--ke-fg-rgb) / .05);color:var(--ke-ink-strong);border:1px solid rgb(var(--ke-fg-rgb) / .18);border-radius:8px;padding:6px 8px;font:inherit;font-size:13px}
.ke-sr-table{width:100%;border-collapse:collapse;font-size:14px;color:var(--ke-dark-text)}
.ke-sr-table th,.ke-sr-table td{text-align:left;padding:8px 6px;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .08);vertical-align:top}
.ke-sr-table td{font-variant-numeric:tabular-nums;white-space:nowrap}
.ke-sr-table thead th{font-size:12px;color:var(--ke-dark-text-muted);font-weight:600}
.ke-sr-table tbody th small{display:block;font-weight:400;color:var(--ke-dark-text-muted);font-size:12px}
.ke-sr-table tr[data-fits=no] td:last-child{color:var(--ke-danger-text);font-weight:700}
.ke-sr-table tr[data-fits=tight] td:last-child{color:var(--ke-warn-text);font-weight:700}
.ke-sr-table tr[data-fits=yes] td:last-child{color:var(--ke-accent-text);font-weight:700}
.ke-sr-blocked{display:block;white-space:normal;font-weight:500;color:var(--ke-danger-text);font-size:12px;max-width:180px}
.ke-sr-saved{margin:0;padding:12px 14px;border-radius:12px;background:rgba(120,170,255,.08);border:1px dashed rgba(150,190,255,.55);color:var(--ke-dark-text);font-size:14px;line-height:1.55}
.ke-sr-packlist{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:6px;font-size:14px;color:var(--ke-dark-text-muted)}
.ke-sr-packlist li{display:flex;gap:6px;align-items:center}
.ke-sr-packlist li[data-on=true]{color:var(--ke-dark-text)}
.ke-sr-packlist li[data-on=true] svg{color:var(--ke-accent-text)}
.ke-sr-btn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:10px 18px;border-radius:999px;border:0;background:var(--ke-green-400);color:#0d1714;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.ke-sr-btn--ghost{background:transparent;color:var(--ke-dark-text);border:1px solid rgb(var(--ke-fg-rgb) / .22)}
.ke-sr-btn:disabled{opacity:.6;cursor:default}
.ke-storm-mode .ke-sr-btn{background:#ffe08a;color:#000}
.ke-storm-mode .ke-sr-btn--ghost{background:#000;color:#fff;border:2px solid #fff}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media (max-width:560px){.ke-sr-row{grid-template-columns:minmax(0,1fr) 64px 56px 44px 32px}.ke-sr-row--head span:first-child{visibility:visible}}
`

/** Storm mode (audit §18.4) — kept here, not in the client component, so the server page gets the text. */
export const STORM_MODE_CSS = `
.ke-sm-bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.ke-sm-toggle{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:10px 18px;border-radius:999px;border:1px solid rgba(255,200,87,.5);background:rgba(255,200,87,.1);color:var(--ke-amber-text);font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.ke-sm-hint{font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-sm-panel{display:grid;gap:14px;padding:20px;border-radius:16px;border:3px solid #ffe08a;background:#000;margin-top:14px}
.ke-sm-panel h2{margin:0;color:var(--ke-ink-strong);font-size:24px}
.ke-sm-links{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.ke-sm-links a,.ke-sm-saved a{color:var(--ke-amber-text);font-size:18px;font-weight:700}
.ke-sm-call{display:flex;gap:12px;flex-wrap:wrap}
.ke-sm-call a{display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:12px 20px;border-radius:12px;background:#ffe08a;color:#000;font-weight:800;font-size:19px;text-decoration:none}
.ke-sm-saved{margin:0;color:var(--ke-ink-strong);font-size:17px}
.ke-sm-note{margin:0;color:#ddd;font-size:15px}
.ke-storm-mode{--ke-dark-text:#fff;--ke-dark-text-muted:#e6e6e6;font-size:18px}
.ke-storm-mode *,.ke-storm-mode *::before,.ke-storm-mode *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
.ke-storm-mode section,.ke-storm-mode .ke-sr-result,.ke-storm-mode .ke-sr-plan,.ke-storm-mode .ke-sr-safety{background:#000!important;border-color:#fff!important;box-shadow:none!important;backdrop-filter:none!important}
.ke-storm-mode p,.ke-storm-mode li,.ke-storm-mode small,.ke-storm-mode label,.ke-storm-mode span{color:var(--ke-ink-strong)}
.ke-storm-mode a,.ke-storm-mode .ke-sr-link{color:var(--ke-amber-text)!important;text-decoration:underline}
.ke-storm-mode button,.ke-storm-mode select,.ke-storm-mode input:not([type=checkbox]):not([type=radio]){min-height:48px;font-size:17px}
.ke-storm-mode input[type=checkbox],.ke-storm-mode input[type=radio]{width:22px;height:22px}
.ke-storm-mode .ke-sr-mini{min-height:40px}
.ke-storm-mode .ke-sr-chips button{min-height:48px;font-size:17px;border-color:#fff}
.ke-storm-mode .ke-sr-chips button[aria-checked=true]{background:#ffe08a;color:#000;border-color:#ffe08a}
.ke-storm-mode .ke-sm-call a{color:#000!important;text-decoration:none}
.ke-storm-mode .ke-sm-links a{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
*:has(> main .ke-storm-mode){background:#000!important}
.ke-storm-mode .ke-sr-order-first{order:-1}
.ke-storm-mode .ke-sr-heavy{display:none!important}
`
