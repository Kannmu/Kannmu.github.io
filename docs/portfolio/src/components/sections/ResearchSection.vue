<script setup>
import SectionHeader from '../ui/SectionHeader.vue'
import { interests } from '../../data/portfolio'
import { zh } from '../../data/locale'
const interestsZh = [
  { title: '空中超声触觉', text: '设计 84 阵元 CAUPA 等紧凑型超声相控阵。' },
  { title: '眼动交互', text: '研究如何用注视、眨眼等输入方式，让界面更易用。' },
  { title: '脑机接口（BCI）', text: '用时空编码超表面把脑机接口与外部设备安全连接。' }
]
</script>

<template>
  <section class="section-block" id="research">
    <SectionHeader index="01" :title="zh ? '研究方向' : 'Research'" />

    <div class="interest-grid">
      <article
        class="interest-card"
        v-for="(item, idx) in (zh ? interestsZh : interests)"
        :key="item.title"
        v-reveal="80 * (idx + 1)"
        data-cursor-hover
      >
        <h3>{{ item.title }}</h3>
        <p>{{ item.text }}</p>
      </article>
    </div>
  </section>
</template>
