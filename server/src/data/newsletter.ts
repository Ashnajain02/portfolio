import { env } from '../config/env.js';
import { MAX_PAGINATION_PAGES } from '../config/constants.js';
import { htmlToText } from '../utils/html.js';
import { createDocument, chunkText, extractKeywords } from './normalize.js';
import type { DataDocument } from '../types/index.js';

const BEEHIIV_API = 'https://api.beehiiv.com/v2';

interface BeehiivPost {
  id: string;
  title: string;
  subtitle: string;
  slug: string;
  web_url: string;
  /** Unix seconds. Unset or in the future for a post that isn't out yet. */
  publish_date: number | null;
  preview_text: string;
  content_tags: string[];
  content: {
    free: {
      web: string; // HTML content
    };
  };
}

type PublishedPost = BeehiivPost & { publish_date: number };

/** Beehiiv's `confirmed` status also covers scheduled posts, which must not leak early. */
export function isPublished(post: BeehiivPost, now = Date.now()): post is PublishedPost {
  return !!post.publish_date && post.publish_date * 1000 <= now;
}

export function isNewsletterConfigured(): boolean {
  return !!env.BEEHIIV_API_KEY && !!env.BEEHIIV_PUBLICATION_ID;
}

/**
 * Fetches all published newsletter posts from Beehiiv.
 */
async function fetchAllPosts(): Promise<PublishedPost[]> {
  if (!isNewsletterConfigured()) {
    throw new Error('Beehiiv API not configured');
  }

  const posts: BeehiivPost[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const url = `${BEEHIIV_API}/publications/${env.BEEHIIV_PUBLICATION_ID}/posts?status=confirmed&limit=10&page=${page}&expand=free_web_content`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${env.BEEHIIV_API_KEY}` },
    });

    if (!response.ok) {
      throw new Error(`Beehiiv API ${response.status}: ${response.statusText}`);
    }

    const data = (await response.json()) as {
      data: BeehiivPost[];
      total_pages: number;
    };

    if (!Array.isArray(data.data)) throw new Error('Beehiiv API returned no post list');
    posts.push(...data.data);
    hasMore = page < data.total_pages && page < MAX_PAGINATION_PAGES;
    page++;
  }

  // Oldest first, whatever order the API used.
  return posts.filter((post) => isPublished(post)).sort((a, b) => a.publish_date - b.publish_date);
}

/**
 * Converts newsletter posts into chunked, normalized DataDocuments
 * ready for embedding into pgvector.
 *
 * Each article is chunked into ~800 char segments with overlap,
 * preserving the article title and metadata in each chunk for context.
 */
export async function getNewsletterDocuments(): Promise<DataDocument[]> {
  const posts = await fetchAllPosts();
  const docs: DataDocument[] = [];
  const included: string[] = [];

  for (const post of posts) {
    const htmlContent = post.content?.free?.web;
    if (!htmlContent) continue;

    const plainText = htmlToText(htmlContent);
    if (plainText.length < 50) continue; // Skip empty/tiny posts

    const publishDate = new Date(post.publish_date * 1000).toISOString();

    included.push(`"${post.title}" (${publishDate.slice(0, 10)})`);

    // Create a summary document for the whole article
    const summary = [
      `Newsletter article: "${post.title}"`,
      post.subtitle ? `Subtitle: ${post.subtitle}` : '',
      `Published: ${publishDate.slice(0, 10)}`,
      `URL: ${post.web_url}`,
      post.preview_text ? `Preview: ${post.preview_text}` : '',
    ]
      .filter(Boolean)
      .join('. ');

    docs.push(
      createDocument('newsletter', summary, {
        category: 'article_summary',
        title: post.title,
        url: post.web_url,
        timestamp: publishDate,
        tags: ['newsletter', 'summary', ...(post.content_tags || []), ...extractKeywords(summary)],
        sourceRef: `Newsletter > "${post.title}" (${publishDate.slice(0, 10)})`,
      }),
    );

    // Chunk the full article text
    const chunks = chunkText(plainText);

    for (let i = 0; i < chunks.length; i++) {
      const chunkContent = `From newsletter article "${post.title}": ${chunks[i]}`;

      docs.push(
        createDocument('newsletter', chunkContent, {
          category: 'article_content',
          title: post.title,
          url: post.web_url,
          timestamp: publishDate,
          tags: [
            'newsletter',
            'content',
            ...(post.content_tags || []),
            ...extractKeywords(chunks[i]),
          ],
          sourceRef: `Newsletter > "${post.title}" > chunk ${i + 1}/${chunks.length}`,
          chunkIndex: i,
          totalChunks: chunks.length,
        }),
      );
    }
  }

  // Add a newsletter overview document for count/meta questions
  if (included.length > 0) {
    docs.push(
      createDocument(
        'newsletter',
        [
          `Ashna has published ${included.length} newsletter articles for "Undercover Agents" as of ${new Date().toISOString().slice(0, 10)}.`,
          `Articles in chronological order: ${included.join(', ')}.`,
        ].join(' '),
        {
          category: 'newsletter_overview',
          title: 'Newsletter Overview',
          tags: [
            'newsletter',
            'overview',
            'count',
            'articles',
            'undercover agents',
            ...extractKeywords(included.join(' ')),
          ],
          sourceRef: 'Newsletter > Overview',
        },
      ),
    );
  }

  return docs;
}
