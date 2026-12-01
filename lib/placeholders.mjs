import path from 'node:path';
import sharp from 'sharp';
import { VIDEO_HEIGHT, VIDEO_WIDTH } from './constants.mjs';
import { ensureProjectDirs, findSceneMedia, readScript } from './projects.mjs';

/**
 * Draws a pure minimalist hand-drawn thick black marker stick-figure illustration
 * on a clean white 9:16 canvas — strictly NO captions or narration text baked in.
 */
function buildStickFigureSvg(scene) {
  const idx = (scene.scene_number - 1) % 7;

  let poseSvg = '';
  if (idx === 0) {
    // Straining / overwhelmed against giant block
    poseSvg = `
      <rect x="590" y="540" width="320" height="520" rx="22" fill="#fff" stroke="#111" stroke-width="18"/>
      <line x1="640" y1="640" x2="860" y2="640" stroke="#111" stroke-width="14" stroke-linecap="round"/>
      <line x1="640" y1="710" x2="810" y2="710" stroke="#111" stroke-width="14" stroke-linecap="round"/>
      <line x1="640" y1="780" x2="840" y2="780" stroke="#111" stroke-width="14" stroke-linecap="round"/>
      <circle cx="330" cy="700" r="88" fill="#fff" stroke="#111" stroke-width="18"/>
      <circle cx="304" cy="688" r="10" fill="#111"/>
      <circle cx="358" cy="688" r="10" fill="#111"/>
      <ellipse cx="332" cy="740" rx="18" ry="24" fill="none" stroke="#111" stroke-width="11"/>
      <path d="M330 788 L305 1000 M305 1000 L220 1220 M305 1000 L410 1220 M322 855 L585 810 M322 855 L585 885" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M195 615 Q172 652 200 664 Q224 652 195 615 Z" fill="#111"/>
      <path d="M435 565 L455 505 M475 595 L520 555" stroke="#111" stroke-width="12" stroke-linecap="round"/>
    `;
  } else if (idx === 1) {
    // Slumped at desk with phone & spinning clock
    poseSvg = `
      <circle cx="770" cy="490" r="105" fill="#fff" stroke="#111" stroke-width="16"/>
      <path d="M770 490 L770 425 M770 490 L828 522" stroke="#111" stroke-width="14" stroke-linecap="round"/>
      <path d="M635 455 Q620 400 665 370 M905 455 Q920 400 875 370" fill="none" stroke="#111" stroke-width="10" stroke-linecap="round"/>
      <circle cx="400" cy="720" r="88" fill="#fff" stroke="#111" stroke-width="18"/>
      <line x1="370" y1="704" x2="400" y2="714" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <line x1="432" y1="714" x2="462" y2="704" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <path d="M382 762 Q415 745 448 762" fill="none" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <path d="M400 808 Q360 940 365 1045 L285 1220 M365 1045 L465 1220 M382 885 L540 935" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="545" y="865" width="76" height="124" rx="12" fill="#fff" stroke="#111" stroke-width="14"/>
    `;
  } else if (idx === 2) {
    // Lightbulb realization
    poseSvg = `
      <circle cx="540" cy="400" r="78" fill="#fff" stroke="#111" stroke-width="16"/>
      <path d="M506 472 L574 472 M514 502 L566 502" stroke="#111" stroke-width="14" stroke-linecap="round"/>
      <path d="M540 280 L540 225 M415 340 L375 305 M665 340 L705 305 M385 435 L335 440 M695 435 L745 440" stroke="#111" stroke-width="14" stroke-linecap="round"/>
      <circle cx="540" cy="705" r="88" fill="#fff" stroke="#111" stroke-width="18"/>
      <circle cx="512" cy="688" r="11" fill="#111"/>
      <circle cx="568" cy="688" r="11" fill="#111"/>
      <path d="M506 742 Q540 780 574 742" fill="none" stroke="#111" stroke-width="12" stroke-linecap="round"/>
      <path d="M540 793 L540 1020 L455 1220 M540 1020 L625 1220 M540 865 L395 750 M540 865 L685 750" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  } else if (idx === 3) {
    // Shrinking giant block into tiny pebble with magnifying glass
    poseSvg = `
      <rect x="640" y="450" width="270" height="330" rx="18" fill="#fff" stroke="#111" stroke-width="14" stroke-dasharray="22 14"/>
      <circle cx="775" cy="1110" r="46" fill="#fff" stroke="#111" stroke-width="16"/>
      <path d="M775 820 L775 1015 M745 980 L775 1020 L805 980" fill="none" stroke="#111" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="315" cy="705" r="88" fill="#fff" stroke="#111" stroke-width="18"/>
      <circle cx="292" cy="692" r="10" fill="#111"/>
      <circle cx="346" cy="692" r="10" fill="#111"/>
      <path d="M292 742 Q322 770 356 738" fill="none" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <path d="M315 793 L315 1020 L235 1220 M315 1020 L395 1220 M315 865 L205 960 M315 865 L505 795" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="555" cy="765" r="56" fill="#fff" stroke="#111" stroke-width="14"/>
    `;
  } else if (idx === 4) {
    // Happy reading / first tiny step
    poseSvg = `
      <rect x="520" y="1100" width="240" height="100" rx="14" fill="#fff" stroke="#111" stroke-width="16"/>
      <circle cx="425" cy="675" r="88" fill="#fff" stroke="#111" stroke-width="18"/>
      <circle cx="404" cy="662" r="10" fill="#111"/>
      <circle cx="456" cy="662" r="10" fill="#111"/>
      <path d="M400 712 Q430 744 464 712" fill="none" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <path d="M425 763 L415 990 L320 1220 M415 990 L580 1100 M420 835 L305 910 M420 835 L555 865" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M200 830 L265 830 M175 895 L255 895" stroke="#111" stroke-width="12" stroke-linecap="round"/>
    `;
  } else if (idx === 5) {
    // Snowball momentum rolling effortlessly
    poseSvg = `
      <circle cx="765" cy="980" r="170" fill="#fff" stroke="#111" stroke-width="18"/>
      <path d="M680 935 Q745 890 815 945 M715 1035 Q780 1060 840 1015" fill="none" stroke="#111" stroke-width="12" stroke-linecap="round"/>
      <circle cx="375" cy="680" r="86" fill="#fff" stroke="#111" stroke-width="18"/>
      <circle cx="355" cy="668" r="10" fill="#111"/>
      <circle cx="406" cy="668" r="10" fill="#111"/>
      <path d="M356 716 Q385 748 418 716" fill="none" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <path d="M375 766 L418 975 L300 1200 M418 975 L530 1190 M398 840 L605 905 M398 840 L595 975" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M155 770 L250 770 M130 845 L240 845 M165 920 L255 920" stroke="#111" stroke-width="12" stroke-linecap="round"/>
    `;
  } else {
    // Triumphant celebration
    poseSvg = `
      <circle cx="540" cy="665" r="90" fill="#fff" stroke="#111" stroke-width="18"/>
      <circle cx="510" cy="650" r="11" fill="#111"/>
      <circle cx="570" cy="650" r="11" fill="#111"/>
      <path d="M502 700 Q540 750 578 700" fill="none" stroke="#111" stroke-width="13" stroke-linecap="round"/>
      <path d="M540 755 L540 1005 L455 1220 M540 1005 L625 1220 M540 845 L345 660 M540 845 L735 660" fill="none" stroke="#111" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M285 520 L320 555 M320 520 L285 555 M780 510 L815 545 M815 510 L780 545 M540 415 L540 470 M512 442 L568 442" stroke="#111" stroke-width="12" stroke-linecap="round"/>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${VIDEO_WIDTH}" height="${VIDEO_HEIGHT}" viewBox="0 0 ${VIDEO_WIDTH} ${VIDEO_HEIGHT}">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  <line x1="120" y1="1225" x2="960" y2="1225" stroke="#111" stroke-width="14" stroke-linecap="round"/>
  ${poseSvg}
</svg>`;
}

/**
 * Generates clean stick-figure PNG illustrations (with zero captions/text inside the image)
 * for all scenes or missing scenes.
 * @param {string} projectName
 * @param {{ overwrite?: boolean }} [options]
 */
export async function generatePlaceholderImages(projectName, options = {}) {
  const paths = await ensureProjectDirs(projectName);
  const script = await readScript(projectName);
  const overwrite = Boolean(options.overwrite);
  const generated = [];

  for (const scene of script.scenes) {
    const outPath = path.join(paths.imagesDir, `scene_${scene.scene_number}.png`);
    const existing = await findSceneMedia(paths.imagesDir, scene.scene_number);
    if (existing && (!overwrite || existing.mediaType === 'video')) {
      continue;
    }

    const svg = buildStickFigureSvg(scene);
    await sharp(Buffer.from(svg)).png().toFile(outPath);
    generated.push(`scene_${scene.scene_number}.png`);
  }

  return generated;
}
