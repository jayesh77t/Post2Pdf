import type { ExtractionErrorCode } from '../../types/post.ts';

export interface ErrorGuidanceDescriptor {
  code: ExtractionErrorCode;
  title: string;
  message: string;
  guidance: string[];
  httpStatus: number;
}

export const ERROR_CATALOG: Record<ExtractionErrorCode, ErrorGuidanceDescriptor> = {
  INVALID_URL: {
    code: 'INVALID_URL',
    title: 'Invalid LinkedIn URL',
    message: 'Please enter a valid HTTPS LinkedIn post URL.',
    guidance: [
      'Confirm the address begins with https://www.linkedin.com/ or https://lnkd.in/ and contains no spaces or embedded credentials.',
      'Open the post in your browser, click the three-dot menu, and choose "Copy link to post".',
    ],
    httpStatus: 400,
  },
  UNSUPPORTED_URL: {
    code: 'UNSUPPORTED_URL',
    title: 'Unsupported LinkedIn Link',
    message: 'This URL does not point to an individual LinkedIn post.',
    guidance: [
      'Supported links include /posts/..., /feed/update/urn:li:activity:..., /pulse/... articles, and lnkd.in/p/... share links.',
      'Profile pages (/in/...), company homepages, and job listings are not supported.',
    ],
    httpStatus: 400,
  },
  PRIVATE_OR_RESTRICTED: {
    code: 'PRIVATE_OR_RESTRICTED',
    title: 'Post Is Private or Restricted',
    message: 'Unable to access this LinkedIn post. It may be private, deleted, or restricted by LinkedIn.',
    guidance: [
      'Check in an incognito browser window whether the post loads without signing in.',
      'Posts shared only with connections, private groups, or closed workspaces cannot be accessed without authentication.',
      'Verify that the post author has set visibility to "Anyone" on LinkedIn.',
    ],
    httpStatus: 403,
  },
  LOGIN_REQUIRED: {
    code: 'LOGIN_REQUIRED',
    title: 'Sign-In Required by LinkedIn',
    message: 'LinkedIn requires authentication to view this post, and Post2PDF never bypasses login walls.',
    guidance: [
      'Test opening the copied link in a signed-out private browser tab to verify public availability.',
      'Use the direct canonical post link (/posts/... or /feed/update/urn:li:activity:...) rather than a feed notification URL.',
    ],
    httpStatus: 403,
  },
  NOT_FOUND: {
    code: 'NOT_FOUND',
    title: 'LinkedIn Post Not Found',
    message: 'This LinkedIn post could not be found. It may have been deleted or the URL may be incomplete.',
    guidance: [
      'Double-check that the entire post URL was copied without cutting off the activity identifier.',
      'Visit the URL directly in a browser tab to verify the post still exists.',
    ],
    httpStatus: 404,
  },
  ACCESS_RESTRICTED: {
    code: 'ACCESS_RESTRICTED',
    title: 'Access Restricted',
    message: 'LinkedIn declined automated public access for this request.',
    guidance: [
      'Wait a short moment before trying again if LinkedIn temporarily throttled public fetches.',
      'Confirm the post is visible to the public web without requiring an account.',
    ],
    httpStatus: 403,
  },
  NO_ACCESSIBLE_CONTENT: {
    code: 'NO_ACCESSIBLE_CONTENT',
    title: 'No Accessible Post Content Found',
    message: 'The page responded, but no readable post text or images were exposed publicly.',
    guidance: [
      'Ensure the URL points to a specific post rather than an empty redirect or video-only container.',
      'Verify that the post contains public text or image attachments.',
    ],
    httpStatus: 422,
  },
  NO_ACCESSIBLE_IMAGES: {
    code: 'NO_ACCESSIBLE_IMAGES',
    title: 'No Accessible Images Found',
    message: 'No downloadable images were found on this LinkedIn post.',
    guidance: [
      'Post2PDF creates PDFs exclusively from post images. This post appears to contain text only or restricted media.',
      'Try another publicly accessible LinkedIn post that includes one or more images or carousel slides.',
    ],
    httpStatus: 422,
  },
  PARTIAL_EXTRACTION: {
    code: 'PARTIAL_EXTRACTION',
    title: 'Partial Extraction Completed',
    message: 'Post information was extracted, but some images could not be retrieved.',
    guidance: ['All successfully retrieved content remains available for PDF generation.'],
    httpStatus: 200,
  },
  IMAGE_DOWNLOAD_FAILED: {
    code: 'IMAGE_DOWNLOAD_FAILED',
    title: 'Image Retrieval Failed',
    message: 'One or more post images could not be downloaded or validated.',
    guidance: [
      'Temporary CDN timeouts or unsupported image payloads prevented downloading some attachments.',
    ],
    httpStatus: 502,
  },
  NETWORK_TIMEOUT: {
    code: 'NETWORK_TIMEOUT',
    title: 'Network Request Timed Out',
    message: 'The request timed out while retrieving content from LinkedIn.',
    guidance: [
      'Check that the URL is responsive and try converting the post again in a few seconds.',
    ],
    httpStatus: 504,
  },
  PDF_GENERATION_FAILED: {
    code: 'PDF_GENERATION_FAILED',
    title: 'PDF Generation Failed',
    message: 'Could not assemble a valid PDF from the extracted post content.',
    guidance: [
      'Try adjusting your PDF page layout settings or ensuring at least text or one image is enabled.',
    ],
    httpStatus: 500,
  },
  EXPIRED_SESSION: {
    code: 'EXPIRED_SESSION',
    title: 'Temporary Session Expired',
    message: 'Your temporary extraction session has expired or was already cleaned up.',
    guidance: [
      'Temporary files are automatically deleted for privacy. Paste the LinkedIn post URL again to start a fresh conversion.',
    ],
    httpStatus: 404,
  },
  RATE_LIMIT_EXCEEDED: {
    code: 'RATE_LIMIT_EXCEEDED',
    title: 'Too Many Requests',
    message: 'Rate limit exceeded. Please wait briefly before submitting another conversion.',
    guidance: [
      'Wait up to 60 seconds before extracting another post so shared service limits remain fair.',
    ],
    httpStatus: 429,
  },
  SSRF_BLOCKED: {
    code: 'SSRF_BLOCKED',
    title: 'URL Blocked by Security Policy',
    message: 'The provided URL or redirect destination is not permitted by domain security rules.',
    guidance: [
      'Only official public linkedin.com or lnkd.in post URLs and verified LinkedIn media CDN domains are allowed.',
    ],
    httpStatus: 400,
  },
  INTERNAL_ERROR: {
    code: 'INTERNAL_ERROR',
    title: 'Unexpected Processing Error',
    message: 'An unexpected error occurred while processing this request.',
    guidance: ['Please verify your LinkedIn URL and try again.'],
    httpStatus: 500,
  },
};

export function buildErrorDescriptor(
  code: ExtractionErrorCode,
  overrideMessage?: string,
  overrideGuidance?: string[]
): ErrorGuidanceDescriptor {
  const base = ERROR_CATALOG[code] ?? ERROR_CATALOG.INTERNAL_ERROR;
  return {
    ...base,
    message: overrideMessage || base.message,
    guidance: overrideGuidance ?? base.guidance,
  };
}
