const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const TMP_DIR = path.join(__dirname, 'tmp');
const SOURCE = path.join(TMP_DIR, 'big.log');
const BUFFER_GZ = path.join(TMP_DIR, 'big-buffer.gz');
const STREAM_GZ = path.join(TMP_DIR, 'big-stream.gz');
const TARGET_BYTES = 50 * 1024 * 1024;
const LINE = 'Node.js Streams benchmark: потоковая обработка данных без загрузки всего файла в RAM.\n';

const memoryMb = () => process.memoryUsage().rss / 1024 / 1024;
const formatMb = (value) => value.toFixed(2) + ' MB';

async function generateFile() {
  await fsp.mkdir(TMP_DIR, { recursive: true });
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(SOURCE);
    let written = 0;
    output.on('error', reject);
    output.on('finish', resolve);

    function write() {
      let canContinue = true;
      while (written < TARGET_BYTES && canContinue) {
        const remaining = TARGET_BYTES - written;
        const chunk = Buffer.byteLength(LINE) > remaining
          ? Buffer.alloc(remaining, 0x20)
          : LINE;
        written += Buffer.byteLength(chunk);
        canContinue = output.write(chunk);
      }
      if (written >= TARGET_BYTES) output.end();
      else output.once('drain', write);
    }
    write();
  });
  const stat = await fsp.stat(SOURCE);
  console.log('Создан big.log: ' + (stat.size / 1024 / 1024).toFixed(2) + ' MB');
}

async function measureBuffer() {
  if (global.gc) global.gc();
  const before = memoryMb();
  let peak = before;
  const timer = setInterval(() => { peak = Math.max(peak, memoryMb()); }, 10);
  const started = process.hrtime.bigint();

  try {
    let data = await fsp.readFile(SOURCE);
    let compressed = zlib.gzipSync(data);
    await fsp.writeFile(BUFFER_GZ, compressed);
    data = null;
    compressed = null;

    const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
    peak = Math.max(peak, memoryMb());
    console.log('\n=== Буферизация (readFile + gzipSync) ===');
    console.log('RSS до: ' + formatMb(before));
    console.log('RSS после: ' + formatMb(memoryMb()));
    console.log('Пиковый RSS по замерам: ' + formatMb(peak));
    console.log('Время: ' + elapsed.toFixed(2) + ' ms');
  } finally {
    clearInterval(timer);
  }
}

async function measureStream() {
  if (global.gc) global.gc();
  const before = memoryMb();
  let peak = before;
  const timer = setInterval(() => { peak = Math.max(peak, memoryMb()); }, 10);
  const started = process.hrtime.bigint();

  try {
    await pipeline(
      fs.createReadStream(SOURCE),
      zlib.createGzip(),
      fs.createWriteStream(STREAM_GZ)
    );

    const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
    peak = Math.max(peak, memoryMb());
    console.log('\n=== Потоки (pipeline) ===');
    console.log('RSS до: ' + formatMb(before));
    console.log('RSS после: ' + formatMb(memoryMb()));
    console.log('Пиковый RSS по замерам: ' + formatMb(peak));
    console.log('Время: ' + elapsed.toFixed(2) + ' ms');
  } finally {
    clearInterval(timer);
  }
}

async function main() {
  await generateFile();
  await measureBuffer();
  await measureStream();

  const a = await fsp.stat(BUFFER_GZ);
  const b = await fsp.stat(STREAM_GZ);
  console.log('\n=== Проверка архивов ===');
  console.log('big-buffer.gz: ' + a.size + ' bytes');
  console.log('big-stream.gz: ' + b.size + ' bytes');
  console.log('Размеры совпадают: ' + (a.size === b.size ? 'ДА' : 'НЕТ'));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
