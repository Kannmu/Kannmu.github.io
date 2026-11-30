import { computed, ref } from 'vue'

const lang = ref(new URLSearchParams(window.location.search).get('lang') === 'zh-CN' ? 'zh-CN' : 'en')
export const zh = computed(() => lang.value === 'zh-CN')

export function setLanguage(next, updateUrl = true) {
  lang.value = next
  document.documentElement.lang = next
  document.title = zh.value ? '范林涵 | 交互作品集演示' : 'Lin-Han Fan | Interactive Portfolio Demo'
  if (updateUrl) {
    const url = new URL(window.location.href)
    if (zh.value) url.searchParams.set('lang', 'zh-CN')
    else url.searchParams.delete('lang')
    history.replaceState(null, '', url)
  }
}

setLanguage(lang.value, false)
