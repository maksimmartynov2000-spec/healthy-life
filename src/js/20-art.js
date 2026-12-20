// Рисунки: линейные значки интерфейса и персонаж — лунный зайчик (свой, не из чужих приложений).
const ICONS = {
  today: '<circle cx="12" cy="12" r="8.2"/><path class="d" d="M12 3.8a8.200 8.200 0 0 0 0 16.400z"/>',
  calendar: '<rect x="3.500" y="5" width="17" height="15" rx="4"/><path d="M3.500 10h17M8 3v4M16 3v4"/><circle class="d" cx="8.300" cy="14.300" r="1.100"/><circle class="d" cx="12" cy="14.300" r="1.100"/><circle class="d" cx="15.700" cy="14.300" r="1.100"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.800v2.400M12 18.800v2.400M21.200 12h-2.400M5.200 12H2.800M18.500 5.500l-1.700 1.700M7.200 16.800l-1.700 1.700M18.500 18.500l-1.700-1.700M7.200 7.200 5.500 5.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  food: '<path d="M7 3v7a2.500 2.500 0 0 0 5 0V3M9.500 3v18M17 3c-2 1.500-3 4-3 7 0 1.700 1.300 2.500 3 2.500V21"/>',
  sport: '<path d="M4 9.500v5M7 7v10M17 7v10M20 9.500v5M7 12h10"/>',
  moon: '<path class="f" d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>',
  note: '<path d="M5 5h14M5 10h14M5 15h9"/>',
  pencil: '<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8 18.500z"/><path d="M14.500 6l3.500 3.500"/>',
  trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9L17.500 7M10 11v5M14 11v5"/>',
  save: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>',
  open: '<path d="M12 15V4M7.500 8.500 12 4l4.500 4.500M5 19.500h14"/>',
  spark: '<path class="f" d="M12 3.500l1.900 5.600 5.600 1.900-5.600 1.900L12 18.500l-1.900-5.600L4.500 11l5.600-1.900z"/>',
  tag: '<path class="f" d="M3.500 12.200V5a1.500 1.500 0 0 1 1.500-1.500h7.200l8 8a1.500 1.500 0 0 1 0 2.100l-6.600 6.600a1.500 1.500 0 0 1-2.100 0z"/><circle class="d" cx="8" cy="8" r="1.400"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500"/><circle class="d" cx="12" cy="7.800" r="1.100"/>',
  heart: '<path class="f" d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z"/>',
  cloud: '<path d="M7.300 18.500a4.300 4.300 0 0 1-.700-8.550 5.500 5.500 0 0 1 10.650 1.100 3.750 3.750 0 0 1-.250 7.450z"/>',
  dots: '<circle class="d" cx="5.500" cy="12" r="1.600"/><circle class="d" cx="12" cy="12" r="1.600"/><circle class="d" cx="18.500" cy="12" r="1.600"/>',
};
const icon = (name, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';

// Сила фактора: три столбика, закрашено n.
const barsSvg = (n) => '<svg class="bars" viewBox="0 0 20 16" aria-hidden="true">'
  + [0, 1, 2].map((i) => '<rect x="' + (2 + i * 6) + '" y="' + (10 - i * 4) + '" width="4" height="' + (5 + i * 4) + '" rx="1.500"' + (i < n ? ' class="on"' : '') + '/>').join('') + '</svg>';

// ---------- персонаж ----------
// Настроение задаётся классом у svg: idle, happy, love, sleep, cheer. Двигаются только transform и opacity.
let BUNNY_N = 0;
function bunnySvg(mood, cls) {
  const u = 'bn' + (++BUNNY_N); // свои номера градиентов: на странице бывает несколько зайчиков
  const heart = 'M0 3.200C-2.600 .600-5-1-5-3.300A2.600 2.600 0 0 1 0-4.300 2.600 2.600 0 0 1 5-3.300C5-1 2.600 .600 0 3.200z';
  const star = 'M0-5.500 1.500-1.500 5.500 0 1.500 1.500 0 5.500-1.500 1.500-5.500 0-1.500-1.500z';
  return '<svg class="bunny ' + (mood || 'idle') + (cls ? ' ' + cls : '') + '" viewBox="0 0 120 132" aria-hidden="true">'
    + '<defs>'
    + '<radialGradient id="' + u + 'b" cx=".42" cy=".3" r=".85"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#F6EEFF"/><stop offset="1" stop-color="#D6C6F7"/></radialGradient>'
    + '<linearGradient id="' + u + 'e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC6DC"/><stop offset="1" stop-color="#F59DC0"/></linearGradient>'
    + '</defs>'
    + '<ellipse class="b-sh" cx="60" cy="125" rx="29" ry="4.500"/>'
    + '<g class="b-all">'
    + '<g class="b-ear b-earL"><path fill="url(#' + u + 'b)" d="M49 56C37 40 31 16 39 8c7-6 15 12 19 44z"/><path fill="url(#' + u + 'e)" d="M48 48C41 36 37 21 41 15c4-3 9 10 12 30z"/></g>'
    + '<g class="b-ear b-earR"><path fill="url(#' + u + 'b)" d="M71 56c12-16 18-40 10-48-7-6-15 12-19 44z"/><path fill="url(#' + u + 'e)" d="M72 48c7-12 11-27 7-33-4-3-9 10-12 30z"/></g>'
    + '<g class="b-body">'
    + '<ellipse class="b-foot" cx="45" cy="120" rx="11.500" ry="6" fill="#E9DDFB"/><ellipse class="b-foot" cx="75" cy="120" rx="11.500" ry="6" fill="#E9DDFB"/>'
    + '<path fill="url(#' + u + 'b)" d="M60 46c23 0 39 17 39 39 0 23-16 37-39 37S21 108 21 85c0-22 16-39 39-39z"/>'
    + '<ellipse class="b-arm b-armL" cx="27.500" cy="94" rx="6.500" ry="10" fill="#F1E8FF"/><ellipse class="b-arm b-armR" cx="92.500" cy="94" rx="6.500" ry="10" fill="#F1E8FF"/>'
    + '<ellipse cx="60" cy="103" rx="17" ry="13" fill="#FFFFFF" opacity=".75"/>'
    + '<g class="b-face">'
    + '<ellipse class="b-cheek" cx="39.500" cy="88.500" rx="6.500" ry="4.500" fill="#FFA9C8"/><ellipse class="b-cheek" cx="80.500" cy="88.500" rx="6.500" ry="4.500" fill="#FFA9C8"/>'
    + '<g class="b-eyes"><ellipse cx="47" cy="79" rx="4.200" ry="5.200" fill="#2B2147"/><ellipse cx="73" cy="79" rx="4.200" ry="5.200" fill="#2B2147"/><circle cx="48.500" cy="77" r="1.500" fill="#fff"/><circle cx="74.500" cy="77" r="1.500" fill="#fff"/></g>'
    + '<g class="b-eyes-joy" fill="none" stroke="#2B2147" stroke-width="2.600" stroke-linecap="round"><path d="M42.500 81q4.500-6 9 0"/><path d="M68.500 81q4.500-6 9 0"/></g>'
    + '<g class="b-eyes-shut" fill="none" stroke="#2B2147" stroke-width="2.400" stroke-linecap="round"><path d="M42.500 79q4.500 4 9 0"/><path d="M68.500 79q4.500 4 9 0"/></g>'
    + '<path d="M57.200 85.500h5.600l-2.800 3z" fill="#F08CB2" stroke="#F08CB2" stroke-width="1.200" stroke-linejoin="round"/>'
    + '<path class="b-mouth" d="M54.500 91q2.750 3 5.500 0 2.750 3 5.500 0" fill="none" stroke="#2B2147" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path class="b-mouth-open" d="M54.500 90.500h11c0 4.500-2.400 7-5.500 7s-5.500-2.500-5.500-7z" fill="#7A3B63"/>'
    + '</g></g></g>'
    + '<g class="b-hearts" fill="#FF9EC4"><g transform="translate(98 48)"><path class="b-h1" d="' + heart + '"/></g><g transform="translate(22 42) scale(.75)"><path class="b-h2" d="' + heart + '"/></g><g transform="translate(104 74) scale(.6)"><path class="b-h3" d="' + heart + '"/></g></g>'
    + '<g class="b-stars" fill="#FFE08A"><g transform="translate(102 40)"><path class="b-s1" d="' + star + '"/></g><g transform="translate(16 50) scale(.8)"><path class="b-s2" d="' + star + '"/></g><g transform="translate(108 80) scale(.6)"><path class="b-s3" d="' + star + '"/></g><g transform="translate(12 84) scale(.55)"><path class="b-s4" d="' + star + '"/></g></g>'
    + '<g class="b-zzz" fill="#CDBDFB" font-family="-apple-system, system-ui, sans-serif" font-weight="800"><text class="b-z1" x="93" y="58" font-size="11">z</text><text class="b-z2" x="101" y="46" font-size="14">z</text><text class="b-z3" x="110" y="32" font-size="17">Z</text></g>'
    + '</svg>';
}
