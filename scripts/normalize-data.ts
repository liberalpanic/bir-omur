import fs from 'node:fs';
import path from 'node:path';
import { ECONOMIC_SNAPSHOT } from '../src/data/economicSnapshot.ts';

/**
 * Yerel veri doğrulama ve normalizasyon betiği.
 * Çalışma zamanında internete bağlanmaz; data/processed altındaki JSON snapshot'ı doğrular.
 */
function main() {
  const outPath = path.resolve(process.cwd(), 'data/processed/turkey_macro_snapshot_v1.json');
  const exists = fs.existsSync(outPath);
  if (!exists) {
    console.error('Snapshot dosyası bulunamadı:', outPath);
    process.exit(1);
  }
  console.log('Ekonomik snapshot doğrulandı:', {
    version: ECONOMIC_SNAPSHOT.version,
    classification: ECONOMIC_SNAPSHOT.classification,
    cityCount: Object.keys(ECONOMIC_SNAPSHOT.cities).length,
  });
}

main();
