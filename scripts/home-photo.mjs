export const circuitPhotoLimit = 12;
const livePhotoLimit = 10;
const photoCdn = 'https://media.formula1.com/image/upload/';
const mobileFocus = {
  'qatar': 0.67, // Driver's helmet
  'abu dhabi': 0.51, // Car behind the tyre smoke
  'abu_dhabi': 0.51,
  'las vegas': 0.75, // Lead group of cars
  '2305972666': 0.58, // Gasly in the initial Las Vegas cover
  '2249216886': 0.64, // Qatar backup cover
};

function mobileHeroPhoto(image) {
  if (!image?.startsWith(photoCdn)) return '';
  const asset = image.match(/\/(v\d+\/[^?#]+)$/)?.[1];
  if (!asset) return '';
  const name = photoIdentity(image).split('/').at(-1).replace(/^photo:/, '');
  const x = mobileFocus[name];
  const crop = x ? `c_crop,g_xy_center,x_${x},y_0.5,ar_1:2,h_1.0/c_scale,w_780`
    : 'c_fill,g_auto:subject,w_780,h_1560';
  return `${photoCdn}${crop}/q_auto/${asset}`;
}

export function photoIdentity(image) {
  if (!image) return '';
  const path = image.match(/\/v\d+\/([^?#]+)/)?.[1] || image.split(/[?#]/, 1)[0];
  let asset;
  try { asset = decodeURIComponent(path); }
  catch { asset = path; }
  const name = asset.replace(/\.[^.]+$/, '').toLowerCase();
  const photoNumber = name.split('/').at(-1).match(/^(?:gettyimages[-_ ])?(\d{8,})$/)?.[1];
  return photoNumber ? 'photo:' + photoNumber : name;
}

function homePhotoScore({ image }) {
  if (/racehub|panorama|aerial/i.test(image)) return 3;
  return /trackside-images.*grand_prix/i.test(image) && !/practice|qualifying/i.test(image) ? 2 : 1;
}

export function circuitPhotoSelection(media, initialCover) {
  const pools = Object.entries(media).map(([round, { photos }]) =>
    [round, [...new Map(photos.filter(photo => photo.image).map(photo => [photoIdentity(photo.image), photo])).values()]]);
  const homePhotos = Object.fromEntries(pools.map(([round, photos]) => {
    const reserve = photos.length >= circuitPhotoLimit ? 2 : 1;
    return [round, [...photos].sort((a, b) => homePhotoScore(b) - homePhotoScore(a)).slice(0, reserve)
      .map(photo => ({ ...photo, mobileImage: mobileHeroPhoto(photo.image) }))];
  }));
  const reserved = new Set([photoIdentity(initialCover), ...Object.values(homePhotos).flat().map(photo => photoIdentity(photo.image))]);
  const galleries = Object.fromEntries(pools.map(([round, photos]) => {
    const distinct = photos.filter(photo => !reserved.has(photoIdentity(photo.image)));
    return [round, (distinct.length ? distinct : photos).slice(0, livePhotoLimit)];
  }));
  return { homePhotos, galleries };
}

// The winner, caption and hand-painted livery ship together. Do not change
// the name automatically while the previous driver's helmet is on display.
export function patchHeroMarkup(html) {
  const start = html.indexOf('<div class="hero-bg">');
  const end = html.indexOf('</section>', start);
  const controls = html.slice(start, end).match(/<div class="hero-actions">[\s\S]*?<\/div>/)?.[0];
  const next = html.slice(start, end).match(/<a class="round-card"[\s\S]*?<\/a>/)?.[0];
  if (start < 0 || end < 0 || !controls || !next) throw Error('Missing winner stage anchors');
  const lines = Array.from({length:15},(_,i)=>`<path pathLength="1" transform="translate(0 ${i*21})" d="M-100 210 C170 84 325 175 523 140 S862 -89 1167 85 S1405 423 1750 230"/>`).join('');
  return html.slice(0,start) + `<div class="driver-art" aria-hidden="true">
          <b>3</b>
          <svg viewBox="0 0 1600 900" preserveAspectRatio="none">
            <g>${lines}</g><g transform="rotate(180 800 450)">${lines}</g>
          </svg>
        </div>
        <div class="helmet-stage">
          <img width="1152" height="1152" src="./ver-abu-dhabi.webp" alt="维斯塔潘的阿布扎比站头盔" fetchpriority="high">
          <canvas width="768" height="768" tabindex="0" role="img" aria-label="维斯塔潘的头盔，左右拖动或按方向键旋转"></canvas>
        </div>
        <div class="hero-copy frame">
          <div class="eyebrow"><b>P1</b><span>2026</span><span>阿布扎比大奖赛</span></div>
          <h1 class="page-title" tabindex="-1">
            <span class="sr-only" id="heroName">发车线</span>
            <svg viewBox="0 0 650 238" role="img" aria-label="Max Verstappen">
              <text x="7" y="111" textLength="263" lengthAdjust="spacingAndGlyphs">MAX</text>
              <text x="2" y="225" textLength="631" lengthAdjust="spacingAndGlyphs">VERSTAPPEN</text>
            </svg>
          </h1>
          <p><span>马克斯·维斯塔潘</span><i></i><span>红牛车队</span></p>
          ${controls}
        </div>
        ${next}
        <div class="hero-reel">
          <span class="scroll-cue"><i></i><span>向下滚动</span></span>
          <span class="rotate-cue"><span aria-hidden="true">↔</span> <span>拖动旋转</span></span>
          <a class="hero-caption" id="heroCaption" href="https://www.formula1.com/en/racing/2026/united-arab-emirates" target="_blank" rel="noopener noreferrer">YAS MARINA <span>06.12.26</span> ↗</a>
        </div>
      ` + html.slice(end);
}

export function patchHeroPhoto(js) {
  const start = js.indexOf('  const initialHeroStamp=');
  const end = js.indexOf('  function activateMotion()', start);
  if (start < 0 || end < 0) throw new Error('Home integration point unavailable');
  return (js.slice(0,start) + js.slice(end))
    .replace(/^\s*(?:refreshFeaturedPhoto\(\)|syncHeroCaption\(\)|document\.addEventListener\("visibilitychange",refreshFeaturedPhoto\)|setInterval\(refreshFeaturedPhoto,heroRefreshInterval\));/gm, '')
    .replace(/  function revealHeroName\(\) \{[\s\S]*?(?=  function animateEntry)/, '')
    .replace(/        revealLine\(hero\.querySelector\("\.hero-mark"\),28\);\s*revealHeroName\(\);/,
      '        revealLine(hero.querySelector(".page-title"),65);');
}
