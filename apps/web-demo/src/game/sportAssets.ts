export function publicAsset(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  const clean = path.startsWith('/') ? path.slice(1) : path;
  return `${normalized}${clean}`;
}

export function t4Asset(filename: string): string {
  const clean = filename.startsWith('/') ? filename.slice(1) : filename;
  return publicAsset(`t4-d4/${clean}`);
}
