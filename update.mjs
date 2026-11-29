// Validate an administrator's student export before it enters the public repository.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {validatePublic} from './docs/public-schema.js';
const [input,...extra]=process.argv.slice(2);
if(!input||extra.length)throw Error('Usage: node update.mjs /path/to/student-export/timetable.json');
const data=validatePublic(JSON.parse(await readFile(input,'utf8')));
const draft=new URL('./docs/.timetable-next',import.meta.url);
await writeFile(draft,JSON.stringify(data)+'\n',{flag:'wx'});
await rename(draft,new URL('./docs/timetable.json',import.meta.url));
console.log('Prepared edition '+data.edition+'. Review the local Git diff before publishing.');
