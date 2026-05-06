const express = require('express');
const app = express();
try {
  app.get('*splat', (req, res) => res.send('ok'));
  console.log('string *splat works');
} catch(e) {
  console.log('*splat failed:', e.message);
}
try {
  app.get('/(.*)', (req, res) => res.send('ok'));
  console.log('string /(.*) works');
} catch(e) {
  console.log('/(.*) failed:', e.message);
}
try {
  app.get(/(.*)/, (req, res) => res.send('ok'));
  console.log('regex /(.*)/ works');
} catch(e) {
  console.log('regex /(.*)/ failed:', e.message);
}
