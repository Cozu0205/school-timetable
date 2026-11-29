export const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export function schoolClock(date=new Date()) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ulaanbaatar',weekday:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
  return {day:weekdays.indexOf(parts.weekday), time:parts.hour+':'+parts.minute, minute:+parts.hour*60 + +parts.minute};
}
export const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
export function liveForDay(getDay, date=new Date()) {
  const clock=schoolClock(date), weekend=clock.day>4;
  const slots=weekend?[]:getDay(clock.day);
  const active=slots.filter(s=>minute(s.start)<=clock.minute && clock.minute<minute(s.end));
  const current=active.find(s=>s.type==='lunch') || active.find(s=>s.type==='lesson') || active.find(s=>s.type==='review');
  let next=null, nextDay=null, untilNext=null;
  for (let ahead=0; ahead<=7 && !next; ahead++) {
    const day=(clock.day+ahead)%7;
    if(day>4) continue;
    next=getDay(day).filter(s=>s.type==='lesson' && (ahead>0 || minute(s.start)>clock.minute)).sort((a,b)=>a.start.localeCompare(b.start))[0];
    if(next){nextDay=day;untilNext=ahead*1440+minute(next.start)-clock.minute;}
  }
  const hasLater=slots.some(s=>['lesson','lunch','review'].includes(s.type) && minute(s.start)>clock.minute);
  const type=weekend?'weekend':current?.type || (!hasLater?'end':clock.time<slots[0].start?'before':'break');
  const remaining=current?minute(current.end)-clock.minute:null;
  return {...clock,type,current,next,nextDay,untilNext,remaining};
}
