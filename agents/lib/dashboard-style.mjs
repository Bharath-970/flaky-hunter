// The look of the dashboard: paper by day, ink by night, one lamp-yellow accent for merged fixes.
export const STYLE = `
:root{color-scheme:light dark;--bg:#f6f4ee;--panel:#fffdf8;--ink:#1d2230;--soft:#5b6172;--rule:#d9d5c8;--ok:#8fa39a;--red:#c2412d;--lamp:#b87a00;--add:#e3efe2;--del:#f8e1db;--addink:#1e5a30;--delink:#8e2a1a}
@media (prefers-color-scheme:dark){:root{--bg:#10141f;--panel:#181d2b;--ink:#ece9e0;--soft:#a3a9ba;--rule:#2d3446;--ok:#56697a;--red:#f0745c;--lamp:#f2b63c;--add:#17301f;--del:#3b1d19;--addink:#a6dcb3;--delink:#f5b3a5}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 ui-sans-serif,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
main{max-width:62rem;margin:0 auto;padding:clamp(1.25rem,4vw,3.5rem) clamp(1rem,4vw,2rem) 4rem}
a{color:inherit;text-decoration-color:var(--lamp);text-underline-offset:.2em}
a:focus-visible,summary:focus-visible{outline:3px solid var(--lamp);outline-offset:3px;border-radius:3px}
h1{font-size:clamp(2.2rem,6.2vw,4.1rem);line-height:1.04;letter-spacing:-.03em;margin:.35em 0 .3em;text-wrap:balance}
h2{font-size:1.35rem;letter-spacing:-.01em;margin:0 0 1rem}
h3{font-size:1.1rem;margin:0 0 .75rem}
h4{font-size:.95rem;margin:0 0 .5rem;color:var(--soft);font-weight:600}
p{margin:0 0 .75rem;max-width:44rem}
section{margin-top:3.25rem}
code,pre,.when,.spent,.axis{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
code{font-size:.9em}
.brand{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem;justify-content:space-between;max-width:none;color:var(--soft)}
.brand a{color:var(--ink);font-weight:700;text-decoration:none}
.lede{font-size:1.15rem;color:var(--soft)}
.lede b{color:var(--ink)}
blockquote{margin:1.75rem 0 0;padding:1.1rem 1.4rem;background:var(--panel);border:1px solid var(--rule);border-radius:6px}
blockquote p{font-family:ui-serif,"New York",Charter,Georgia,serif;font-size:1.25rem;line-height:1.5;margin:0 0 .5rem}
cite{color:var(--soft);font-size:.88rem;font-style:normal}
.strip{position:relative;height:7.5rem;border-bottom:2px solid var(--ink)}
.strip i{position:absolute;bottom:0;width:max(2px,.32%);background:var(--ok)}
.strip i.red{background:var(--red)}
.strip .stop{position:absolute;top:0;bottom:0;border-left:2px dashed var(--ink)}
.marks{position:relative;height:1.75rem}
.merge{position:absolute;top:.45rem;width:.85rem;height:.85rem;margin-left:-.42rem;background:var(--lamp);border:2px solid var(--bg);transform:rotate(45deg)}
.axis{display:flex;justify-content:space-between;max-width:none;font-size:.85rem;color:var(--soft)}
.key{display:flex;flex-wrap:wrap;gap:.35rem 1.4rem;font-size:.9rem;color:var(--soft);max-width:none}
.k::before{content:"";display:inline-block;width:.7rem;height:.7rem;margin-right:.45rem;background:var(--ok)}
.k.red::before{background:var(--red)}
.k.mend::before{background:var(--lamp);transform:rotate(45deg)}
.k.halt::before{background:none;border-left:2px dashed var(--ink);width:.35rem}
.refusal{background:var(--panel);border:1px solid var(--rule);border-radius:6px;padding:1.4rem;margin-bottom:1rem}
.versus,.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr));gap:1.5rem}
.versus>*,.pair>*{min-width:0}
.diff{margin:0 0 .9rem;padding:.8rem 0;overflow-x:auto;font-size:.82rem;line-height:1.5;background:var(--bg);border:1px solid var(--rule);border-radius:4px}
.diff span{display:block;width:max-content;min-width:100%;padding:0 .9rem;white-space:pre}
.diff .add{background:var(--add);color:var(--addink)}
.diff .del{background:var(--del);color:var(--delink)}
.diff .hunk{color:var(--soft)}
.fix{border-top:1px solid var(--rule)}
.fix:last-of-type{border-bottom:1px solid var(--rule)}
.fix:target{background:var(--panel)}
summary{display:grid;grid-template-columns:4rem 1fr auto;gap:1rem;align-items:baseline;padding:.95rem .25rem;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary:hover b{text-decoration:underline;text-decoration-color:var(--lamp);text-underline-offset:.2em}
.when,.spent{font-size:.88rem;color:var(--soft)}
.what b,.what span{display:block}
.what span{color:var(--soft);font-size:.95rem}
.all>summary,.answer>summary{display:block;font-weight:600;text-decoration:underline;text-decoration-color:var(--lamp);text-underline-offset:.2em}
.fix[open]{padding-bottom:1.25rem}
.proof{list-style:none;padding:0;margin:0 0 1rem;display:flex;flex-wrap:wrap;gap:.4rem 1.5rem}
.proof li::before{content:"\\2713";color:var(--lamp);font-weight:700;margin-right:.45rem}
.links{display:flex;flex-wrap:wrap;gap:.35rem 1.4rem;max-width:none}
.pair ul{margin:0;padding-left:1.1rem}
.pair li{margin-bottom:.5rem}
.quiet,footer{color:var(--soft)}
footer{margin-top:3.5rem;padding-top:1.25rem;border-top:2px solid var(--ink);font-size:.95rem}
@media (max-width:34rem){summary{grid-template-columns:3.4rem 1fr}.spent{grid-column:2}}
@media print{.fix{break-inside:avoid}}
`;
