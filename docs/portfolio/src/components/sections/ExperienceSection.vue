<script setup>
import SectionHeader from '../ui/SectionHeader.vue'
import { education, professional } from '../../data/portfolio'
import { zh } from '../../data/locale'
const educationZh = [
  { date: '2023.09 至今', title: '设计学博士研究生', org: '东南大学，中国南京', text: '硕博连读，2025 年 3 月转入博士阶段，导师为牛亚峰教授。' },
  { date: '2019.09–2023.06', title: '机械设计制造及其自动化工学学士', org: '四川大学，中国成都', text: '卓越工程师计划（机器人方向班）。' }
]
const professionalZh = [
  { date: '2026.01 至今', title: '科研顾问（人机交互）', org: '星域蔚蓝（深圳）科技有限公司（AREX）', text: '评估人机交互系统架构、多模态感知与智能硬件。' },
  { date: '2022.08–2023.03', title: '深度学习算法实习生', org: '成都路行通信息技术有限公司', text: '主导开发基于 Vision Transformer 的汽车挡风玻璃雨量检测系统。' },
  { date: '2020.09–2022.07', title: 'R1 机器人总负责人、硬件组组长', org: '四川大学 Robocon 团队', text: '负责 R1 机器人研发及硬件组工作，团队获全国一等奖。' }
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
