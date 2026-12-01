{% assign contact = site.data.profile.contact %}
{% assign contact_platforms = 'github,scholar,orcid,linkedin' | split: ',' %}
{% if page.lang == 'zh-CN' -%}
- **学术交流：** [{{ contact.email_academic }}](mailto:{{ contact.email_academic }})
- **网站反馈：** [{{ site.email }}](mailto:{{ site.email }})
{%- else -%}
- **Academic inquiries:** [{{ contact.email_academic }}](mailto:{{ contact.email_academic }})
- **Site feedback:** [{{ site.email }}](mailto:{{ site.email }})
{%- endif %}

## {% if page.lang == 'zh-CN' %}平台{% else %}Profiles{% endif %}

{% for key in contact_platforms -%}
{% assign profile_link = site.data.profile.links | where: 'key', key | first -%}
- [{{ profile_link.label }}]({{ profile_link.url }})
{% endfor -%}
