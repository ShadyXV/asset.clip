const formData = new FormData();
const blob = new Blob(['helloworld'], { type: 'text/plain' });
formData.append('image', blob, 'test.txt');

fetch('http://localhost:3000/api/upload', {
  method: 'POST',
  body: formData
}).then(res => res.text()).then(txt => console.log('STATUS:', txt.substring(0, 50))).catch(e => console.error(e));
