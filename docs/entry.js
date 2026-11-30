// Only the default viewer reads the shared feed. The generator writes to this browser.
const route = new URLSearchParams(location.search);
let personal = route.has('new') || route.has('library') || route.has('mine');
try {
  if (personal || route.has('default')) {
    localStorage.setItem('classframe.workspace', personal ? 'personal' : 'default');
  } else {
    personal = localStorage.getItem('classframe.workspace') === 'personal';
  }
} catch {
  // The shared timetable remains available when browser storage is disabled.
}
await import(personal ? './generator.js' : './school.js');
