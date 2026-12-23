// Draws the app icon and saves the sizes phones ask for. Run from tests/: node ../scripts/icons.js
const fs = require("fs"), path = require("path");
const out = path.join(__dirname, "../icons");
const STAR = "M0 -90Q11 -11 90 0Q11 11 0 90Q-11 11 -90 0Q-11 -11 0 -90Z";
// scale: how big the card is. Android trims "maskable" icons to a circle, so that one leaves more room.
const svg = scale => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<radialGradient id="bg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#453a8a"/><stop offset=".55" stop-color="#1f1c3c"/><stop offset="1" stop-color="#11121d"/></radialGradient>
<linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f7bff"/><stop offset=".28" stop-color="#5ab0ff"/><stop offset=".5" stop-color="#4fd69c"/><stop offset=".72" stop-color="#ffe29a"/><stop offset="1" stop-color="#ff7aa8"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity=".75"/></linearGradient>
<clipPath id="card"><rect x="-114" y="-164" width="228" height="328" rx="30"/></clipPath>
</defs>
<rect width="512" height="512" fill="url(#bg)"/>
<g transform="translate(256 256) scale(${scale}) rotate(12)">
<rect x="-108" y="-150" width="228" height="328" rx="30" fill="#07070f" opacity=".5"/>
<g clip-path="url(#card)"><rect x="-114" y="-164" width="228" height="328" fill="url(#foil)"/>
<path d="M-114 40L114 -110V-46L-114 104Z" fill="#fff" opacity=".3"/><path d="M-114 128L114 -22V-2L-114 148Z" fill="#fff" opacity=".24"/></g>
<rect x="-110" y="-160" width="220" height="320" rx="27" fill="none" stroke="url(#edge)" stroke-width="8"/>
<path d="${STAR}" fill="#15142a"/>
</g></svg>
`;
const { chromium } = require(path.join(__dirname, "../tests/node_modules/@playwright/test"));
(async () => {
  fs.writeFileSync(path.join(out, "icon.svg"), svg(1.16));
  // just the card, for beside the name on the page
  fs.writeFileSync(path.join(out, "mark.svg"), svg(1).replace('viewBox="0 0 512 512"', 'viewBox="104 70 304 372"').replace(/<rect width="512".*\n/, "").replace(/<rect x="-108".*\n/, "").replace(/<radialGradient.*\n/, ""));
  const b = await chromium.launch(), p = await b.newPage();
  for (const [name, size, scale] of [["icon-180", 180, 1.16], ["icon-192", 192, 1.16], ["icon-512", 512, 1.16], ["maskable-512", 512, 0.98]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg(scale)}`);
    await p.screenshot({ path: path.join(out, name + ".png") });
  }
  await b.close();
})();
