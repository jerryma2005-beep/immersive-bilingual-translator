export interface SiteRuleConfig {
  id: string;
  /** 精确主机或父域；匹配 hostname 本身及子域名。 */
  hosts: readonly string[];
  /** 只在匹配到的根节点内部提取候选块。 */
  contentRoots?: readonly string[];
  /** 提供时作为候选块白名单（不再使用通用标签启发式）。 */
  includeSelectors?: readonly string[];
  /** 与通用候选块并集使用的额外明确选择器。 */
  extraSelectors?: readonly string[];
  /** 该站点额外跳过的区域。 */
  excludeSelectors?: readonly string[];
  /** 覆盖通用块的最小文本长度（默认 2；纯文本 div/span 至少 8）。 */
  minTextLength?: number;
}

const REDDIT_EXCLUDES = [
  'header',
  'footer',
  'nav',
  'aside',
  'menu',
  'button',
  '[role="menu"]',
  '[role="menubar"]',
  '[role="toolbar"]',
  '[role="button"]',
  '[role="tooltip"]',
  '[role="dialog"]',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[slot="credit-bar"]',
  '[slot="post-media-container"]',
  '[slot="thumbnail"]',
  '[slot="poll-container"]',
  'faceplate-dropdown-menu',
  'faceplate-menu',
  'faceplate-timeago',
  'faceplate-hovercard',
  'shreddit-post-flair',
  '[data-testid="post-flair"]',
  '[data-testid="subreddit-name"]',
  '[data-testid="post-author"]',
  '[data-testid="comment-author"]',
  '[data-testid="post-credit-bar"]',
  '[data-testid="comment-credit-bar"]',
  '[data-testid="post-vote"]',
  '[data-testid="comment-vote"]',
  'a[href^="/user/"]',
  'a[href^="/u/"]',
];

/** 主流站点预置规则：避免翻译导航、用户名、按钮与代码；其余页面使用通用正文识别。 */
export const SITE_RULES: readonly SiteRuleConfig[] = [
  {
    id: 'github',
    hosts: ['github.com', 'gist.github.com'],
    contentRoots: [
      '.markdown-body',
      '.comment-body',
      '[data-testid="issue-title"]',
      '.js-issue-title',
      '.repository-description',
    ],
    excludeSelectors: [
      'nav',
      'header',
      'footer',
      '.file-navigation',
      '.timeline-comment-header',
      '.gh-header-meta',
      '.blob-code',
      '.highlight',
    ],
  },
  {
    id: 'x-twitter',
    hosts: ['x.com', 'twitter.com'],
    includeSelectors: ['[data-testid="tweetText"]'],
    excludeSelectors: ['[data-testid="tweetText"] a[href^="/hashtag/"]'],
  },
  {
    id: 'reddit',
    hosts: ['reddit.com'],
    contentRoots: [
      'shreddit-post',
      'shreddit-comment',
      '[data-testid="post-container"]',
      '[data-testid="comment"]',
      '.commentarea .comment',
      '#siteTable .link',
    ],
    extraSelectors: ['a.title', 'h1[slot="title"]', '[data-testid="post-title"]'],
    excludeSelectors: REDDIT_EXCLUDES,
  },
  {
    id: 'hacker-news',
    hosts: ['news.ycombinator.com'],
    includeSelectors: ['.titleline > a', '.toptext', '.commtext'],
  },
  {
    id: 'medium',
    hosts: ['medium.com'],
    contentRoots: ['article'],
    excludeSelectors: ['nav', 'footer', 'aside', '.speechify-ignore', '.postMetaInline', '.byline'],
  },
  {
    id: 'substack',
    hosts: ['substack.com'],
    contentRoots: ['article', '.post-content', '.comment-body'],
    excludeSelectors: [
      'nav',
      'footer',
      'aside',
      '.subscription-widget-wrap',
      '.subscribe-widget',
      '.share-dialog',
      '.post-header .publication-logo',
    ],
  },
  {
    id: 'arxiv',
    hosts: ['arxiv.org'],
    contentRoots: [
      '#abs',
      '.abstract',
      '.ltx_abstract',
      '.ltx_paragraph',
      'article.ltx_document',
      'blockquote.abstract',
    ],
    excludeSelectors: [
      'nav',
      '.ltx_note',
      '.ltx_authors',
      '.ltx_personname',
      '.mobile-header',
      '.site-header',
    ],
  },
];

export function findSiteRule(hostname: string): SiteRuleConfig | undefined {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return SITE_RULES.find((rule) =>
    rule.hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`)),
  );
}
