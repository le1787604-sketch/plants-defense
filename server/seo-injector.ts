export function injectSEO(html: string, title: string, description: string, imageUrl: string, baseUrl?: string): string {
  // Decode HTML entities before injecting to prevent double encoding or weird characters
  const safeTitle = title.replace(/"/g, "&quot;");
  // Clean description of HTML tags and truncate
  const cleanDesc = description.replace(/<[^>]*>?/gm, '').replace(/"/g, "&quot;").substring(0, 160);
  
  let proxyUrl = imageUrl;
  if (baseUrl && imageUrl.includes("drive.google.com")) {
    proxyUrl = `${baseUrl}/api/og-image?url=${encodeURIComponent(imageUrl)}`;
  }
  const safeImageUrl = proxyUrl.replace(/"/g, "&quot;");

  let modifiedHtml = html;

  // Replace <title>
  modifiedHtml = modifiedHtml.replace(
    /<title>(.*?)<\/title>/i,
    `<title>${safeTitle} - PvZ Fusion Hub</title>`
  );

  // Replace og:title or inject if not exists
  if (modifiedHtml.includes('property="og:title"')) {
    modifiedHtml = modifiedHtml.replace(
      /<meta[^>]*property="og:title"[^>]*>/i,
      `<meta property="og:title" content="${safeTitle} - PvZ Fusion Hub" />`
    );
  } else {
    modifiedHtml = modifiedHtml.replace(
      '</head>',
      `  <meta property="og:title" content="${safeTitle} - PvZ Fusion Hub" />\n  </head>`
    );
  }

  // Replace name="description"
  if (modifiedHtml.includes('name="description"')) {
    modifiedHtml = modifiedHtml.replace(
      /<meta[^>]*name="description"[^>]*>/i,
      `<meta name="description" content="${cleanDesc}..." />`
    );
  }

  // Replace og:description or inject if not exists
  if (modifiedHtml.includes('property="og:description"')) {
    modifiedHtml = modifiedHtml.replace(
      /<meta[^>]*property="og:description"[^>]*>/i,
      `<meta property="og:description" content="${cleanDesc}..." />`
    );
  } else {
    modifiedHtml = modifiedHtml.replace(
      '</head>',
      `  <meta property="og:description" content="${cleanDesc}..." />\n  </head>`
    );
  }

  // Replace or inject og:image
  if (modifiedHtml.includes('property="og:image"')) {
    modifiedHtml = modifiedHtml.replace(
      /<meta[^>]*property="og:image"[^>]*>/i,
      `<meta property="og:image" content="${safeImageUrl}" />`
    );
  } else {
    modifiedHtml = modifiedHtml.replace(
      '</head>',
      `  <meta property="og:image" content="${safeImageUrl}" />\n  </head>`
    );
  }

  // Ensure twitter card is present
  if (!modifiedHtml.includes('name="twitter:card"')) {
    modifiedHtml = modifiedHtml.replace(
      '</head>',
      `  <meta name="twitter:card" content="summary_large_image" />\n  </head>`
    );
  }

  return modifiedHtml;
}
