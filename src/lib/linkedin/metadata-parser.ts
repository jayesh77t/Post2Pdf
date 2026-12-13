import * as cheerio from 'cheerio';
import type { ParsedPostMetadata } from '../../types/post.ts';

interface JsonLdAuthor {
  name?: string;
  url?: string;
  jobTitle?: string;
}

interface JsonLdPost {
  '@type'?: string | string[];
  articleBody?: string;
  text?: string;
  description?: string;
  headline?: string;
  datePublished?: string;
  dateCreated?: string;
  author?: JsonLdAuthor | JsonLdAuthor[];
}

function cleanTextBlock(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeAuthorProfileUrl(url: string | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, 'https://www.linkedin.com');
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'linkedin.com' || parsed.hostname.endsWith('.linkedin.com'))
    ) {
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeIsoDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (!Number.isNaN(date.getTime())) {
    return date.toISOString();
  }
  return trimmed;
}

function parseJsonLdPostBlocks($: cheerio.CheerioAPI): JsonLdPost[] {
  const blocks: JsonLdPost[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).html();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null && '@graph' in parsed && Array.isArray((parsed as { '@graph': unknown[] })['@graph'])
          ? (parsed as { '@graph': unknown[] })['@graph']
          : [parsed];

      for (const item of items) {
        if (typeof item !== 'object' || item === null) continue;
        const candidate = item as JsonLdPost;
        const types = Array.isArray(candidate['@type']) ? candidate['@type'] : [candidate['@type']];
        if (
          types.some(
            (t) =>
              t === 'SocialMediaPosting' ||
              t === 'Article' ||
              t === 'BlogPosting' ||
              t === 'NewsArticle' ||
              t === 'DiscussionForumPosting'
          )
        ) {
          blocks.push(candidate);
        }
      }
    } catch {
      // Ignore malformed JSON-LD script blocks cleanly
    }
  });
  return blocks;
}

/**
 * Checks whether the returned HTML represents a LinkedIn sign-in gate,
 * authwall, or security challenge rather than a public post page.
 */
export function isAuthwallOrLoginHtml(html: string): boolean {
  const $ = cheerio.load(html);
  const title = $('title').text().trim().toLowerCase();
  const bodyText = $('body').text().toLowerCase();

  const hasPostDom =
    $('[data-test-id="main-feed-activity-card__commentary"]').length > 0 ||
    $('.attributed-text-segment-list__content').length > 0 ||
    $('.feed-shared-update-v2__description').length > 0 ||
    parseJsonLdPostBlocks($).length > 0;

  if (hasPostDom) {
    return false;
  }

  if (
    title.includes('sign in') ||
    title.includes('log in') ||
    title.includes('security verification') ||
    title.includes('linkedin login')
  ) {
    return true;
  }

  if (
    $('#authwall').length > 0 ||
    $('.authwall-join-form').length > 0 ||
    $('form[action*="/checkpoint"]').length > 0 ||
    $('form[action*="/uas/login"]').length > 0 ||
    bodyText.includes('sign in to view more content') ||
    bodyText.includes('join linkedin to see')
  ) {
    return true;
  }

  return false;
}

/**
 * Extracts available author details, publication timestamp, and post text
 * from permitted LinkedIn public HTML while tolerating missing fields.
 */
