import fs from 'node:fs';
import path from 'node:path';

export class JsonStore {
  constructor(filePath, seedFn) {
    this.filePath = filePath;
    this.seedFn = seedFn;
    this.data = null;
    this.load();
  }

  load() {
    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      this.data = JSON.parse(raw);
      return;
    }
    this.data = this.seedFn();
    this.save();
  }

  reset() {
    this.data = this.seedFn();
    this.save();
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  nextId(collection) {
    if (!this.data.counters) this.data.counters = {};
    const current = this.data.counters[collection] || 0;
    const next = current + 1;
    this.data.counters[collection] = next;
    return next;
  }
}
