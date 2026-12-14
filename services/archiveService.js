const archiver = require('archiver');
const fs = require('fs/promises');
const { FILES_DIR, resolveSafePath } = require('./fileService');

async function prepareArchive(fileNames) {
  const prepared = [];
  for (const name of fileNames) {
    const fullPath = resolveSafePath(FILES_DIR, name);
    let stat;
    try {
      stat = await fs.stat(fullPath);
    } catch (error) {
      if (error.code === 'ENOENT') {
        const missing = new Error('Файл не найден: ' + name);
        missing.status = 404;
        throw missing;
      }
      throw error;
    }
    if (!stat.isFile()) {
      const invalid = new Error('Это не файл: ' + name);
      invalid.status = 400;
      throw invalid;
    }
    prepared.push({ name, fullPath });
  }
  return prepared;
}

function streamArchive(res, prepared) {
  const archive = archiver('zip', { zlib: { level: 9 } });
  let completed = false;

  archive.on('warning', (err) => {
    if (err.code !== 'ENOENT') archive.emit('error', err);
  });
  archive.on('error', (err) => {
    console.error('Ошибка архивации:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Ошибка сборки архива' });
    else res.destroy(err);
  });
  archive.on('end', () => { completed = true; });

  res.on('close', () => {
    if (!completed && !res.writableEnded) archive.abort();
  });

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="bundle.zip"');
  archive.pipe(res);

  for (const file of prepared) {
    archive.file(file.fullPath, { name: file.name });
  }

  const manifest = [
    'Архив создан: ' + new Date().toISOString(),
    '',
    'Список файлов:',
    ...prepared.map((file) => '- ' + file.name)
  ].join('\n');
  archive.append(manifest, { name: 'manifest.txt' });

  return archive.finalize();
}

module.exports = { prepareArchive, streamArchive };
