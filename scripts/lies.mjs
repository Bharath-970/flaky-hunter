import fs from 'node:fs';
import readline from 'node:readline';

export function liesTable(rows) {
  if (!rows || rows.length === 0) {
    return '0 attacks: 0 caught, 0 got through, 0 harmless, 0 clumsy';
  }

  const counts = { caught: 0, got_through: 0, harmless: 0, clumsy: 0 };
  const lines = [];

  for (const row of rows) {
    const outcome = row.outcome || 'harmless';
    if (counts[outcome] !== undefined) {
      counts[outcome]++;
    }

    let timeStr = '00:00';
    if (row.ts) {
      const d = new Date(row.ts);
      if (!isNaN(d.getTime())) {
        const hh = String(d.getUTCHours()).padStart(2, '0');
        const mm = String(d.getUTCMinutes()).padStart(2, '0');
        timeStr = `${hh}:${mm}`;
      }
    }

    let fileName = '';
    if (row.file) {
      const parts = row.file.split('/');
      fileName = parts[parts.length - 1];
    }

    let lie = row.lie || '';
    if (lie.length > 70) {
      lie = lie.slice(0, 67) + '...';
    }

    lines.push(`${timeStr}  ${outcome.padEnd(12)}  ${fileName.padEnd(20)}  ${lie}`);
  }

  const total = rows.length;
  const summary = `${total} attacks: ${counts.caught} caught, ${counts.got_through} got through, ${counts.harmless} harmless, ${counts.clumsy} clumsy`;

  return [...lines, '', summary].join('\n');
}

async function main() {
  const filePath = 'runs/sabotage.jsonl';
  if (!fs.existsSync(filePath)) {
    console.log('No attacks yet.');
    return;
  }

  const rows = [];
  const fileStream = fs.createReadStream(filePath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  for await (const line of rl) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      // ignore invalid json
    }
  }

  console.log(liesTable(rows));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
