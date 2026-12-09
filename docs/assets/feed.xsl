<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:atom="http://www.w3.org/2005/Atom" exclude-result-prefixes="atom">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/rss/channel">
    <xsl:variable name="zh" select="starts-with(language, 'zh')"/>
    <html lang="{language}">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title><xsl:value-of select="title"/> RSS</title>
        <style>
          :root {
            color-scheme: light dark;
            --canvas: #f2f0eb;
            --surface: #f8f7f4;
            --subtle: #e4e1da;
            --line: #d4d1c8;
            --ink: #1a1a1a;
            --muted: #4f4d48;
            --accent: #e05a2b;
          }
          @media (prefers-color-scheme: dark) {
            :root { --canvas: #151617; --surface: #1d1f21; --subtle: #101112; --line: #2f3235; --ink: #eae8e2; --muted: #c0beb8; --accent: #ea683b; }
          }
          * { box-sizing: border-box; }
          body { min-height: 100vh; margin: 0; padding: 32px 18px; background: var(--canvas); color: var(--ink); font: 400 1rem/1.55 system-ui, sans-serif; }
          main { width: min(100%, 64rem); margin: 8vh auto; padding: clamp(18px, 3vw, 32px); border: 1px solid var(--line); background: var(--surface); }
          h1 { margin: 0; padding-block-end: 16px; border-block-end: 1px solid var(--line); font-size: clamp(1.75rem, 4vw, 2.75rem); line-height: 1.08; letter-spacing: -.03em; }
          main > p:first-of-type { margin: 18px 0 8px; color: var(--muted); }
          code { display: block; overflow-wrap: anywhere; padding: 10px 12px; border: 1px solid var(--line); background: var(--canvas); color: var(--muted); font: 500 .8rem/1.5 ui-monospace, monospace; }
          h2 { margin: 32px 0 0; padding-block-end: 8px; border-block-end: 1px solid var(--line); font-size: 1rem; font-weight: 650; }
          ul { margin: 0; padding: 0; list-style: none; }
          li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: baseline; padding: 10px 0; border-block-end: 1px solid var(--line); }
          li a, body > main > p:last-child a { color: var(--ink); text-underline-offset: .2em; }
          li a { font-weight: 550; }
          li a:hover, li a:focus-visible { color: var(--accent); }
          @media (max-width: 520px) { body { padding-inline: 12px; } main { margin-block: 2vh; } }
        </style>
      </head>
      <body>
        <main>
          <h1><xsl:value-of select="title"/> RSS</h1>
          <p><xsl:choose><xsl:when test="$zh">复制下面的地址，在 RSS 阅读器中添加订阅。</xsl:when><xsl:otherwise>Copy this URL into your feed reader to subscribe.</xsl:otherwise></xsl:choose></p>
          <p><code><xsl:value-of select="atom:link[@rel='self']/@href"/></code></p>
          <h2><xsl:choose><xsl:when test="$zh">最新文章</xsl:when><xsl:otherwise>Latest articles</xsl:otherwise></xsl:choose></h2>
          <ul>
            <xsl:for-each select="item"><li><a href="{link}"><xsl:value-of select="title"/></a></li></xsl:for-each>
          </ul>
          <p><a href="{link}"><xsl:choose><xsl:when test="$zh">文章归档</xsl:when><xsl:otherwise>Article archive</xsl:otherwise></xsl:choose></a></p>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
