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
          :root { color-scheme: light dark; }
          body { font: 1.125rem/1.6 system-ui, sans-serif; max-inline-size: 46rem; margin: 3rem auto; padding: 0 1rem; }
          h1 { margin-block-end: 0; }
          li { margin-block-end: .75rem; }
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
