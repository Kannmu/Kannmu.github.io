<script setup>
import { heroMeta, stats } from '../../data/portfolio'
import { zh } from '../../data/locale'
const metaZh = ['涵无', '东南大学', '中国南京']
const statsZh = ['高水平论文', '专利', '国家级奖项']
</script>

<template>
  <section class="hero section-block">
    <p class="meta" v-reveal>
      <span v-for="(item, i) in heroMeta" :key="item">{{ zh ? metaZh[i] : item }}</span>
    </p>

    <h1 v-reveal="80">{{ zh ? '范林涵' : 'Lin-Han Fan' }}</h1>

    <p class="intro" v-reveal="140">
      {{ zh ? '设计学博士研究生、科研顾问。研究交互设计、空中超声触觉与脑机接口。' : 'Design Ph.D. student and scientific consultant. I study interaction design, mid-air haptics, and brain–computer interfaces.' }}
    </p>

    <div class="stats" v-reveal="200">
      <article class="stat" v-for="(item, i) in stats" :key="item.label">
        <strong>{{ item.value }}</strong>
        <span>{{ zh ? statsZh[i] : item.label }}</span>
      </article>
    </div>
  </section>
</template>
