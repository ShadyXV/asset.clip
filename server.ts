import express from 'express';
import { createServer as createViteServer } from 'vite';
import multer from 'multer';
import sharp from 'sharp';
import archiver from 'archiver';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fsPromises from 'fs/promises';
import { createWriteStream } from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadDir = path.join(__dirname, 'uploads');
const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const sessionId = req.query.sessionId || 'nosession';
    cb(null, `${sessionId}_upload_${uuidv4().substring(0, 8)}.jpeg`);
  }
});
const upload = multer({ storage });

async function ensureDir(dir: string) {
  try {
    await fsPromises.mkdir(dir, { recursive: true });
  } catch (e) {
    // Ignore error
  }
}

async function startServer() {
  await ensureDir(uploadDir);

  const app = express();
  const PORT = 3000;

  app.use((req, res, next) => {
    console.log(`[REQUEST] ${req.method} ${req.url}`);
    next();
  });
  app.use(express.json());

  app.all('/api/upload', (req, res, next) => {
    console.log(`[UPLOAD ENDPOINT] Method: ${req.method}`);
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method Not Allowed' });
    }
    next();
  });

  // GET /api/uploads
  app.get('/api/uploads', async (req, res) => {
    const sessionId = req.query.sessionId as string;
    if (!sessionId) return res.json([]);
    try {
      const allFiles = await fsPromises.readdir(uploadDir);
      const files = allFiles.filter(f => f.startsWith(`${sessionId}_`));
      const fileData = await Promise.all(
        files.map(async (file) => {
          const stats = await fsPromises.stat(path.join(uploadDir, file));
          return {
            id: file,
            size: stats.size,
            date: stats.mtimeMs,
          };
        })
      );
      // Sort by date descending
      fileData.sort((a, b) => b.date - a.date);
      res.json(fileData);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to list uploads.' });
    }
  });

  // DELETE /api/uploads
  app.delete('/api/uploads', async (req, res) => {
    const sessionId = req.query.sessionId as string;
    if (!sessionId) return res.json({ success: true });
    try {
      const allFiles = await fsPromises.readdir(uploadDir);
      const files = allFiles.filter(f => f.startsWith(`${sessionId}_`));
      await Promise.all(
        files.map(file => fsPromises.unlink(path.join(uploadDir, file)))
      );
      res.json({ success: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to clear uploads.' });
    }
  });

  // DELETE /api/uploads/:id
  app.delete('/api/uploads/:id', async (req, res) => {
    try {
      const id = req.params.id;
      await fsPromises.unlink(path.join(uploadDir, id));
      res.json({ success: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to delete upload.' });
    }
  });

  // POST /api/upload
  app.post('/api/upload', (req, res) => {
    upload.single('image')(req, res, async (err) => {
      if (err) {
        console.error('Multer upload error:', err);
        return res.status(400).json({ error: 'File upload error: ' + err.message });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No files were uploaded.' });
      }
      try {
        const metadata = await sharp(req.file.path).metadata();
        const id = path.basename(req.file.path);
        res.json({
          id,
          filename: req.file.originalname,
          width: metadata.width,
          height: metadata.height,
          previewUrl: `/api/image/${id}`
        });
      } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to process image metadata.' });
      }
    });
  });

  // GET /api/image/:id
  app.get('/api/image/:id', async (req, res) => {
    const id = req.params.id;
    const filePath = path.join(uploadDir, id);
    res.sendFile(filePath);
  });

  // POST /api/preview-crop
  app.post('/api/preview-crop', async (req, res) => {
    const { imageId, crop } = req.body;
    if (!imageId || !crop) {
      return res.status(400).json({ error: 'Missing imageId or crop parameters' });
    }

    try {
      const filePath = path.join(uploadDir, imageId);
      const metadata = await sharp(filePath).metadata();
      const imgW = metadata.width || 1;
      const imgH = metadata.height || 1;

      let left = Math.max(0, Math.round(crop.source.x));
      let top = Math.max(0, Math.round(crop.source.y));
      // limit width and height so they don't exceed image bounds
      let width = Math.min(imgW - left, Math.round(crop.source.width));
      let height = Math.min(imgH - top, Math.round(crop.source.height));

      // if width or height is 0 or negative after clamping, return error
      if (width <= 0 || height <= 0) {
        return res.status(400).json({ error: 'Crop area is outside image bounds' });
      }

      const parsedBackground = crop.output.background === 'transparent' ? { r: 0, g: 0, b: 0, alpha: 0 } 
                             : crop.output.background === 'source' ? { r: 0, g: 0, b: 0, alpha: 0 } // handeled later
                             : crop.output.background; // assuming hex string

      let extracted = sharp(filePath)
        .extract({ left, top, width, height });

      let buffer: Buffer;
      const format = crop.output.format || 'png';

      if (crop.output.fit === 'cover') {
        buffer = await extracted
          .resize({
            width: crop.output.width,
            height: crop.output.height,
            fit: 'cover',
            position: 'center'
          })
          .toFormat(format)
          .toBuffer();
      } else {
        buffer = await extracted
          .resize({
            width: crop.output.width,
            height: crop.output.height,
            fit: 'contain',
            background: parsedBackground
          })
          .toFormat(format)
          .toBuffer();
      }

      res.set('Content-Type', `image/${format}`);
      res.send(buffer);
    } catch (e) {
      console.error('Preview error:', e);
      res.status(500).json({ error: 'Failed to generate preview' });
    }
  });

  // POST /api/export
  app.post('/api/export', async (req, res) => {
    const { imageId, crops } = req.body;
    if (!imageId || !crops || !Array.isArray(crops)) {
      return res.status(400).json({ error: 'Invalid payload' });
    }
    const sessionId = req.query.sessionId as string || 'nosession';

    try {
      const filePath = path.join(uploadDir, imageId);
      const exportId = `${sessionId}_export_${Date.now()}.zip`;
      const exportPath = path.join(uploadDir, exportId);
      
      res.attachment('export.zip');
      const archive = archiver('zip', { zlib: { level: 9 } });

      archive.on('error', err => { throw err; });
      archive.pipe(res);
      archive.pipe(createWriteStream(exportPath));

      const manifest: any[] = [];
      const imageInstance = sharp(filePath);
      const metadata = await imageInstance.metadata();
      const imgW = metadata.width || 1;
      const imgH = metadata.height || 1;

      for (let i = 0; i < crops.length; i++) {
        const crop = crops[i];
        
        let left = Math.max(0, Math.round(crop.source.x));
        let top = Math.max(0, Math.round(crop.source.y));
        let width = Math.min(imgW - left, Math.round(crop.source.width));
        let height = Math.min(imgH - top, Math.round(crop.source.height));

        if (width <= 0 || height <= 0) {
           console.log(`Skipping invalid crop ${i}`);
           continue;
        }

        let extracted = sharp(filePath).extract({ left, top, width, height });

        const parsedBackground = crop.output.background === 'transparent' ? { r: 0, g: 0, b: 0, alpha: 0 } 
                               : crop.output.background === 'source' ? { r: 0, g: 0, b: 0, alpha: 0 } 
                               : crop.output.background;

        const format = crop.output.format || 'png';
        let buffer: Buffer;

        if (crop.output.fit === 'cover') {
          buffer = await extracted
            .resize({
              width: crop.output.width,
              height: crop.output.height,
              fit: 'cover',
              position: 'center'
            })
            .toFormat(format as any)
            .toBuffer();
        } else {
          buffer = await extracted
            .resize({
              width: crop.output.width,
              height: crop.output.height,
              fit: 'contain',
              background: parsedBackground
            })
            .toFormat(format as any)
            .toBuffer();
        }

        const ext = `.${format}`;
        const autoFilename = crop.filename ? (crop.filename.replace(/\.[a-z0-9]+$/i, ext)) : `crop_${i}${ext}`;
        const filename = crop.filename?.endsWith(ext) ? crop.filename : autoFilename;
        archive.append(buffer, { name: filename });
        manifest.push({ ...crop, filename });
      }

      archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });
      await archive.finalize();

    } catch (e) {
      console.error('Export error:', e);
      // Can't send json if headers already sent for file stream, but we might fail early
      if (!res.headersSent) {
        res.status(500).json({ error: 'Export failed' });
      }
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    // Important: Use * for v4 or *all for v5. The prompt says Express v4 is installed (package.json has "express": "^4.21.2")
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.post('*all', (req, res) => {
    res.status(404).json({ error: 'Cannot POST ' + req.url });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
