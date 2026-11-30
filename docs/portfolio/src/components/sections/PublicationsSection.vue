<script setup>
import SectionHeader from '../ui/SectionHeader.vue'
import TagChip from '../ui/TagChip.vue'
import { publications } from '../../data/portfolio'
import { zh } from '../../data/locale'
const titlesZh = [
  '清晰还是全局？面向老年用户的注视、缩放与点按交互',
  '用时空编码超表面实现脑机接口的安全无线通信与智能设备控制',
  '优化视觉感知与用户体验：静态触发的平滑追踪交互',
  '用透视驱动的鱼眼视图提升注视交互表现',
  '自动驾驶接管请求：更多视觉信息能在不同危险场景下提升安全吗？',
  '基于压力传感器的自主眨眼交互设计建议'
]
const tagsZh = { 'First Author': '第一作者', 'Nature Portfolio': 'Nature 旗下期刊', 'CAS Q1 Top': '中科院 1 区 Top', 'UX Design': '用户体验设计', HCI: '人机交互' }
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
        <h3>{{ zh ? titlesZh[idx] : item.title }}</h3>
        <p class="authors" lang="en">{{ item.authors }}</p>
        <p class="journal" lang="en">{{ item.journal }}</p>
        <div class="tag-list">
          <TagChip v-for="tag in item.tags" :key="tag" :text="zh ? (tagsZh[tag] || tag) : tag" />
        </div>
      </article>
    </div>
  </section>
</template>
