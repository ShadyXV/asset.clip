import { fileURLToPath } from 'url';
import fs from 'fs/promises';

async function test() {
   const Blob = (await import('buffer')).Blob;
   const blob = new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' });
   const fd = new FormData(); 
   fd.append('image', blob, 'test.png');
   const r = await fetch('http://localhost:3000/api/upload', { method: 'POST', body: fd });
   const text = await r.text();
   console.log('STATUS:', r.status);
   console.log('BODY:', text);
}
test();
