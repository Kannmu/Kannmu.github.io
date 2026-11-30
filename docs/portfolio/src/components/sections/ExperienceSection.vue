<script setup>
import SectionHeader from '../ui/SectionHeader.vue'
import { education, professional } from '../../data/portfolio'
import { zh } from '../../data/locale'
const educationZh = [
  { date: '2023.09 至今（2025.03 转为博士阶段）', title: '设计学博士研究生', org: '东南大学，南京', text: '硕博连读，研究交互设计、工效学与触觉反馈。' },
  { date: '2019.09–2023.06', title: '机械工程工学学士', org: '四川大学，成都', text: '学习机械设计、自动化和机器人，以优异成绩毕业。' }
]
const professionalZh = [
  { date: '2026.01–2027.01', title: '科研顾问', org: 'Nexo Technology，深圳', text: '为人机交互框架和硬件集成提供建议。' },
  { date: '2021.09–2023.06', title: '硬件组组长', org: '四川大学 Robocon 团队', text: '负责硬件组和全国机器人竞赛 R1 机器人整机。' },
  { date: '2022.08–2023.03', title: '深度学习算法实习生', org: '成都路行通', text: '开发用于汽车挡风玻璃雨量检测的 Vision Transformer 模型。' }
]
</script>

<template>
  <section class="section-block" id="experience">
    <SectionHeader index="02" :title="zh ? '教育与经历' : 'Education and experience'" />

    <div class="columns">
      <div class="timeline-wrap" v-reveal>
        <h3>{{ zh ? '教育' : 'Education' }}</h3>
        <article class="timeline-item" v-for="item in (zh ? educationZh : education)" :key="item.title">
          <p class="date">{{ item.date }}</p>
          <h4>{{ item.title }}</h4>
          <h5>{{ item.org }}</h5>
          <p>{{ item.text }}</p>
        </article>
      </div>

      <div class="timeline-wrap" v-reveal="100">
        <h3>{{ zh ? '工作经历' : 'Work experience' }}</h3>
        <article class="timeline-item" v-for="item in (zh ? professionalZh : professional)" :key="item.title">
          <p class="date">{{ item.date }}</p>
          <h4>{{ item.title }}</h4>
          <h5>{{ item.org }}</h5>
          <p>{{ item.text }}</p>
        </article>
      </div>
    </div>
  </section>
</template>
