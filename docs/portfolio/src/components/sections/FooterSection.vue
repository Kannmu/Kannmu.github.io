<script setup>
import MagneticButton from '../ui/MagneticButton.vue'
import { contacts } from '../../data/portfolio'
import { zh } from '../../data/locale'
const labelsZh = ['邮箱', 'Google Scholar', 'ORCID', '个人网站']

const year = new Date().getFullYear()
</script>

<template>
  <footer class="section-block footer" v-reveal>
    <div class="contact-list">
      <MagneticButton v-for="(item, i) in contacts" :key="item.label" :href="zh && i === 3 ? '/zh/' : item.href" :label="zh ? labelsZh[i] : item.label" />
    </div>
    <p>© {{ year }} {{ zh ? '范林涵（涵无）保留所有权利。' : 'Lin-Han Fan (Kannmu). All rights reserved.' }}</p>
  </footer>
</template>
