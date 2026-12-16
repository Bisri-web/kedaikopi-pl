import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export class ConfigError extends Error {
  constructor(errors) {
    const list = Array.isArray(errors) ? errors : [{ code: 'CONFIG_ERROR', message: String(errors) }];
    super(list.map((e) => `- ${e.message}`).join('\n'));
    this.name = 'ConfigError';
    this.errors = list;
  }
}

function readJson(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    throw new ConfigError([{ code: 'FILE_NOT_FOUND', message: `File konfigurasi tidak ditemukan: ${filePath}` }]);
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new ConfigError([{ code: 'INVALID_JSON', message: `File ${filePath} bukan JSON yang valid: ${e.message}` }]);
  }
}

export function loadFeatureModel(modelPath = path.join(REPO_ROOT, 'config', 'feature-model.json')) {
  const model = readJson(modelPath);
  if (!model.root || !model.root.key) {
    throw new ConfigError([{ code: 'INVALID_MODEL', message: 'Model fitur tidak memiliki root yang valid' }]);
  }
  const index = new Map();
  const groups = [];
  function visit(node, parent) {
    if (!node.key) throw new ConfigError([{ code: 'INVALID_MODEL', message: 'Node fitur tanpa key' }]);
    if (index.has(node.key)) throw new ConfigError([{ code: 'INVALID_MODEL', message: `Key fitur ganda: ${node.key}` }]);
    const entry = {
      key: node.key,
      name: node.name || node.key,
      description: node.description || '',
      group: node.group || 'optional',
      parent: parent ? parent.key : null,
      children: [],
      requirements: node.requirements || [],
      isRoot: !parent
    };
    index.set(node.key, entry);
    if (parent) parent.children.push(entry.key);
    for (const child of node.children || []) visit(child, entry);
  }
  visit(model.root, null);
  // Compile groups (OR/XOR) per parent.
  for (const node of index.values()) {
    const children = node.children.map((k) => index.get(k));
    for (const groupType of ['xor', 'or']) {
      const members = children.filter((c) => c.group === groupType);
      if (members.length > 0) {
        groups.push({ parent: node.key, type: groupType, members: members.map((c) => c.key) });
      }
    }
  }
  return { ...model, index, groups };
}

/**
 * Memvalidasi daftar fitur produk terhadap model fitur + batasan lintas-pohon.
 * Mengembalikan array pelanggaran (kosong berarti valid).
 */
