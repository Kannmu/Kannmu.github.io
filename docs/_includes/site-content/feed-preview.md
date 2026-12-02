{% include site-content/feed-data.html %}
{% if page.lang == 'zh-CN' -%}
将 [RSS 源]({{ feed_copy.xml | absolute_url }})的地址添加到 RSS 阅读器，即可订阅。
{%- else -%}
Add the [RSS feed]({{ feed_copy.xml | absolute_url }}) URL to your feed reader to subscribe.
{%- endif %}

## {% if page.lang == 'zh-CN' %}最新文章{% else %}Latest articles{% endif %}

{% for post in feed_posts limit:10 -%}
- [{{ post.title }}]({{ post.url | relative_url }}) ({{ post.date | date: '%Y-%m-%d' }})
{% endfor -%}
