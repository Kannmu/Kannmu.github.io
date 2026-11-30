{%- assign note_original = site.posts | where: 'url', page.original_post | first -%}
{% if page.note_summary %}**English summary**

{% endif %}{% if note_original %}[{% if page.note_summary %}Read the full post in Chinese{% else %}Read the Chinese original{% endif %}]({{ note_original.url | relative_url }}){: hreflang="{{ note_original.lang | default: 'zh-CN' }}" data-article-original="true"}{% endif %}
