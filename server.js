const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const {
  ROOT, MEDIA_DIR, FILES_DIR, resolveSafePath, listFiles
} = require('./services/fileService');
const { sendMedia } = require('./services/streamService');
const { prepareArchive, streamArchive } = require('./services/archiveService');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(ROOT, 'public')));

app.get('/api/media', async (req, res, next) => {
  try {
    const media = await listFiles(MEDIA_DIR);
    res.json(media.filter((file) => /\.(mp4|webm|mp3|ogg|wav)$/i.test(file.name)));
  } catch (error) { next(error); }
});

app.get('/api/stream/:filename', async (req, res, next) => {
  try {
    const filePath = resolveSafePath(MEDIA_DIR, req.params.filename);
    let stat;
    try { stat = await fs.stat(filePath); }
    catch (error) {
      if (error.code === 'ENOENT') return res.status(404).json({ error: 'Медиафайл не найден' });
      throw error;
    }
    if (!stat.isFile()) return res.status(404).json({ error: 'Медиафайл не найден' });
    await sendMedia(req, res, filePath, stat.size, req.params.filename);
  } catch (error) { next(error); }
});

app.get('/api/files', async (req, res, next) => {
  try { res.json(await listFiles(FILES_DIR)); }
  catch (error) { next(error); }
});

app.get('/api/archive', async (req, res, next) => {
  try {
    const raw = req.query.files;
    const names = raw === undefined ? [] : (Array.isArray(raw) ? raw : [raw]);
    if (!names.length || names.some((name) => typeof name !== 'string' || !name.trim())) {
      return res.status(400).json({ error: 'Выберите хотя бы один файл' });
    }
    const prepared = await prepareArchive(names);
    await streamArchive(res, prepared);
  } catch (error) { next(error); }
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return res.destroy(error);
  res.status(error.status || 500).json({
    error: error.status ? error.message : 'Внутренняя ошибка сервера'
  });
});

app.listen(PORT, () => {
  console.log('Сервер запущен: http://localhost:' + PORT);
});