export function validateProductConfig(model, config) {
  const errors = [];
  const features = Array.isArray(config?.features) ? config.features : null;
  if (!features) {
    return [{ code: 'INVALID_CONFIG', message: 'Properti "features" harus berupa array' }];
  }
  const selected = new Set();
  for (const key of features) {
    if (typeof key !== 'string' || !model.index.has(key)) {
      errors.push({ code: 'UNKNOWN_FEATURE', message: `Fitur tidak dikenal dalam model: ${key}` });
      continue;
    }
    if (model.index.get(key).isRoot) {
      errors.push({ code: 'ROOT_NOT_SELECTABLE', message: `Akar "${key}" selalu aktif dan tidak perlu ditulis di features` });
      continue;
    }
    if (selected.has(key)) {
      errors.push({ code: 'DUPLICATE_FEATURE', message: `Fitur ganda pada konfigurasi: ${key}` });
      continue;
    }
    selected.add(key);
  }

  // 1. Setiap fitur terpilih (selain anak root) wajib memilih induknya.
  for (const key of selected) {
    const node = model.index.get(key);
    if (node.parent && !model.index.get(node.parent).isRoot && !selected.has(node.parent)) {
      errors.push({
        code: 'PARENT_MISSING',
        message: `Fitur "${node.name}" (${key}) membutuhkan induk "${model.index.get(node.parent).name}" (${node.parent})`
      });
    }
  }

  // 2. Aturan per induk: mandatory, optional, XOR, OR.
  for (const parent of model.index.values()) {
    const parentSelected = parent.isRoot || selected.has(parent.key);
    if (!parentSelected) continue;
    const children = parent.children.map((k) => model.index.get(k));
    for (const child of children) {
      if (child.group === 'mandatory' && !selected.has(child.key)) {
        errors.push({
          code: 'MANDATORY_MISSING',
          message: `Fitur wajib "${child.name}" (${child.key}) harus dipilih karena "${parent.name}" dipilih`
        });
      }
    }
    for (const groupType of ['xor', 'or']) {
      const members = children.filter((c) => c.group === groupType);
      if (members.length === 0) continue;
      const chosen = members.filter((c) => selected.has(c.key));
      const names = members.map((c) => c.name).join(', ');
      if (groupType === 'xor') {
        if (chosen.length === 0) {
          errors.push({
            code: 'XOR_GROUP_EMPTY',
            message: `Grup XOR di bawah "${parent.name}" harus memilih tepat satu dari: ${names}`
          });
        } else if (chosen.length > 1) {
          errors.push({
            code: 'XOR_GROUP_MULTIPLE',
            message: `Grup XOR di bawah "${parent.name}" hanya boleh memilih satu, tetapi dipilih: ${chosen.map((c) => c.name).join(', ')}`
          });
        }
      } else if (chosen.length === 0) {
        errors.push({
          code: 'OR_GROUP_EMPTY',
          message: `Grup OR di bawah "${parent.name}" harus memilih minimal satu dari: ${names}`
        });
      }
    }
  }

  // 3. Batasan lintas-pohon.
  for (const c of model.constraints || []) {
    const fromOn = selected.has(c.from);
    const toOn = selected.has(c.to);
    if (c.type === 'requires' && fromOn && !toOn) {
      errors.push({ code: 'CONSTRAINT_VIOLATION', constraint: c.id, message: c.message });
    } else if (c.type === 'excludes' && fromOn && toOn) {
      errors.push({ code: 'CONSTRAINT_VIOLATION', constraint: c.id, message: c.message });
    }
  }

  return errors;
}

export function resolveConfigPath({ rootDir = REPO_ROOT, productName, configPath, env = process.env } = {}) {
  const explicit = configPath || env.PRODUCT_CONFIG;
  if (explicit) {
    return path.isAbsolute(explicit) ? explicit : path.resolve(rootDir, explicit);
  }
  const name = (productName || env.PRODUCT || 'kopilite').trim();
  if (name.endsWith('.json') || name.includes('/') || name.includes('\\')) {
    return path.isAbsolute(name) ? name : path.resolve(rootDir, name);
  }
  return path.resolve(rootDir, 'config', 'products', `${name}.json`);
}

/**
 * Memuat model fitur + konfigurasi produk dan memvalidasinya.
 * Melempar ConfigError bila konfigurasi tidak valid.
 */
export function loadRuntimeConfig({ rootDir = REPO_ROOT, productName, configPath, env = process.env, modelPath } = {}) {
  const model = loadFeatureModel(modelPath || path.join(rootDir, 'config', 'feature-model.json'));
  const resolvedPath = resolveConfigPath({ rootDir, productName, configPath, env });
  const config = readJson(resolvedPath);

  const errors = validateProductConfig(model, config);
  if (errors.length > 0) throw new ConfigError(errors);

  const enabled = new Set(config.features);
  const featureCatalog = [...model.index.values()]
    .filter((n) => !n.isRoot)
    .map((n) => ({
      key: n.key,
      name: n.name,
      description: n.description,
      group: n.group,
      parent: n.parent === 'kedaikopi' ? null : n.parent,
      requirements: n.requirements,
      enabled: enabled.has(n.key)
    }));

  return {
    product: config.product || path.basename(resolvedPath, '.json'),
    name: config.name || config.product || 'KedaiKopi',
    tagline: config.tagline || '',
    description: config.description || '',
    theme: config.theme || { accent: '#8B5E3C', accentDark: '#5C3A21', accentSoft: '#F3E9DF' },
    features: enabled,
    featureList: [...enabled],
    featureCatalog,
    model,
    configPath: resolvedPath,
    isEnabled(key) { return enabled.has(key); },
    publicInfo() {
      return {
        product: this.product,
        name: this.name,
        tagline: this.tagline,
        description: this.description,
        theme: this.theme,
        features: [...enabled],
        featureCatalog
      };
    }
  };
}
