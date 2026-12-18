import { describe, expect, it } from 'vitest';
import { classifySource } from './source';

const none = { source: null };
describe('classifySource', () => {
  it.each([
    [null, 'DIRECT', null],
    ['', 'DIRECT', null],
    ['www.google.com', 'SEARCH', 'Google'],
    ['google.co.uk', 'SEARCH', 'Google'],
    ['www.bing.com', 'SEARCH', 'Bing'],
    ['yandex.ru', 'SEARCH', 'Yandex'],
    ['duckduckgo.com', 'SEARCH', 'DuckDuckGo'],
    ['l.facebook.com', 'SOCIAL', 'Facebook'],
    ['t.me', 'SOCIAL', 'Telegram'],
    ['web.telegram.org', 'SOCIAL', 'Telegram'],
    ['t.co', 'SOCIAL', 'Twitter'],
    ['x.com', 'SOCIAL', 'Twitter'],
    ['www.youtube.com', 'SOCIAL', 'YouTube'],
    ['news.ycombinator.com', 'REFERRAL', 'news.ycombinator.com'],
    ['www.blog.example.org', 'REFERRAL', 'blog.example.org'],
  ])('%s', (host, type, name) => {
    expect(classifySource(host, none, 'mysite.com')).toEqual({ sourceType: type, sourceName: name });
  });
  it('utm_source wins over referrer', () => {
    expect(classifySource('www.google.com', { source: 'newsletter' }, 'mysite.com')).toEqual({
      sourceType: 'CAMPAIGN',
      sourceName: 'newsletter',
    });
    expect(classifySource(null, { source: 'ads' }, 'mysite.com').sourceType).toBe('CAMPAIGN');
  });
  it('self-referral is DIRECT', () => {
    expect(classifySource('mysite.com', none, 'www.mysite.com')).toEqual({ sourceType: 'DIRECT', sourceName: null });
    expect(classifySource('www.mysite.com', none, 'mysite.com').sourceType).toBe('DIRECT');
  });
});
