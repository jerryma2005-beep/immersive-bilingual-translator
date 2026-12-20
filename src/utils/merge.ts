function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value) as object | null;
  return prototype === Object.prototype || prototype === null;
}

/**
 * 只沿着 base 已有的键合并：
 * - 丢弃未知字段，避免把恶意/过期字段写入配置；
 * - 数组整体替换并复制，避免共享引用；
 * - 类型不一致时保留 base，避免配置被破坏。
 */
export function mergeWithBase<T>(base: T, patch: unknown): T {
  if (!isPlainObject(base)) return base;
  const source = isPlainObject(patch) ? patch : {};
  const result: Record<string, unknown> = {};

  for (const [key, baseValue] of Object.entries(base)) {
    const hasPatch =
      Object.prototype.hasOwnProperty.call(source, key) &&
      source[key] !== undefined;
    const patchValue = hasPatch ? source[key] : undefined;

    if (Array.isArray(baseValue)) {
      result[key] = Array.isArray(patchValue) ? [...patchValue] : [...baseValue];
      continue;
    }

    if (isPlainObject(baseValue)) {
      result[key] = isPlainObject(patchValue)
        ? mergeWithBase(baseValue, patchValue)
        : mergeWithBase(baseValue, {});
      continue;
    }

    result[key] =
      hasPatch && typeof patchValue === typeof baseValue ? patchValue : baseValue;
  }

  return result as T;
}
