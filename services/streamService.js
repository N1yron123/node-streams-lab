const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

function getMimeType(filename) {
  return MIME_TYPES[path.extname(filename).toLowerCase()] || 'application/octet-stream';
}

async function sendMedia(req, res, filePath, fileSize, filename) {
  const range = req.headers.range;
  const mimeType = getMimeType(filename);

  if (!range) {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes'
    });
    await pipeline(fs.createReadStream(filePath), res);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + fileSize });
    res.end();
    return;
  }

  let start;
  let end;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + fileSize });
      res.end();
      return;
    }
    start = Math.max(fileSize - suffixLength, 0);
    end = fileSize - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : Math.min(start + 1024 * 1024 - 1, fileSize - 1);
  }

  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < 0 || start >= fileSize || start > end) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + fileSize });
    res.end();
    return;
  }

  end = Math.min(end, fileSize - 1);
  const contentLength = end - start + 1;

  res.writeHead(206, {
    'Content-Range': 'bytes ' + start + '-' + end + '/' + fileSize,
    'Accept-Ranges': 'bytes',
    'Content-Length': contentLength,
    'Content-Type': mimeType
  });

  await pipeline(fs.createReadStream(filePath, { start, end }), res);
}

module.exports = { getMimeType, sendMedia };
