<script setup>
import SectionHeader from '../ui/SectionHeader.vue'
import TagChip from '../ui/TagChip.vue'
import { publications } from '../../data/portfolio'
import { zh } from '../../data/locale'
const tagsZh = {
  'First Author': '第一作者',
  'Co-first Author': '共同第一作者',
  'Flexible Electronics': '柔性电子',
  'Nature Portfolio': 'Nature 旗下期刊',
  'CAS Q1 Top': '中科院 1 区 Top',
  'UX Design': '用户体验设计',
  HCI: '人机交互'
}
</script>

<template>
  <section class="section-block" id="publications">
    <SectionHeader index="03" :title="zh ? '代表论文' : 'Selected papers'" />

    <div class="pub-list">
      <article
        class="pub-card"
        v-for="(item, idx) in publications"
        :key="item.title"
        v-reveal="70 * (idx + 1)"
        data-cursor-hover
      >
        <h3>{{ zh ? item.titleZh : item.title }}</h3>
        <p class="authors" lang="en">{{ item.authors }}</p>
        <p class="journal" lang="en">{{ item.journal }}</p>
        <div class="tag-list">
          <TagChip v-for="tag in item.tags" :key="tag" :text="zh ? (tagsZh[tag] || tag) : tag" />
          <a
            class="tag"
            :href="`https://doi.org/${item.doi}`"
            :aria-label="`DOI: ${zh ? item.titleZh : item.title}`"
            data-cursor-hover
          >DOI</a>
        </div>
      </article>
    </div>
  </section>
</template>
