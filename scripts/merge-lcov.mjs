import fs from 'node:fs';
import path from 'node:path';

const [, , inputDir = 'frontend/merged-coverage', outputFile = 'coverage/lcov.info'] = process.argv;

function normalizePath(rawPath) {
  let filePath = rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!filePath.startsWith('frontend/')) filePath = `frontend/${filePath}`;
  return filePath;
}

function readShardFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('frontend-coverage-shard-'))
    .map((entry) => path.join(dir, entry.name, 'lcov.info'))
    .filter((filePath) => fs.existsSync(filePath));
}

function createFileAccumulator() {
  return { lines: new Map(), fnLines: new Map(), fnHits: new Map(), branches: new Map() };
}

function mergeRecord(accumulator, line) {
  if (line.startsWith('DA:')) {
    const [lineNumber, hitCount] = line.slice(3).split(',').map(Number);
    if (!Number.isFinite(lineNumber)) return;
    accumulator.lines.set(lineNumber, Math.max(accumulator.lines.get(lineNumber) ?? 0, hitCount || 0));
    return;
  }
  if (line.startsWith('FNDA:')) {
    const separator = line.indexOf(',');
    const hitCount = Number(line.slice(5, separator)) || 0;
    const name = line.slice(separator + 1);
    accumulator.fnHits.set(name, Math.max(accumulator.fnHits.get(name) ?? 0, hitCount));
    return;
  }
  if (line.startsWith('FN:')) {
    const separator = line.indexOf(',');
    const startLine = Number(line.slice(3, separator));
    const name = line.slice(separator + 1);
    if (!accumulator.fnLines.has(name)) accumulator.fnLines.set(name, startLine);
    return;
  }
  if (line.startsWith('BRDA:')) {
    const [block, branch, lineNumber, taken] = line.slice(5).split(',');
    const key = `${block},${branch},${lineNumber}`;
    const hitCount = taken === '-' ? 0 : Number(taken) || 0;
    accumulator.branches.set(key, Math.max(accumulator.branches.get(key) ?? 0, hitCount));
  }
}

function renderRecord(filePath, accumulator) {
  const lines = [...accumulator.lines.entries()].sort((a, b) => a[0] - b[0]);
  const branches = [...accumulator.branches.entries()].sort();
  const functions = [...accumulator.fnLines.entries()].sort((a, b) => a[1] - b[1]);

  const output = [`SF:${filePath}`];
  for (const [name, startLine] of functions) output.push(`FN:${startLine},${name}`);
  let functionsHit = 0;
  for (const [name] of functions) {
    const hits = accumulator.fnHits.get(name) ?? 0;
    if (hits > 0) functionsHit += 1;
    output.push(`FNDA:${hits},${name}`);
  }
  output.push(`FNF:${functions.length}`, `FNH:${functionsHit}`);
  for (const [lineNumber, hits] of lines) output.push(`DA:${lineNumber},${hits}`);
  const linesHit = lines.filter(([, hits]) => hits > 0).length;
  output.push(`LF:${lines.length}`, `LH:${linesHit}`);
  let branchesHit = 0;
  for (const [key, taken] of branches) {
    if (taken > 0) branchesHit += 1;
    output.push(`BRDA:${key},${taken}`);
  }
  output.push(`BRF:${branches.length}`, `BRH:${branchesHit}`, 'end_of_record');
  return output.join('\n');
}

const shardFiles = readShardFiles(inputDir);
if (shardFiles.length === 0) {
  console.error(`No lcov files found under ${inputDir}/frontend-coverage-shard-*`);
  process.exit(1);
}

const merged = new Map();
for (const shardFile of shardFiles) {
  let current = null;
  for (const rawLine of fs.readFileSync(shardFile, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('SF:')) {
      const filePath = normalizePath(line.slice(3));
      current = filePath.startsWith('frontend/src/')
        ? merged.get(filePath) ?? createFileAccumulator()
        : null;
      if (current) merged.set(filePath, current);
      continue;
    }
    if (current && line !== 'end_of_record') mergeRecord(current, line);
  }
}

const records = [...merged.entries()]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([filePath, accumulator]) => renderRecord(filePath, accumulator));

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, `${records.join('\n')}\n`);
console.log(`Merged ${shardFiles.length} shard(s) into ${outputFile} (${merged.size} files)`);
