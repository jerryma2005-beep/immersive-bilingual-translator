import type { SiteRuleSettings } from '@/src/types';

/**
 * 将用户输入规范化为 hostname：
 * - 接受 example.com、https://example.com/path、*.example.com、localhost:3000；
 * - 输出小写 hostname，通配规则保留 "*.",；无法识别时返回 null。
 */
export function normalizeSiteRule(raw: string): string | null {
  let value = raw.trim().toLowerCase();
  if (!value) return null;

  let wildcard = false;
  if (value.startsWith('*.')) {
    wildcard = true;
    value = value.slice(2);
  }
  if (!value || value.includes('*')) return null;

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (hasScheme && !/^https?:\/\//i.test(value)) return null;

  try {
    const url = new URL(hasScheme ? value : `https://${value}`);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!host) return null;
    return wildcard ? `*.${host}` : host;
  } catch {
    return null;
  }
}

/** 通配规则 *.example.com 只匹配子域名；example.com 只匹配自身。 */
export function matchesSiteRule(hostname: string, rule: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (rule.startsWith('*.')) {
    const suffix = rule.slice(2);
    return host !== suffix && host.endsWith(`.${suffix}`);
  }
  return host === rule;
}

export function isHostAllowed(rules: SiteRuleSettings, hostname: string): boolean {
  const listed = rules.list.some((rule) => matchesSiteRule(hostname, rule));
  return rules.mode === 'blacklist' ? !listed : listed;
}

/**
 * 让某个 hostname 的启用状态变为 enabled。
 * 如果当前状态已经一致，直接返回副本，避免误删通配规则。
 */
export function setHostEnabled(
  rules: SiteRuleSettings,
  hostname: string,
  enabled: boolean,
): SiteRuleSettings {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  const list = [...rules.list];
  if (!host) return { mode: rules.mode, list };
  if (isHostAllowed(rules, host) === enabled) {
    return { mode: rules.mode, list };
  }

  const remaining = list.filter((rule) => !matchesSiteRule(host, rule));
  const shouldAdd = rules.mode === 'blacklist' ? !enabled : enabled;
  return {
    mode: rules.mode,
    list: shouldAdd ? [...remaining, host] : remaining,
  };
}
