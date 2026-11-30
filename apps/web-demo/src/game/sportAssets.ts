export function t4Asset(filename: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  const clean = filename.startsWith('/') ? filename.slice(1) : filename;
  return `${normalized}t4-d4/${clean}`;
}
