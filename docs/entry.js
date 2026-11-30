// Explicit library routes keep the original device's drafts and backups accessible.
const destination = 'https://nbis-timetable.github.io/';
const query = new URLSearchParams(location.search);
const legacy = query.has('library') || query.has('legacy');
const mongolian = (() => {
  try { return JSON.parse(localStorage.getItem('classframe.preferences') || '{}').lang === 'mn'; }
  catch { return false; }
})();
const t = (en, mn) => mongolian ? mn : en;
async function hasLocalWork() {
  const {count} = await import('./storage.js');
  const [versions, drafts] = await Promise.all([count('versions'), count('drafts')]);
  return versions > 0 || drafts > 0;
}
let keepLibrary = legacy;
if (!keepLibrary) {
  try { keepLibrary = await hasLocalWork(); }
  catch { keepLibrary = true; }
}
if (keepLibrary) {
  const banner = document.createElement('aside');
  banner.className = 'panel shell';
  const text = document.createElement('p');
  text.textContent = t('This browser keeps your original library. Finish any drafts, then download a Private backup for each saved timetable. At the new address, open My timetables and choose Import backup.', 'Таны анхны сан энэ хөтөчид хадгалагдсан. Нооргоо дуусгаад хадгалсан хуваарь бүрийн Хувийн нөөцийг татна уу. Шинэ хаягийн Миний хуваарь хэсгээс Нөөцөөс сэргээхийг сонгоно уу.');
  const link = document.createElement('a');
  link.href = destination + '?library';
  link.textContent = t('Open the new timetable site', 'Шинэ хуваарийн сайтыг нээх');
  banner.append(text, link);
  document.querySelector('main').before(banner);
  if (!query.has('mine') && !query.has('new')) history.replaceState(null,'','?library');
  await import('./generator.js');
} else {
  const target = new URL(destination);
  for (const key of ['new','mine','default']) if (query.has(key)) target.searchParams.set(key,'');
  location.replace(target.href);
}
