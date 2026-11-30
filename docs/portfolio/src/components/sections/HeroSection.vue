<script setup>
import { heroMeta, stats } from '../../data/portfolio'
import { zh } from '../../data/locale'
const metaZh = ['涵无', '东南大学', '中国南京']
const statsZh = ['已发表论文', '第一或共同第一作者论文', '授权专利']
</script>

<template>
  <section class="hero section-block">
    <p class="meta" v-reveal>
      <span v-for="(item, i) in heroMeta" :key="item">{{ zh ? metaZh[i] : item }}</span>
    </p>

    <h1 v-reveal="80">{{ zh ? '范林涵' : 'Linhan Fan' }}</h1>

    <p class="intro" v-reveal="140">
      {{ zh ? '东南大学设计学博士研究生、人机交互科研顾问，主要研究超声相控阵与空中超声触觉。' : 'I’m a Design Ph.D. student at Southeast University and a scientific consultant in HCI. My research focuses on ultrasonic phased arrays and mid-air ultrasonic haptics.' }}
    </p>

    <div class="stats" v-reveal="200">
      <article class="stat" v-for="(item, i) in stats" :key="item.label">
        <strong>{{ item.value }}</strong>
        <span>{{ zh ? statsZh[i] : item.label }}</span>
      </article>
    </div>
  </section>
</template>