export function parsePostMetadata(html: string): ParsedPostMetadata {
  const $ = cheerio.load(html);
  const jsonLdBlocks = parseJsonLdPostBlocks($);
  const primaryJsonLd = jsonLdBlocks[0];

  // Author details
  let authorName: string | null = null;
  let authorHeadline: string | null = null;
  let authorProfileUrl: string | null = null;

  if (primaryJsonLd?.author) {
    const authorObj = Array.isArray(primaryJsonLd.author)
      ? primaryJsonLd.author[0]
      : primaryJsonLd.author;
    if (authorObj?.name) authorName = cleanTextBlock(authorObj.name);
    if (authorObj?.jobTitle) authorHeadline = cleanTextBlock(authorObj.jobTitle);
    if (authorObj?.url) authorProfileUrl = normalizeAuthorProfileUrl(authorObj.url);
  }

  if (!authorName) {
    const domAuthorName =
      $('[data-tracking-control-name="public_post_feed-actor-name"]').first().text() ||
      $('.feed-shared-actor__name').first().text() ||
      $('[data-test-id="post-author-name"]').first().text() ||
      $('a.base-main-card__link').first().text() ||
      $('meta[name="author"]').attr('content') ||
      '';
    if (domAuthorName.trim()) {
      authorName = cleanTextBlock(domAuthorName);
    }
  }

  if (!authorName) {
    // Fallback to OpenGraph title pattern: "Jane Doe on LinkedIn: ..."
    const ogTitle = $('meta[property="og:title"]').attr('content') || '';
    const onLinkedInMatch = ogTitle.match(/^(.+?)\s+on\s+LinkedIn:/i);
    if (onLinkedInMatch?.[1]) {
      authorName = cleanTextBlock(onLinkedInMatch[1]);
    }
  }

  if (!authorHeadline) {
    const domHeadline =
      $('[data-test-id="post-author-headline"]').first().text() ||
      $('.feed-shared-actor__description').first().text() ||
      $('.base-main-card__subtitle').first().text() ||
      '';
    if (domHeadline.trim()) {
      authorHeadline = cleanTextBlock(domHeadline);
    }
  }

  if (!authorProfileUrl) {
    const href =
      $('[data-tracking-control-name="public_post_feed-actor-name"]').first().attr('href') ||
      $('[data-tracking-control-name="public_post_feed-actor-image"]').first().attr('href') ||
      $('.feed-shared-actor__container-link').first().attr('href') ||
      undefined;
    authorProfileUrl = normalizeAuthorProfileUrl(href);
  }

  // Publication date
  const rawDate =
    primaryJsonLd?.datePublished ||
    primaryJsonLd?.dateCreated ||
    $('meta[property="article:published_time"]').attr('content') ||
    $('time[datetime]').first().attr('datetime') ||
    $('[data-test-id="post-published-time"]').first().text() ||
    undefined;
  const publishedAt = normalizeIsoDate(rawDate);

  // Post body text: preserve line breaks inside DOM paragraphs before falling back to meta descriptions
  let postText = '';
  const domCommentarySelectors = [
    '[data-test-id="main-feed-activity-card__commentary"]',
    '.attributed-text-segment-list__content',
    '.feed-shared-update-v2__description',
    '[data-test-id="post-content"]',
    'article .article-content',
  ];

  for (const selector of domCommentarySelectors) {
    const el = $(selector).first();
    if (el.length > 0) {
      el.find('br').replaceWith('\n');
      el.find('p').each((_, p) => {
        $(p).append('\n\n');
      });
      const extracted = cleanTextBlock(el.text());
      if (extracted.length > 0) {
        postText = extracted;
        break;
      }
    }
  }

  if (!postText && primaryJsonLd) {
    const jsonText = primaryJsonLd.articleBody || primaryJsonLd.text || primaryJsonLd.description;
    if (jsonText) {
      postText = cleanTextBlock(jsonText);
    }
  }

  if (!postText) {
    const ogDesc =
      $('meta[property="og:description"]').attr('content') ||
      $('meta[name="description"]').attr('content') ||
      '';
    const cleanedDesc = cleanTextBlock(ogDesc);
    // Avoid generic LinkedIn boilerplate descriptions
    if (
      cleanedDesc &&
      !/^Sign in to LinkedIn|^View .* profile on LinkedIn|^\d+ million members/i.test(cleanedDesc)
    ) {
      postText = cleanedDesc;
    }
  }

  return {
    author: {
      name: authorName,
      headline: authorHeadline,
      profileUrl: authorProfileUrl,
    },
    publishedAt,
    text: postText,
  };
}
