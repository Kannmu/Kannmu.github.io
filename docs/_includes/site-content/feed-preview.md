{% include site-content/feed-data.html %}
<div class="feed-preview">
  <section class="feed-preview__subscribe" aria-labelledby="feed-subscribe-title">
    <p class="feed-preview__overline">{% if page.lang == 'zh-CN' %}订阅 / RSS{% else %}SUBSCRIBE / RSS{% endif %}</p>
    <h2 id="feed-subscribe-title">{% if page.lang == 'zh-CN' %}在阅读器中订阅{% else %}Read in your feed reader{% endif %}</h2>
    <p>{% if page.lang == 'zh-CN' %}复制 XML 源地址，粘贴到你常用的 RSS 阅读器。{% else %}Copy the XML feed URL into the RSS reader you already use.{% endif %}</p>
    <a class="feed-preview__source" href="{{ feed_copy.xml | absolute_url }}"><span>XML</span><code>{{ feed_copy.xml | absolute_url }}</code><span aria-hidden="true">↗</span></a>
  </section>
  <section class="feed-preview__latest" aria-labelledby="feed-latest-title">
    <header><div><p class="feed-preview__overline">{% if page.lang == 'zh-CN' %}最近更新{% else %}RECENT UPDATES{% endif %}</p><h2 id="feed-latest-title">{% if page.lang == 'zh-CN' %}最新文章{% else %}Latest articles{% endif %}</h2></div><span>{{ feed_posts.size }}</span></header>
    <ol>
      {% for post in feed_posts limit:10 -%}
        <li><time datetime="{{ post.date | date: '%Y-%m-%d' }}">{{ post.date | date: '%Y-%m-%d' }}</time><a href="{{ post.url | relative_url }}">{{ post.title | escape }}</a></li>
      {% endfor -%}
    </ol>
  </section>
</div>
