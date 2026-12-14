const fs = require('fs/promises');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MEDIA_DIR = path.join(ROOT, 'media');
const FILES_DIR = path.join(ROOT, 'files');

function resolveSafePath(directory, filename) {
  if (typeof filename !== 'string' || !filename || filename !== path.basename(filename)) {
    const error = new Error('Недопустимое имя файла');
    error.status = 400;
    throw error;
  }

  const fullPath = path.resolve(directory, filename);
  const relative = path.relative(directory, fullPath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    const error = new Error('Выход за пределы разрешённой директории');
    error.status = 400;
    throw error;
  }
  return fullPath;
}

async function listFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const fullPath = path.join(directory, entry.name);
    const stat = await fs.stat(fullPath);
    result.push({ name: entry.name, size: stat.size });
  }
  return result;
}

module.exports = { ROOT, MEDIA_DIR, FILES_DIR, resolveSafePath, listFiles };
